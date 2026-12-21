import { readFile } from 'node:fs/promises';
import path from 'node:path';
import type { Core } from '@strapi/strapi';
import { factories } from '@strapi/strapi';

// Minimal surface of the Koa context used by the submit action.
interface SubmitContext {
  request: {
    body?: unknown;
    ip?: string;
  };
  status: number;
  body: unknown;
}

interface ContactField {
  name?: string;
  label?: string;
  kind?: string;
  required?: boolean;
  options?: string;
}

interface EmailService {
  send(options: Record<string, unknown>): Promise<void>;
  sendTemplatedEmail(
    options: Record<string, unknown>,
    template: Record<string, string>,
    data: Record<string, unknown>,
  ): Promise<void>;
}

const HONEYPOT_FIELD = 'company';
const MAX_SUBMITS_PER_WINDOW = 5;
const WINDOW_MS = 10 * 60 * 1000;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const TEL_RE = /^[+().\s\d-]{6,30}$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MAX_ARRAY_ITEMS = 20;

// Single-process throttle (one VPS). Multiselect-safe: pruned on every hit.
const recentSubmits = new Map<string, number[]>();

function throttled(ip: string): boolean {
  const now = Date.now();
  const windowStart = now - WINDOW_MS;
  const hits = (recentSubmits.get(ip) ?? []).filter((t) => t > windowStart);
  if (hits.length >= MAX_SUBMITS_PER_WINDOW) {
    recentSubmits.set(ip, hits);
    return true;
  }
  recentSubmits.set(ip, [...hits, now]);
  return false;
}

// CMS-defined field names land in matching columns; anything else validated
// goes to `extra` so an owner-added field never loses data.
const COLUMN_FIELDS: Record<string, string> = {
  prenom: 'prenom',
  nom: 'nom',
  email: 'email',
  telephone: 'telephone',
  date: 'dates',
  lieu: 'lieu',
  projet: 'projet',
  message: 'message',
};

// ISO day list ("2026-09-12,2026-09-13") → dd/mm/yy for one day, or a
// dd/mm/yy - dd/mm/yy range (first and last day, ISO order) for several.
function formatDates(raw: string): string {
  const two = (n: number) => String(n).padStart(2, '0');
  const fmt = (day: string) => {
    const [year, month, date] = day.split('-').map(Number);
    return `${two(date)}/${two(month)}/${two(year % 100)}`;
  };
  const days = raw
    .split(',')
    .map((day) => day.trim())
    .filter((day) => DATE_RE.test(day))
    .sort();
  if (days.length === 0) return '';
  if (days.length === 1) return fmt(days[0]);
  return `${fmt(days[0])} - ${fmt(days[days.length - 1])}`;
}

// Checkbox values are slugs ("live-painting"); mail recaps show their labels.
function choiceLabels(def: ContactField): Map<string, string> {
  const labels = new Map<string, string>();
  for (const line of (def.options ?? '').split('\n')) {
    const trimmed = line.trim();
    const sep = trimmed.indexOf('|');
    if (sep > 0) labels.set(trimmed.slice(sep + 1).trim(), trimmed.slice(0, sep).trim());
  }
  return labels;
}

