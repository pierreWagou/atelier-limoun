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

const dateFormatter = new Intl.DateTimeFormat('fr-FR', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});

// ISO day list ("2026-09-12,2026-09-13") → readable French dates for mails.
function formatDates(raw: string): string {
  return raw
    .split(',')
    .map((day) => day.trim())
    .filter((day) => DATE_RE.test(day))
    .map((day) => {
      const [year, month, date] = day.split('-').map(Number);
      return dateFormatter.format(new Date(Date.UTC(year, month - 1, date)));
    })
    .join(', ');
}

// Checkbox values are slugs ("live-painting"); mail recaps show their labels.
function formatChoices(def: ContactField, values: string[]): string {
  const labels = new Map<string, string>();
  for (const line of (def.options ?? '').split('\n')) {
    const trimmed = line.trim();
    const sep = trimmed.indexOf('|');
    if (sep > 0) labels.set(trimmed.slice(sep + 1).trim(), trimmed.slice(0, sep).trim());
  }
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
    .map((p) => `<p style="margin:0 0 14px;">${p.replace(/\n/g, '<br>')}</p>`)
    .join('');
}

// Acknowledgement layout — site tokens (site/src/styles/global.css):
// cream #faf7f2, ink #24201d, taupe #655345, sage #65725b, gold #e4b93a,
// hairline #d9d3cc; Gloock/Manrope stacks fall back to Georgia/system sans
// (mail clients rarely carry the webfonts). All styles inline-first;
// the style block only carries the small-screen padding/size adjustments.
const ACKNOWLEDGEMENT_HTML = `<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light">
<style>
@media only screen and (max-width:600px){
.ec-pad{padding:28px 22px 24px !important}
.ec-h1{font-size:24px !important}
.ec-wrap{padding:16px 10px !important}
}
</style>
</head>
<body style="margin:0;padding:0;background-color:#faf7f2;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#faf7f2;">
<tr><td align="center" class="ec-wrap" style="padding:32px 16px;">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;background-color:#ffffff;border:1px solid #d9d3cc;border-radius:6px;border-collapse:separate;">
<tr><td align="center" style="background-color:#65725b;border-radius:5px 5px 0 0;padding:26px 32px 22px;">
<div style="font-family:Gloock,Georgia,'Times New Roman',serif;font-size:23px;line-height:1.2;color:#faf7f2;">Atelier Limoun</div>
<div style="width:44px;height:2px;background-color:#e4b93a;margin:12px auto 0;font-size:0;line-height:0;">&nbsp;</div>
</td></tr>
<tr><td class="ec-pad" style="padding:36px 42px 28px;">
<h1 class="ec-h1" style="margin:0 0 16px;font-family:Gloock,Georgia,'Times New Roman',serif;font-weight:400;font-size:27px;line-height:1.2;color:#24201d;text-align:center;"><%= greetingHtml %></h1>
<div style="width:44px;height:2px;background-color:#e4b93a;margin:0 auto 22px;font-size:0;line-height:0;">&nbsp;</div>
<div style="font-family:Manrope,system-ui,-apple-system,'Segoe UI',sans-serif;font-size:16px;line-height:1.65;color:#24201d;"><%= introHtml %></div>
<%= recapHtml %>
<div style="font-family:Manrope,system-ui,-apple-system,'Segoe UI',sans-serif;font-size:16px;line-height:1.65;color:#24201d;"><%= outroHtml %></div>
</td></tr>
<tr><td align="center" style="padding:18px 32px 24px;border-top:1px solid #d9d3cc;">
<a href="https://atelierlimoun.fr" style="font-family:Manrope,system-ui,-apple-system,'Segoe UI',sans-serif;font-size:11px;letter-spacing:0.16em;text-transform:uppercase;color:#65725b;text-decoration:none;">atelierlimoun.fr</a>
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

      const ip = ctx.request.ip ?? 'unknown';
      if (throttled(ip)) {
        fail(429, 'Trop de tentatives — réessayez dans quelques minutes.');
        return;
      }

      const payload =
        ctx.request.body && typeof ctx.request.body === 'object'
          ? (ctx.request.body as Record<string, unknown>)
          : null;
      if (!payload) {
        fail(400, 'Requête invalide.');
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
        .findFirst({ populate: '*' })) as unknown as {
        fields?: ContactField[];
        acknowledgementSubject?: string;
        acknowledgementIntro?: string;
        acknowledgementOutro?: string;
      } | null;
      const defs = contact?.fields ?? [];
      if (defs.length === 0) {
        strapi.log.error('Contact submit rejected: no contact form fields configured');
        fail(500, 'Le formulaire est indisponible pour le moment.');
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
            fail(422, 'Veuillez remplir tous les champs requis.');
            return;
          }
          continue;
        }

        if (def.kind === 'checkboxes') {
          const items = Array.isArray(value) ? value : [value];
          if (def.required && items.length === 0) {
            fail(422, 'Veuillez remplir tous les champs requis.');
            return;
          }
          if (
            items.length > MAX_ARRAY_ITEMS ||
            items.some((item) => typeof item !== 'string' || item.length > 200)
          ) {
            fail(422, 'Requête invalide.');
            return;
          }
          const strings = items.filter((item): item is string => typeof item === 'string');
          if (COLUMN_FIELDS[name] === 'projet') data.projet = strings;
          else extra[name] = strings;
          continue;
        }

        if (typeof value !== 'string' || value.length > 10000) {
          fail(422, 'Requête invalide.');
          return;
        }
        const trimmed = value.trim();
        if (def.required && trimmed === '') {
          fail(422, 'Veuillez remplir tous les champs requis.');
          return;
        }
        if (def.kind === 'email' && trimmed !== '' && !EMAIL_RE.test(trimmed)) {
          fail(422, 'Veuillez vérifier votre adresse email.');
          return;
        }
        if (def.kind === 'tel' && trimmed !== '' && !TEL_RE.test(trimmed)) {
          fail(422, 'Veuillez vérifier votre numéro de téléphone.');
          return;
        }
        if (def.kind === 'date' && trimmed !== '') {
          const days = trimmed.split(',').map((day) => day.trim());
          if (days.some((day) => !DATE_RE.test(day))) {
            fail(422, 'Requête invalide.');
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
        fail(422, 'Veuillez vérifier votre adresse email.');
        return;
      }

      const entry = await strapi.documents('api::contact-message.contact-message').create({
        data: { ...data, extra, submittedAt: new Date().toISOString() },
      });

      // Recap for the visitor acknowledgement, labelled with the live CMS
      // field labels. The visitor's own email is left out (they know it);
      // dates become readable French dates instead of ISO values.
      const recapEntries: { label: string; value: string }[] = [];
      for (const def of defs) {
        if (!def.name || def.name === HONEYPOT_FIELD) continue;
        const column = COLUMN_FIELDS[def.name];
        if (column === 'email') continue;
        let value: string | undefined;
        if (column === 'prenom') value = data.prenom;
        else if (column === 'nom') value = data.nom;
        else if (column === 'telephone') value = data.telephone;
        else if (column === 'dates') value = data.dates ? formatDates(data.dates) : undefined;
        else if (column === 'lieu') value = data.lieu;
        else if (column === 'message') value = data.message;
        else if (column === 'projet')
          value = data.projet ? formatChoices(def, data.projet) : undefined;
        else {
          const extraValue = extra[def.name];
          value = Array.isArray(extraValue) ? formatChoices(def, extraValue) : extraValue;
        }
        if (value) recapEntries.push({ label: def.label ?? def.name, value });
      }

      // MAIL_TO (deploy env) wins over the Global contactEmail: ops can
      // redirect notifications without touching owner-edited content.
      let ownerEmail: string | undefined;
      try {
        const global = (await strapi.documents('api::global.global').findFirst()) as unknown as {
          contactEmail?: string;
        } | null;
        ownerEmail = process.env.MAIL_TO?.trim() || global?.contactEmail;
      } catch (err) {
        strapi.log.warn(`Could not resolve notification recipient: ${err}`);
      }

      const emailService = (
        strapi.plugin('email') as unknown as {
          service(name: string): EmailService;
        }
      ).service('email');

      try {
        if (!ownerEmail) {
          strapi.log.warn(
            'Contact message saved but no recipient: set MAIL_TO or Global contactEmail',
          );
        } else {
          const emailBody: Record<string, string> = {};
          if (data.prenom) emailBody.prenom = data.prenom;
          if (data.nom) emailBody.nom = data.nom;
          if (data.email) emailBody.email = data.email;
          if (data.telephone) emailBody.telephone = data.telephone;
          if (data.dates) emailBody.dates = data.dates;
          if (data.lieu) emailBody.lieu = data.lieu;
          if (data.projet) emailBody.projet = data.projet.join(', ');
          if (data.message) emailBody.message = data.message;
          for (const [key, value] of Object.entries(extra)) {
            emailBody[`extra.${key}`] = typeof value === 'string' ? value : JSON.stringify(value);
          }
          const lines = Object.entries(emailBody).map(([key, value]) => `${key}: ${value}`);
          await emailService.send({
            to: ownerEmail,
            replyTo: data.email,
            subject: 'Nouveau projet — Atelier Limoun',
            text: lines.join('\n'),
          });
          try {
            await strapi.documents('api::contact-message.contact-message').update({
              documentId: entry.documentId,
              data: { notifiedAt: new Date().toISOString() },
            });
          } catch (err) {
            strapi.log.warn(`Could not stamp notifiedAt: ${err}`);
          }
        }
      } catch (err) {
        // The entry is already saved; a mail failure must never lose it.
        strapi.log.error(`Contact notification email failed: ${err}`);
      }

      try {
        const subject = contact?.acknowledgementSubject?.trim();
        const intro = contact?.acknowledgementIntro?.trim();
        const outro = contact?.acknowledgementOutro?.trim();
        if (subject && intro && outro) {
          const reference = entry.id ? String(entry.id) : entry.documentId.slice(-6).toUpperCase();
          const uniqueSubject = `${subject} #${reference}`;
          const greeting = data.prenom ? `Bonjour ${data.prenom},` : 'Bonjour,';
          const recapText = recapEntries.length
            ? `Voici le récapitulatif de votre message :\n${recapEntries.map((e) => `${e.label} : ${e.value}`).join('\n')}`
            : '';
          const recapHtml = recapEntries.length
            ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;margin:26px 0 28px;">` +
              `<tr><td style="padding:0 0 8px;font-family:Manrope,system-ui,-apple-system,'Segoe UI',sans-serif;font-size:12px;font-weight:700;letter-spacing:0.14em;text-transform:uppercase;color:#655345;">Récapitulatif de votre demande</td></tr>` +
              recapEntries
                .map(
                  (e) =>
                    `<tr><td style="padding:10px 0;border-top:1px solid #d9d3cc;font-family:Manrope,system-ui,-apple-system,'Segoe UI',sans-serif;"><div style="font-size:12px;letter-spacing:0.06em;text-transform:uppercase;color:#655345;margin:0 0 2px;">${escapeHtml(e.label)}</div><div style="font-size:15px;line-height:1.55;color:#24201d;">${escapeHtml(e.value).replace(/\n/g, '<br>')}</div></td></tr>`,
                )
                .join('') +
              `</table>`
            : '';
          // Sent as Chloe, copy to her mailbox: her manual answer continues
          // the same thread even if the visitor never replies.
          await emailService.sendTemplatedEmail(
            {
              from: 'Atelier Limoun — Chloé <chloe@atelierlimoun.fr>',
              to: data.email,
              ...(ownerEmail ? { replyTo: ownerEmail, bcc: ownerEmail } : {}),
            },
            {
              subject: '<%= acknowledgementSubject %>',
              html: ACKNOWLEDGEMENT_HTML,
              text: '<%= greeting %>\n\n<%= intro %>\n\n<%= recap %>\n\n<%= outro %>',
            },
            {
              acknowledgementSubject: uniqueSubject,
              greeting,
              greetingHtml: escapeHtml(greeting),
              intro,
              introHtml: paragraphsHtml(intro),
              recap: recapText,
              recapHtml,
              outro,
              outroHtml: paragraphsHtml(outro),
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
