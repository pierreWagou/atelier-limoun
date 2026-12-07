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
  kind?: string;
  required?: boolean;
}

interface EmailService {
  send(options: Record<string, unknown>): Promise<void>;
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

function isNonEmpty(value: unknown): boolean {
  if (Array.isArray(value)) return value.length > 0;
  return typeof value === 'string' && value.trim() !== '';
}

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
        .findFirst({ populate: '*' })) as unknown as { fields?: ContactField[] } | null;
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

      await strapi.documents('api::contact-message.contact-message').create({
        data: { ...data, extra, submittedAt: new Date().toISOString() },
      });

      try {
        const global = (await strapi.documents('api::global.global').findFirst()) as unknown as {
          contactEmail?: string;
        } | null;
        const to = global?.contactEmail ?? process.env.MAIL_TO;
        if (!to) {
          strapi.log.warn('Contact message saved but no recipient: set contactEmail or MAIL_TO');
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
          const emailService = (
            strapi.plugin('email') as unknown as {
              service(name: string): EmailService;
            }
          ).service('email');
          await emailService.send({
            to,
            replyTo: data.email,
            subject: 'Nouveau projet — Atelier Limoun',
            text: lines.join('\n'),
          });
        }
      } catch (err) {
        // The entry is already saved; a mail failure must never lose it.
        strapi.log.error(`Contact notification email failed: ${err}`);
      }

      ctx.status = 200;
      ctx.body = { ok: true };
    },
  }),
);