function formatChoices(def: ContactField, values: string[]): string {
  const labels = choiceLabels(def);
  return values.map((value) => labels.get(value) ?? value).join(', ');
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function paragraphsHtml(text: string): string {
  return escapeHtml(text)
    .split(/\n{2,}/)
    .map((p) => `<p style="margin:0 0 14px;text-align:justify;">${p.replace(/\n/g, '<br>')}</p>`)
    .join('');
}

interface LogoMedia {
  url?: string;
  width?: number;
  height?: number;
  formats?: Record<string, { url?: string; width?: number; height?: number } | undefined>;
}

interface SocialLink {
  network?: string;
  url?: string;
}

const SITE_URL = 'https://atelierlimoun.fr';
const LOGO_CID = 'atelier-logo';
const LOGO_DARK_CID = 'atelier-logo-dark';
const LOGO_MAX_BYTES = 1_000_000;

// The ack header logo is the same Global media the site header/footer render
// (Base.astro), embedded as a CID attachment so mail clients that block
// remote images still show it. The small format keeps the payload ~34KB.
// Any failure (no logo, unreadable file, oversized) falls back to the text
// wordmark — a broken header must never block the acknowledgement.
async function loadLogoAttachment(strapi: Core.Strapi, logo: LogoMedia | null | undefined) {
  const source = logo?.formats?.small ?? logo;
  const url = source?.url;
  if (!url) return null;
  try {
    const pathname = decodeURIComponent(new URL(url, 'http://localhost').pathname);
    let content: Buffer;
    if (url.startsWith('http')) {
      const res = await fetch(url);
      if (!res.ok) return null;
      content = Buffer.from(await res.arrayBuffer());
    } else {
      const publicDir = path.resolve(strapi.dirs.static.public);
      const filePath = path.resolve(publicDir, `.${pathname}`);
      if (!filePath.startsWith(publicDir + path.sep)) return null;
      content = await readFile(filePath);
    }
    if (content.byteLength === 0 || content.byteLength > LOGO_MAX_BYTES) return null;
    const filename = path.basename(pathname) || 'logo.png';
    // Dark-mode variant: negated logo (dark ink → light) swapped in by the
    // prefers-color-scheme CSS below. Best-effort — failure keeps the
    // single light logo.
    let darkContent: Buffer | undefined;
    try {
      const sharp = (await import('sharp')).default;
      darkContent = await sharp(content).negate({ alpha: false }).png().toBuffer();
    } catch (err) {
      strapi.log.warn(`Could not build dark email logo: ${err}`);
    }
    return {
      content,
      darkContent,
      filename,
      darkFilename: filename.replace(/\.[^.]+$/, '-dark.png'),
      width: source?.width,
      height: source?.height,
    };
  } catch (err) {
    strapi.log.warn(`Could not load email logo: ${err}`);
    return null;
  }
}

interface EmailIconAttachment {
  cid: string;
  filename: string;
  content: Buffer;
  darkCid?: string;
  darkFilename?: string;
  darkContent?: Buffer;
}

// Footer social icons as CID PNGs (cms/email-icons, rasterized from
// the site's SocialLinks paths): inline SVG is stripped by Gmail/Outlook.
// Whitelisted networks only — the network string comes from CMS content.
// Outside public/: the deployed /app/public volume shadows image files.
const SOCIAL_ICON_NETWORKS = new Set(['instagram', 'facebook', 'email', 'mariages']);

async function loadEmailIcon(
  strapi: Core.Strapi,
  network: string | undefined,
): Promise<{
  filename: string;
  content: Buffer;
  darkFilename?: string;
  darkContent?: Buffer;
} | null> {
  if (!network || !SOCIAL_ICON_NETWORKS.has(network)) return null;
  try {
    // App root, not public/: the deployed public/ volume shadows image files.
    const content = await readFile(
      path.join(strapi.dirs.app.root, 'email-icons', `${network}.png`),
    );
    // Dark-mode variant (light taupe recolor), swapped in by the
    // prefers-color-scheme CSS below. Best-effort like the logo.
    let darkContent: Buffer | undefined;
    try {
      darkContent = await readFile(
        path.join(strapi.dirs.app.root, 'email-icons', `${network}-dark.png`),
      );
    } catch {
      // No dark asset: the light icon shows in both schemes.
    }
    return {
      content,
      filename: `${network}.png`,
      ...(darkContent ? { darkContent, darkFilename: `${network}-dark.png` } : {}),
    };
  } catch (err) {
    strapi.log.warn(`Could not load email icon ${network}: ${err}`);
    return null;
  }
}

function logoHeaderHtml(
  siteName: string,
  logo: { width?: number; height?: number; darkContent?: Buffer } | null,
): string {
  if (!logo) {
    return `<a href="${SITE_URL}" class="ec-ink" style="font-family:Gloock,Georgia,'Times New Roman',serif;font-size:26px;line-height:1.2;color:#24201d;text-decoration:none;">${escapeHtml(siteName)}</a>`;
  }
  const displayWidth = 180;
  const dims =
    logo.width && logo.height
      ? ` width="${displayWidth}" height="${Math.round((displayWidth * logo.height) / logo.width)}"`
      : ` width="${displayWidth}"`;
  const light = `<img class="logo-light" src="cid:${LOGO_CID}"${dims} alt="${escapeHtml(siteName)}" style="display:block;border:0;outline:none;text-decoration:none;max-width:${displayWidth}px;width:${displayWidth}px;height:auto;">`;
  if (!logo.darkContent) return `<a href="${SITE_URL}">${light}</a>`;
  const dark = `<img class="logo-dark" src="cid:${LOGO_DARK_CID}"${dims} alt="" style="display:block;border:0;outline:none;text-decoration:none;max-width:${displayWidth}px;width:${displayWidth}px;height:auto;">`;
  return `<a href="${SITE_URL}">${light}<!--[if !mso]><!-->${dark}<!--<![endif]--></a>`;
}

// Footer logo at the site footer's size (Base.astro renders it 94px wide,
// decorative alt — the © line beside it carries the name).
function logoFooterHtml(
  logo: { width?: number; height?: number; darkContent?: Buffer } | null,
): string {
  if (!logo) return '';
  const displayWidth = 94;
  const dims =
    logo.width && logo.height
      ? ` width="${displayWidth}" height="${Math.round((displayWidth * logo.height) / logo.width)}"`
      : ` width="${displayWidth}"`;
  const light = `<img class="logo-light" src="cid:${LOGO_CID}"${dims} alt="" style="display:block;margin:0 auto;border:0;outline:none;text-decoration:none;max-width:${displayWidth}px;width:${displayWidth}px;height:auto;">`;
  if (!logo.darkContent) return `<a href="${SITE_URL}">${light}</a>`;
  const dark = `<img class="logo-dark" src="cid:${LOGO_DARK_CID}"${dims} alt="" style="display:block;margin:0 auto;border:0;outline:none;text-decoration:none;max-width:${displayWidth}px;width:${displayWidth}px;height:auto;">`;
  return `<a href="${SITE_URL}">${light}<!--[if !mso]><!-->${dark}<!--<![endif]--></a>`;
}

const SOCIAL_LABELS: Record<string, string> = {
  instagram: 'Instagram',
  facebook: 'Facebook',
  email: 'Email',
  mariages: 'Mariages.net',
};

// Footer mirrors Base.astro: small logo on top, then one row — © line left,
// social icons center (CID PNGs above; text links for networks without an
// icon asset), Mentions légales right in ink. `links` and `icons` are
// parallel arrays aligned by index (url-less links already filtered out by
// the caller). Cells stack centered on small screens via .ec-foot-cell.
function acknowledgementFooterHtml(
  siteName: string,
  footerText: string,
  links: SocialLink[],
  icons: (EmailIconAttachment | null)[],
  footerLogoHtml: string,
): string {
  const textStyle =
    "font-family:Manrope,system-ui,-apple-system,'Segoe UI',sans-serif;font-size:12px;line-height:1.6;color:#24201d;";
  const linkStyle =
    "font-family:Manrope,system-ui,-apple-system,'Segoe UI',sans-serif;font-size:11px;letter-spacing:0.14em;text-transform:uppercase;color:#65725b;text-decoration:none;";
  const cells = links.map((link, i) => {
    const url = link.url ?? '';
    const network = link.network ?? '';
    const href = network === 'email' ? (url.startsWith('mailto:') ? url : `mailto:${url}`) : url;
    const label =
      SOCIAL_LABELS[network] ??
      (network ? network.charAt(0).toUpperCase() + network.slice(1) : 'Site');
    const icon = icons[i];
    const iconImg = (cid: string, cls: string, alt: string) =>
      `<img class="${cls}" src="cid:${cid}" width="22" height="22" alt="${alt}" style="display:block;border:0;outline:none;text-decoration:none;width:22px;height:22px;">`;
    const inner = icon
      ? `<a href="${escapeHtml(href)}">${iconImg(icon.cid, 'ec-icon-light', escapeHtml(label))}${
          icon.darkContent && icon.darkCid
            ? `<!--[if !mso]><!-->${iconImg(icon.darkCid, 'ec-icon-dark', '')}<!--<![endif]-->`
            : ''
        }</a>`
      : `<a href="${escapeHtml(href)}" class="ec-sage-text" style="${linkStyle}">${escapeHtml(label)}</a>`;
    return `<td align="center" valign="middle" style="padding:0 7px;">${inner}</td>`;
  });
  const socialRow =
    cells.length > 0
      ? `<table role="presentation" align="center" cellpadding="0" cellspacing="0" border="0"><tr>${cells.join('')}</tr></table>`
      : '';
  return (
    (footerLogoHtml
      ? `<table role="presentation" align="center" cellpadding="0" cellspacing="0" border="0"><tr><td align="center">${footerLogoHtml}</td></tr></table>`
      : '') +
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:14px;"><tr>` +
    `<td class="ec-foot-cell ec-ink" width="33%" valign="middle" style="${textStyle}text-align:left;">© ${new Date().getFullYear()} ${escapeHtml(siteName)}<br />${escapeHtml(footerText)}</td>` +
    `<td class="ec-foot-cell" width="34%" align="center" valign="middle">${socialRow}</td>` +
    `<td class="ec-foot-cell ec-ink" width="33%" valign="middle" style="${textStyle}text-align:right;"><a href="${SITE_URL}/mentions-legales" class="ec-ink" style="${textStyle}text-decoration:none;">Mentions légales</a></td>` +
    `</tr></table>`
  );
}

interface RecapEntry {
  label: string;
  value: string;
  column: string;
  values?: string[];
}

const recapLabelStyle =
  "font-family:Manrope,system-ui,-apple-system,'Segoe UI',sans-serif;font-size:12px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#655345;";

function recapValueHtml(entry: RecapEntry): string {
  return `<div class="ec-ink" style="font-family:Manrope,system-ui,-apple-system,'Segoe UI',sans-serif;font-size:15px;line-height:1.5;color:#24201d;">${escapeHtml(entry.value).replace(/\n/g, '<br>')}</div>`;
}

// Screenshot-style summary: the event essentials (date, lieu) each get
// their own tinted card; every other field gets a white bordered card in
// the same 2-column grid, with
// projet (sage pills, like the site chips) and the free-text message
// spanning the full width.
function recapHighlightHtml(entries: RecapEntry[]): string {
  if (entries.length === 0) return '';
  const cells = entries
    .map(
      (entry) =>
        `<td class="ec-half" width="50%" valign="top" style="height:100%;padding:6px;"><table role="presentation" width="100%" height="100%" cellpadding="0" cellspacing="0" border="0" style="height:100%;"><tr><td class="ec-card" style="background-color:#ffffff;border:1px solid #d9d3cc;border-radius:8px;padding:18px 20px;"><div class="ec-taupe" style="${recapLabelStyle}margin:0 0 4px;">${escapeHtml(entry.label)}</div>${recapValueHtml(entry)}</td></tr></table></td>`,
    )
    .join('');
  const filler = entries.length % 2 === 1 ? '<td class="ec-half" width="50%"></td>' : '';
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:18px 0 0;"><tr>${cells}${filler}</tr></table>`;
}

function recapCardBox(entry: RecapEntry): string {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td class="ec-card" style="background-color:#ffffff;border:1px solid #d9d3cc;border-radius:8px;padding:14px 16px;"><div class="ec-taupe" style="${recapLabelStyle}margin:0 0 4px;">${escapeHtml(entry.label)}</div>${recapValueHtml(entry)}</td></tr></table>`;
}

function recapProjetBox(entry: RecapEntry): string {
  const values = entry.values?.length ? entry.values : [entry.value];
  const pills = values
    .map(
      (value) =>
        `<span style="display:inline-block;margin:0 8px 8px 0;padding:7px 16px;border-radius:999px;background-color:#65725b;font-family:Manrope,system-ui,-apple-system,'Segoe UI',sans-serif;font-size:13px;font-weight:600;white-space:nowrap;color:#faf7f2;">${escapeHtml(value)}</span>`,
    )
    .join('');
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td class="ec-card" style="background-color:#ffffff;border:1px solid #d9d3cc;border-radius:8px;padding:14px 16px;"><div class="ec-taupe" style="${recapLabelStyle}margin:0 0 6px;">${escapeHtml(entry.label)}</div><div>${pills}</div></td></tr></table>`;
}

function recapCardsHtml(entries: RecapEntry[]): string {
  if (entries.length === 0) return '';
  const cards = entries.filter((entry) => entry.column !== 'message' && entry.column !== 'projet');
  const fullWidth = entries.filter(
    (entry) => entry.column === 'message' || entry.column === 'projet',
  );
  let rows = '';
  for (let i = 0; i < cards.length; i += 2) {
    const pair = cards.slice(i, i + 2);
    rows += `<tr>${pair.map((entry) => `<td class="ec-half" width="50%" valign="top" style="padding:6px;">${recapCardBox(entry)}</td>`).join('')}${pair.length === 1 ? '<td class="ec-half" width="50%"></td>' : ''}</tr>`;
  }
  for (const entry of fullWidth) {
    const box = entry.column === 'projet' ? recapProjetBox(entry) : recapCardBox(entry);
    rows += `<tr><td colspan="2" style="padding:6px;">${box}</td></tr>`;
  }
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0;">${rows}</table>`;
}

// Acknowledgement layout — transactional-confirmation structure (logo,
// headline + reference, summary box, detail cards, actions, help, footer
// band) transposed from the site, not imported: mail clients strip
// classes/webfonts, so site patterns (Base.astro header/footer, the
// btn-primary gold pill) are rebuilt with tables + inline styles on the
// same tokens
// (site/src/styles/global.css @theme): cream #faf7f2, ink #24201d,
// taupe #655345, sage #65725b, gold #e4b93a, hairline #d9d3cc.
// Gloock/Manrope stacks fall back to Georgia/system sans. Inline-first;
// the style block only carries small-screen adjustments and the dark-scheme
// token flip (site dark palette; sage/gold/taupe band stay constant).
const ACKNOWLEDGEMENT_HTML = `<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light dark">
<meta name="supported-color-schemes" content="light dark">
<style>
@media only screen and (max-width:600px){
.ec-pad{padding:28px 22px 24px !important}
.ec-h1{font-size:24px !important}
.ec-wrap{padding:16px 10px !important}
.ec-half{display:block !important;width:100% !important}
.ec-foot-cell{display:block !important;width:100% !important;text-align:center !important;padding:4px 0 !important}
}
.logo-dark,.ec-icon-dark{display:none !important}
@media (prefers-color-scheme: dark){
.logo-light,.ec-icon-light{display:none !important}
.logo-dark,.ec-icon-dark{display:block !important}
.ec-frame{background-color:#211d1a !important;border-top-color:#40382f !important}
.ec-card{background-color:#2e2823 !important;border-color:#40382f !important}
.ec-ink{color:#f3ede4 !important}
.ec-taupe,.ec-sage-text{color:#b3a08c !important}
}
</style>
</head>
<body bgcolor="#65725b" style="margin:0;padding:0;background-color:#65725b;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#65725b" style="background-color:#65725b;">
<tr><td align="center" class="ec-wrap" style="padding:32px 16px;">
<table class="ec-frame" role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" bgcolor="#faf7f2" style="width:100%;max-width:600px;background-color:#faf7f2;border-radius:8px;border-collapse:separate;">
<tr><td class="ec-frame" align="center" bgcolor="#faf7f2" style="background-color:#faf7f2;border-radius:8px 8px 0 0;padding:30px 24px 24px;">
<%= logoHtml %>
<div style="width:44px;height:2px;background-color:#e4b93a;margin:18px auto 0;font-size:0;line-height:0;">&nbsp;</div>
</td></tr>
<tr><td class="ec-pad" style="padding:24px 42px 24px;">
<h1 class="ec-h1 ec-ink" style="margin:0 0 10px;font-family:Gloock,Georgia,'Times New Roman',serif;font-weight:400;font-size:27px;line-height:1.2;color:#24201d;text-align:center;"><%= greetingHtml %></h1>
<div class="ec-taupe" style="text-align:center;font-family:Manrope,system-ui,-apple-system,'Segoe UI',sans-serif;font-size:14px;line-height:1.6;color:#655345;"><%= referenceLabel %></div>
<%= highlightHtml %>
<%= cardsHtml %>
<div class="ec-ink" style="margin-top:18px;font-family:Manrope,system-ui,-apple-system,'Segoe UI',sans-serif;font-size:16px;line-height:1.65;color:#24201d;"><%= introSignatureHtml %></div>
<table role="presentation" align="center" cellpadding="0" cellspacing="0" border="0" style="margin:10px auto 0;">
<tr><td align="center" bgcolor="#e4b93a" style="border-radius:999px;background-color:#e4b93a;">
<a href="https://atelierlimoun.fr" style="display:inline-block;padding:14px 38px;font-family:Manrope,system-ui,-apple-system,'Segoe UI',sans-serif;font-size:13px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;white-space:nowrap;color:#24201d;text-decoration:none;"><%= visitLabel %></a>
</td></tr>
</table>
</td></tr>
<tr><td class="ec-pad" bgcolor="#655345" style="background-color:#655345;padding:24px 42px 10px;">
<h2 align="center" style="margin:0 0 12px;text-align:center;font-family:Gloock,Georgia,'Times New Roman',serif;font-weight:700;font-size:21px;line-height:1.2;color:#faf7f2;"><%= questionLabel %></h2>
<div style="font-family:Manrope,system-ui,-apple-system,'Segoe UI',sans-serif;font-size:15px;line-height:1.65;color:#faf7f2;"><%= outroLeadHtml %></div>
</td></tr>
<tr><td class="ec-frame" align="center" bgcolor="#faf7f2" style="background-color:#faf7f2;border-top:1px solid #d9d3cc;border-radius:0 0 8px 8px;padding:20px 24px 24px;">
<%= footerHtml %>
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;

export default factories.createCoreController(
  'api::contact-message.contact-message',
  ({ strapi }: { strapi: Core.Strapi }) => ({
    async submit(ctx: SubmitContext) {
      const fail = (status: number, message: string) => {
        ctx.status = status;
        ctx.body = { error: { message } };
      };

      const rawBody =
        ctx.request.body && typeof ctx.request.body === 'object'
          ? (ctx.request.body as Record<string, unknown>)
          : null;
      const locale = rawBody?.locale === 'en' ? 'en' : 'fr-FR';
      const en = locale === 'en';
      const t = {
        tooMany: en
          ? 'Too many attempts — please try again in a few minutes.'
          : 'Trop de tentatives — réessayez dans quelques minutes.',
        invalid: en ? 'Invalid request.' : 'Requête invalide.',
        unavailable: en
          ? 'The form is currently unavailable.'
          : 'Le formulaire est indisponible pour le moment.',
        required: en
          ? 'Please fill in all required fields.'
          : 'Veuillez remplir tous les champs requis.',
        emailInvalid: en
          ? 'Please check your email address.'
          : 'Veuillez vérifier votre adresse email.',
        phoneInvalid: en
          ? 'Please check your phone number.'
          : 'Veuillez vérifier votre numéro de téléphone.',
        hello: en ? 'Hello' : 'Bonjour',
        and: en ? ' and ' : ' et ',
        recapIntro: en
          ? 'Here is a summary of your message:'
          : 'Voici le récapitulatif de votre message :',
        reference: en ? 'Your enquiry reference:' : 'Référence de votre demande :',
        visit: en ? 'Visit the atelier' : "Visiter l'atelier",
        question: en ? 'A question?' : 'Une question ?',
      };

      const ip = ctx.request.ip ?? 'unknown';
      if (throttled(ip)) {
        fail(429, t.tooMany);
        return;
      }

      const payload = rawBody;
      if (!payload) {
        fail(400, t.invalid);
        return;
      }

      // Honeypot: bots fill it, humans never see it. Answer success and
      // store nothing so the sender cannot tell it was caught.
      const trap = payload[HONEYPOT_FIELD];
      if (typeof trap === 'string' && trap.trim() !== '') {
        ctx.status = 200;
        ctx.body = { ok: true };
        return;
      }

      const contact = (await strapi
        .documents('api::contact.contact')
        .findFirst({ locale, status: 'published', populate: '*' })) as unknown as {
        fields?: ContactField[];
        acknowledgementEmail?: { subject?: string; intro?: string; outro?: string } | null;
      } | null;
      const defs = contact?.fields ?? [];
      if (defs.length === 0) {
        strapi.log.error('Contact submit rejected: no contact form fields configured');
        fail(500, t.unavailable);
        return;
      }

      const data: {
        prenom?: string;
        nom?: string;
        email?: string;
        telephone?: string;
        dates?: string;
        lieu?: string;
        projet?: string[];
        message?: string;
        extra?: Record<string, unknown>;
      } = {};
      const extra: Record<string, string | string[]> = {};
      for (const def of defs) {
        const name = def.name;
        if (!name || name === HONEYPOT_FIELD) continue;
        const value = payload[name];

        if (value === undefined || value === null || value === '') {
          if (def.required) {
            fail(422, t.required);
            return;
          }
          continue;
        }

        if (def.kind === 'checkboxes') {
          const items = Array.isArray(value) ? value : [value];
          if (def.required && items.length === 0) {
            fail(422, t.required);
            return;
          }
          if (
            items.length > MAX_ARRAY_ITEMS ||
            items.some((item) => typeof item !== 'string' || item.length > 200)
          ) {
            fail(422, t.invalid);
            return;
          }
          const strings = items.filter((item): item is string => typeof item === 'string');
          if (COLUMN_FIELDS[name] === 'projet') data.projet = strings;
          else extra[name] = strings;
          continue;
        }

        if (typeof value !== 'string' || value.length > 10000) {
          fail(422, t.invalid);
          return;
        }
        const trimmed = value.trim();
        if (def.required && trimmed === '') {
          fail(422, t.required);
          return;
        }
        if (def.kind === 'email' && trimmed !== '' && !EMAIL_RE.test(trimmed)) {
          fail(422, t.emailInvalid);
          return;
        }
        if (def.kind === 'tel' && trimmed !== '' && !TEL_RE.test(trimmed)) {
          fail(422, t.phoneInvalid);
          return;
        }
        if (def.kind === 'date' && trimmed !== '') {
          const days = trimmed.split(',').map((day) => day.trim());
          if (days.some((day) => !DATE_RE.test(day))) {
            fail(422, t.invalid);
            return;
          }
        }
        const column = COLUMN_FIELDS[name];
        if (column === 'prenom') data.prenom = trimmed;
        else if (column === 'nom') data.nom = trimmed;
        else if (column === 'email') data.email = trimmed;
        else if (column === 'telephone') data.telephone = trimmed;
        else if (column === 'dates') data.dates = trimmed;
        else if (column === 'lieu') data.lieu = trimmed;
        else if (column === 'message') data.message = trimmed;
        else extra[name] = trimmed;
      }

      if (!data.email) {
        fail(422, t.emailInvalid);
        return;
      }

      const entry = await strapi.documents('api::contact-message.contact-message').create({
        data: { ...data, extra, submittedAt: new Date().toISOString() },
      });

      // Recap for the visitor acknowledgement, labelled with the live CMS
      // field labels. Identity fields are left out — the visitor's and
      // partner's names, emails, and phones (they know them; the greeting
      // already carries the first names); dates become readable French dates
      // instead of ISO values.
      const recapEntries: RecapEntry[] = [];
      for (const def of defs) {
        if (!def.name || def.name === HONEYPOT_FIELD) continue;
        const column = COLUMN_FIELDS[def.name];
        if (column === 'email' || column === 'prenom' || column === 'nom' || column === 'telephone')
          continue;
        if (def.name.startsWith('partenaire')) continue;
        let value: string | undefined;
        if (column === 'dates') value = data.dates ? formatDates(data.dates) : undefined;
        else if (column === 'lieu') value = data.lieu;
        else if (column === 'message') value = data.message;
        else if (column === 'projet')
          value = data.projet ? formatChoices(def, data.projet) : undefined;
        else {
          const extraValue = extra[def.name];
          value = Array.isArray(extraValue) ? formatChoices(def, extraValue) : extraValue;
        }
        if (value) {
          const labels = column === 'projet' && data.projet ? choiceLabels(def) : undefined;
          recapEntries.push({
            label: def.label ?? def.name,
            value,
            column: column ?? 'extra',
            values: labels
              ? (data.projet ?? []).map((choice) => labels.get(choice) ?? choice)
              : undefined,
          });
        }
      }

      // MAIL_TO (deploy env) wins over the Global contactEmail: ops can
      // redirect notifications without touching owner-edited content. The
      // same Global entry feeds the acknowledgement header/footer (logo,
      // site name, footer text, social links) — defaults mirror Base.astro.
      let ownerEmail: string | undefined;
      let siteName = 'Atelier Limoun';
      let footerText = 'Tous droits réservés';
      let logoMedia: LogoMedia | null | undefined;
      let socialLinks: SocialLink[] = [];
      try {
        const global = (await strapi.documents('api::global.global').findFirst({
          locale,
          status: 'published',
          populate: '*',
        })) as unknown as {
          contactEmail?: string;
          siteName?: string;
          footerText?: string;
          logo?: LogoMedia | null;
          socialLinks?: SocialLink[] | null;
        } | null;
        ownerEmail = process.env.MAIL_TO?.trim() || global?.contactEmail;
        siteName = global?.siteName?.trim() || siteName;
        footerText = global?.footerText?.trim() || footerText;
        logoMedia = global?.logo;
        socialLinks = global?.socialLinks ?? [];
      } catch (err) {
        strapi.log.warn(`Could not resolve Global settings: ${err}`);
      }

      const emailService = (
        strapi.plugin('email') as unknown as {
          service(name: string): EmailService;
        }
      ).service('email');

      // No separate owner notification: the acknowledgement below BCCs the
      // owner (replyTo + bcc), so she already receives every submission.
      try {
        const ack = contact?.acknowledgementEmail;
        const subject = ack?.subject?.trim();
        const intro = ack?.intro?.trim();
        const outro = ack?.outro?.trim();
        if (subject && intro && outro) {
          const reference = entry.id ? String(entry.id) : entry.documentId.slice(-6).toUpperCase();
          const uniqueSubject = `${subject} #${reference}`;
          const partnerPrenomRaw = extra.partenairePrenom;
          const partnerPrenom = typeof partnerPrenomRaw === 'string' ? partnerPrenomRaw.trim() : '';
          // Copy the partner on the acknowledgement when they gave an email:
          // format-checked and deduped so a bad address can never sink the
          // main send, and the submitter/owner are not duplicated.
          const partnerEmailRaw = extra.partenaireEmail;
          const partnerEmail = typeof partnerEmailRaw === 'string' ? partnerEmailRaw.trim() : '';
          const partnerBcc =
            EMAIL_RE.test(partnerEmail) &&
            partnerEmail.toLowerCase() !== data.email.toLowerCase() &&
            partnerEmail.toLowerCase() !== ownerEmail?.toLowerCase()
              ? partnerEmail
              : undefined;
          const bccRecipients = [ownerEmail, partnerBcc].filter(Boolean) as string[];
          const firstNames = [data.prenom, partnerPrenom].filter(Boolean).join(t.and);
          const greeting = firstNames ? `${t.hello} ${firstNames},` : `${t.hello},`;
          const recapText = recapEntries.length
            ? `${t.recapIntro}\n${recapEntries.map((e) => `${e.label} : ${e.value}`).join('\n')}`
            : '';
          const referenceLabel = `${t.reference} #${reference}`;
          const highlightHtml = recapHighlightHtml(
            recapEntries.filter((e) => e.column === 'dates' || e.column === 'lieu'),
          );
          const cardsHtml = recapCardsHtml(
            recapEntries.filter((e) => e.column !== 'dates' && e.column !== 'lieu'),
          );
          // Split outro at the first blank line: the lead paragraph sits in
          // the taupe "Une question ?" band, the rest (signature) is grouped
          // with the intro between the button and that band.
          const outroParagraphs = outro
            .split(/\n{2,}/)
            .map((p) => p.trim())
            .filter(Boolean);
          const outroRest = outroParagraphs.slice(1).join('\n\n');
          const logo = await loadLogoAttachment(strapi, logoMedia);
          const socialEntries = socialLinks.filter((link) => Boolean(link.url));
          const socialIcons = await Promise.all(
            socialEntries.map(async (link, i) => {
              const icon = await loadEmailIcon(strapi, link.network);
              return icon
                ? {
                    ...icon,
                    cid: `icon-${link.network}-${i}`,
                    ...(icon.darkContent ? { darkCid: `icon-${link.network}-${i}-dark` } : {}),
                  }
                : null;
            }),
          );
          const attachments = [
            ...(logo
              ? [
                  { filename: logo.filename, content: logo.content, cid: LOGO_CID },
                  ...(logo.darkContent
                    ? [
                        {
                          filename: logo.darkFilename,
                          content: logo.darkContent,
                          cid: LOGO_DARK_CID,
                        },
                      ]
                    : []),
                ]
              : []),
            ...socialIcons.flatMap((icon) =>
              icon
                ? [
                    { filename: icon.filename, content: icon.content, cid: icon.cid },
                    ...(icon.darkContent && icon.darkCid
                      ? [
                          {
                            filename: icon.darkFilename,
                            content: icon.darkContent,
                            cid: icon.darkCid,
                          },
                        ]
                      : []),
                  ]
                : [],
            ),
          ].map((attachment) => ({ ...attachment, contentDisposition: 'inline' }));
          // Sent as Chloe, copy to her mailbox: her manual answer continues
          // the same thread even if the visitor never replies.
          await emailService.sendTemplatedEmail(
            {
              from: 'Atelier Limoun — Chloé <chloe@atelierlimoun.fr>',
              to: data.email,
              ...(ownerEmail ? { replyTo: ownerEmail } : {}),
              ...(bccRecipients.length ? { bcc: bccRecipients } : {}),
              ...(attachments.length ? { attachments } : {}),
            },
            {
              subject: '<%= acknowledgementSubject %>',
              html: ACKNOWLEDGEMENT_HTML,
              text: '<%= greeting %>\n\n<%= referenceLabel %>\n\n<%= intro %>\n\n<%= recap %>\n\n<%= outro %>',
            },
            {
              acknowledgementSubject: uniqueSubject,
              greeting,
              greetingHtml: escapeHtml(greeting),
              intro,
              recap: recapText,
              highlightHtml,
              cardsHtml,
              referenceLabel,
              visitLabel: t.visit,
              questionLabel: t.question,
              outro,
              outroLeadHtml: paragraphsHtml(outroParagraphs[0] ?? ''),
              introSignatureHtml: paragraphsHtml(outroRest ? `${intro}\n\n${outroRest}` : intro),
              logoHtml: logoHeaderHtml(siteName, logo),
              footerHtml: acknowledgementFooterHtml(
                siteName,
                footerText,
                socialEntries,
                socialIcons,
                logoFooterHtml(logo),
              ),
            },
          );
          try {
            await strapi.documents('api::contact-message.contact-message').update({
              documentId: entry.documentId,
              data: { acknowledgedAt: new Date().toISOString() },
            });
          } catch (err) {
            strapi.log.warn(`Could not stamp acknowledgedAt: ${err}`);
          }
        }
      } catch (err) {
        strapi.log.error(`Contact acknowledgement email failed: ${err}`);
      }

      ctx.status = 200;
      ctx.body = { ok: true };
    },
  }),
);
