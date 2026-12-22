import crypto from 'node:crypto';
import { existsSync, statSync } from 'node:fs';
import path from 'node:path';
import type { Core } from '@strapi/strapi';

const PUBLIC_READ_ACTIONS = [
  'api::global.global.find',
  'api::global.global.findOne',
  'api::home.home.find',
  'api::home.home.findOne',
  'api::page.page.find',
  'api::page.page.findOne',
  'api::service.service.find',
  'api::service.service.findOne',
  'api::service-setting.service-setting.find',
  'api::service-setting.service-setting.findOne',
  'api::testimonial.testimonial.find',
  'api::testimonial.testimonial.findOne',
  'api::gallery.gallery.find',
  'api::gallery.gallery.findOne',
  'api::painting.painting.find',
  'api::painting.painting.findOne',
  // Weddings are intentionally not public: the site reads them only via
  // painting/stationery relations. Grants are additive-only, so existing
  // DBs keep the old wedding grants until revoked manually.
  'api::stationery.stationery.find',
  'api::stationery.stationery.findOne',
  'api::contact.contact.find',
  'api::contact.contact.findOne',
  // Media metadata (name/url/dims only): the site resolves wallpaper and
  // artwork motifs by file name at build time. Uploads stay admin-only.
  'plugin::upload.content-api.find',
  'plugin::upload.content-api.findOne',
  // Folder listing for folder-driven carousels (read-only metadata,
  // same shape as the upload reads above).
  'api::folder-media.folder-media.list',
];

// The submit route is the only public write on the whole API. The
// contact-message CRUD actions stay admin-only; only this custom action
// is granted, and it validates + throttles before storing anything.
const PUBLIC_WRITE_ACTIONS = ['api::contact-message.contact-message.submit'];

async function grantPublicRead({ strapi }: { strapi: Core.Strapi }) {
  const publicRole = await strapi.db
    .query('plugin::users-permissions.role')
    .findOne({ where: { type: 'public' } });
  if (!publicRole) return;

  const existing = await strapi.db
    .query('plugin::users-permissions.permission')
    .findMany({ where: { role: publicRole.id } });
  const granted = new Set(existing.map((p) => p.action));

  for (const action of [...PUBLIC_READ_ACTIONS, ...PUBLIC_WRITE_ACTIONS]) {
    if (!granted.has(action)) {
      await strapi.db.query('plugin::users-permissions.permission').create({
        data: { action, role: publicRole.id },
      });
    }
  }
  strapi.log.info('Public permissions granted for content APIs (read + contact submit)');
}

function isUniqueViolation(err: unknown): boolean {
  const e = err as { name?: string; message?: string };
  return e?.name === 'ValidationError' && /unique/i.test(e?.message ?? '');
}

// Fill fields that did not exist at first boot; never overwrite owner copy.
// Returns true when it patched the draft, so callers can publish the change.
async function backfillEmpty(
  strapi: Core.Strapi,
  uid: Parameters<Core.Strapi['documents']>[0],
  defaults: Record<string, string | null>,
): Promise<boolean> {
  const entries = await strapi.documents(uid).findMany({ limit: 1 });
  const entry = entries[0] as unknown as Record<string, unknown> | undefined;
  if (!entry) return false;
  const patch: Record<string, string> = {};
  for (const [key, value] of Object.entries(defaults)) {
    if ((entry[key] === null || entry[key] === undefined || entry[key] === '') && value !== null) {
      patch[key] = value;
    }
  }
  if (Object.keys(patch).length > 0) {
    await strapi.documents(uid).update({ documentId: entry.documentId as string, data: patch });
    return true;
  }
  return false;
}

async function seedDemoContent({ strapi }: { strapi: Core.Strapi }) {
  if (process.env.SEED_DEMO === 'false') return;

  try {
    let seeded = false;

    const hasGlobal = await strapi.documents('api::global.global').findMany({ limit: 1 });
    if (hasGlobal.length === 0) {
      const global = await strapi.documents('api::global.global').create({
        data: {
          siteName: 'Atelier Limoun',
          tagline: 'Créations artisanales',
          contactEmail: 'contact@atelierlimoun.fr',
          footerText: 'Tous droits réservés',
          socialLinks: [
            { network: 'instagram', url: 'https://instagram.com/atelier.limoun' },
            { network: 'email', url: 'contact@atelierlimoun.fr' },
          ],
          galleryTitle: 'Galerie',
          gallerySeoTitle: 'Galerie — Peintures et Papeteries de Mariage',
          gallerySeoDescription:
            'Découvrez les peintures réalisées en direct et les papeteries de mariage sur mesure créées par Atelier Limoun.',
          ctaTitle: 'Une question ?',
          ctaSubtitle:
            "J'ai hâte d'en savoir plus sur votre histoire\net de découvrir ce que nous pourrions imaginer ensemble !",
          ctaButtonLabel: 'Parlons de votre projet',
          moreLabel: 'En savoir +',
          testimonialsTitle: "Les mots d'amour de nos mariés",
        },
      });
      await strapi.documents('api::global.global').publish({ documentId: global.documentId });
      seeded = true;
    } else {
      // Backfill label fields added after first boot; never touch owner copy.
      const patched = await backfillEmpty(strapi, 'api::global.global', {
        galleryTitle: 'Galerie',
        gallerySeoTitle: 'Galerie — Peintures et Papeteries de Mariage',
        gallerySeoDescription:
          'Découvrez les peintures réalisées en direct et les papeteries de mariage sur mesure créées par Atelier Limoun.',
        ctaTitle: 'Une question ?',
        ctaSubtitle:
          "J'ai hâte d'en savoir plus sur votre histoire\net de découvrir ce que nous pourrions imaginer ensemble !",
        ctaButtonLabel: 'Parlons de votre projet',
        moreLabel: 'En savoir +',
        testimonialsTitle: "Les mots d'amour de nos mariés",
      });
      if (patched) {
        const current = await strapi.documents('api::global.global').findMany({ limit: 1 });
        const documentId = (current[0] as unknown as Record<string, unknown> | undefined)
          ?.documentId as string | undefined;
        if (documentId) await strapi.documents('api::global.global').publish({ documentId });
      }
    }

    const hasHome = await strapi.documents('api::home.home').findMany({ limit: 1 });
    if (hasHome.length === 0) {
      const home = await strapi.documents('api::home.home').create({
        data: {
          title: 'Atelier Limoun',
          subtitle: 'Créations artisanales sur mesure',
          intro: "<p>Bienvenue à l'Atelier Limoun. Découvrez nos créations et notre galerie.</p>",
          heroTitle: 'Donner vie à votre plus belle histoire',
          heroBaseline: 'Basée en Provence ● disponible partout',
          servicesTitle: 'Prestations',
          storiesTitle: 'Découvrez leurs histoires',
          storiesLinkLabel: 'Découvrir la galerie',
          seoTitle: 'Peinture et Papeterie de Mariage sur Mesure',
          seoDescription:
            'Peinture et papeterie de mariage sur mesure en Provence : des créations uniques, pensées pour raconter votre histoire.',
        },
      });
      await strapi.documents('api::home.home').publish({ documentId: home.documentId });
      seeded = true;
    } else {
      const patched = await backfillEmpty(strapi, 'api::home.home', {
        seoTitle: 'Peinture et Papeterie de Mariage sur Mesure',
        seoDescription:
          'Peinture et papeterie de mariage sur mesure en Provence : des créations uniques, pensées pour raconter votre histoire.',
        heroTitle: 'Donner vie à votre plus belle histoire',
        heroBaseline: 'Basée en Provence ● disponible partout',
        servicesTitle: 'Prestations',
        storiesTitle: 'Découvrez leurs histoires',
        storiesLinkLabel: 'Découvrir la galerie',
      });
      if (patched) {
        const current = await strapi.documents('api::home.home').findMany({ limit: 1 });
        const documentId = (current[0] as unknown as Record<string, unknown> | undefined)
          ?.documentId as string | undefined;
        if (documentId) await strapi.documents('api::home.home').publish({ documentId });
      }
    }

    // Service-generic labels (moved out of Global): seed defaults on
    // empty databases, backfill empties otherwise — never touch owner copy.
    const SERVICE_SETTINGS_DEFAULTS = {
      stepsTitle: 'Fonctionnement',
      formulesTitle: 'Formules',
      detailsTitle: 'Détails pratiques',
      pricePrefix: 'À partir de',
      includesLabel: 'Comprend :',
    };
    const hasServiceSettings = await strapi
      .documents('api::service-setting.service-setting')
      .findMany({ limit: 1 });
    if (hasServiceSettings.length === 0) {
      const settings = await strapi
        .documents('api::service-setting.service-setting')
        .create({ data: { ...SERVICE_SETTINGS_DEFAULTS } });
      await strapi
        .documents('api::service-setting.service-setting')
        .publish({ documentId: settings.documentId });
      seeded = true;
    } else {
      const patched = await backfillEmpty(
        strapi,
        'api::service-setting.service-setting',
        SERVICE_SETTINGS_DEFAULTS,
      );
      if (patched) {
        const current = await strapi
          .documents('api::service-setting.service-setting')
          .findMany({ limit: 1 });
        const documentId = (current[0] as unknown as Record<string, unknown> | undefined)
          ?.documentId as string | undefined;
        if (documentId)
          await strapi.documents('api::service-setting.service-setting').publish({ documentId });
      }
    }

    // Demo gallery fixture (CI only): the entry and its photos exist solely
    // so E2E has images to render on CI's throwaway DB (SEED_DEMO_MEDIA=1)
    // — never created on dev, staging, or prod, so it cannot clutter a real
    // media library or resurrect after deletion there. Fixture photos are
    // brand icons reused as layout stand-ins; only the demo gallery
    // (slug-gated) is ever touched — owner entries keep whatever the
    // owner uploaded, including nothing.
    if (process.env.SEED_DEMO_MEDIA === '1') {
      const DEMO_FIXTURES = ['demo-wall-1.png', 'demo-wall-2.png', 'demo-wall-3.png'];
      const demoGallery = (await strapi.documents('api::gallery.gallery').findMany({
        filters: { slug: 'exemple-de-galerie' },
        populate: { coverImage: true, gallery: true },
      })) as unknown as Record<string, unknown>[];
      let demoDocumentId = demoGallery[0]?.documentId as string | undefined;
      if (!demoDocumentId) {
        const galleryEntry = await strapi.documents('api::gallery.gallery').create({
          data: {
            title: 'Exemple de galerie',
            slug: 'exemple-de-galerie',
            description: 'Un exemple de démonstration, remplacez-le depuis le CMS.',
            order: 1,
          },
        });
        demoDocumentId = galleryEntry.documentId;
        seeded = true;
      }
      const demoEntry = (
        await strapi.documents('api::gallery.gallery').findMany({
          filters: { slug: 'exemple-de-galerie' },
          populate: { coverImage: true, gallery: true },
        })
      )[0] as unknown as Record<string, unknown> | undefined;
      const demoGalleryMedia = demoEntry?.gallery as unknown[] | undefined;
      if (
        process.env.SEED_DEMO_MEDIA === '1' &&
        demoEntry &&
        !demoEntry.coverImage &&
        (!demoGalleryMedia || demoGalleryMedia.length === 0)
      ) {
        const fixturePaths = DEMO_FIXTURES.map((name) =>
          path.join(process.cwd(), 'seed', name),
        ).filter((filePath) => {
          if (existsSync(filePath)) return true;
          strapi.log.warn(
            `Skipping demo gallery image (no seed fixture): ${path.basename(filePath)}`,
          );
          return false;
        });
        if (fixturePaths.length > 0) {
          try {
            const uploaded = await strapi
              .plugin('upload')
              .service('upload')
              .upload({
                data: {},
                files: fixturePaths.map((filePath) => ({
                  filepath: filePath,
                  originalFilename: path.basename(filePath),
                  mimetype: 'image/png',
                  size: statSync(filePath).size,
                })),
              });
            const ids = (Array.isArray(uploaded) ? uploaded : [uploaded]).map(
              (file) => (file as unknown as { id: number }).id,
            );
            await strapi.documents('api::gallery.gallery').update({
              documentId: demoDocumentId,
              data: { coverImage: ids[0], gallery: ids.slice(1) },
            });
            seeded = true;
          } catch (err) {
            strapi.log.warn(`Skipping demo gallery images: ${(err as Error).message}`);
          }
        }
      }
      if (demoDocumentId) {
        await strapi.documents('api::gallery.gallery').publish({
          documentId: demoDocumentId,
        });
      }
    }

    const demoPage = await strapi.documents('api::page.page').findMany({
      filters: { slug: 'a-propos' },
    });
    if (demoPage.length === 0) {
      const page = await strapi.documents('api::page.page').create({
        data: {
          title: 'À propos',
          slug: 'a-propos',
          content: "<p>Page de démonstration. Éditez-la depuis l'admin du CMS.</p>",
        },
      });
      await strapi.documents('api::page.page').publish({ documentId: page.documentId });
      seeded = true;
    }

    if (await seedDemoPages({ strapi })) seeded = true;
    if (await seedContactForm({ strapi })) seeded = true;
    await backfillContactAcknowledgement({ strapi });
    await backfillContactPartnerFields({ strapi });
    await backfillContactProjectGroups({ strapi });
    await backfillContactSuccessMessage({ strapi });
    await backfillContactMessageOptional({ strapi });
    {
      const patched = await backfillEmpty(strapi, 'api::contact.contact', {
        seoTitle: 'Contact — Devis Peinture et Papeterie de Mariage',
        seoDescription:
          'Une question, un devis ? Écrivez à Atelier Limoun pour votre toile de mariage peinte en direct ou votre papeterie de mariage sur mesure.',
      });
      if (patched) {
        const current = await strapi.documents('api::contact.contact').findMany({ limit: 1 });
        const documentId = (current[0] as unknown as Record<string, unknown> | undefined)
          ?.documentId as string | undefined;
        if (documentId) await strapi.documents('api::contact.contact').publish({ documentId });
      }
    }
    await backfillServiceKickers({ strapi });
    await backfillServiceDetails({ strapi });
    await backfillToilesPaintings({ strapi });
    if (await seedServices({ strapi })) seeded = true;
    if (await seedTestimonials({ strapi })) seeded = true;

    if (seeded) strapi.log.info('Demo content seeded');
  } catch (err) {
    if (isUniqueViolation(err)) {
      strapi.log.warn('Demo seed collided with a concurrent boot; skipping the duplicate.');
      return;
    }
    throw err;
  }
}

interface AdminUserService {
  exists(): Promise<boolean>;
  createFirstAdmin(attributes: {
    firstname: string;
    lastname: string;
    email: string;
    password: string;
  }): Promise<unknown>;
}

// Dev-only fallback password outside production; real credentials stay in env.
async function seedAdminUser({ strapi }: { strapi: Core.Strapi }) {
  const userService = strapi.service('admin::user') as AdminUserService;
  if (await userService.exists()) return;

  const email = process.env.SEED_ADMIN_EMAIL ?? 'dev@atelierlimoun.fr';
  const password = process.env.SEED_ADMIN_PASSWORD;
  if (!password) {
    if (process.env.NODE_ENV === 'production') {
      strapi.log.info(
        'No admin user yet: create one at /admin or set SEED_ADMIN_EMAIL/SEED_ADMIN_PASSWORD',
      );
      return;
    }
    strapi.log.warn(
      'Creating default dev admin (dev@atelierlimoun.fr) — development only, never use in production',
    );
    await userService.createFirstAdmin({
      firstname: 'Atelier',
      lastname: 'Dev',
      email,
      password: 'Dev12345',
    });
    return;
  }

  await userService.createFirstAdmin({
    firstname: process.env.SEED_ADMIN_FIRSTNAME ?? 'Admin',
    lastname: process.env.SEED_ADMIN_LASTNAME ?? '',
    email,
    password,
  });
  strapi.log.info(`Admin user created for ${email}`);
}

async function seedDemoPages({ strapi }: { strapi: Core.Strapi }) {
  // Per-slug guards below keep existing editorial content untouched while
  // still backfilling demo pages missing from the database.
  // NOTE: no `accueil` or `contact` pages here. /contact is driven by the
  // contact single type, and the home hero is driven 100% by the home
  // singleton — either slug would collide with or shadow a dedicated route.
  const seeds = [
    {
      title: 'Mentions légales',
      slug: 'mentions-legales',
      seoNoIndex: true,
      content: '<p>Page de démonstration. Éditez-la depuis l’admin du CMS.</p>',
    },
  ];

  let seeded = false;
  for (const data of seeds) {
    const existing = await strapi.documents('api::page.page').findMany({
      filters: { slug: data.slug },
    });
    if (existing.length > 0) continue;
    const entry = await strapi.documents('api::page.page').create({ data });
    await strapi.documents('api::page.page').publish({ documentId: entry.documentId });
    seeded = true;
  }
  return seeded;
}

// Visitor acknowledgement email copy (contact single type). Shared by the
// seed and the backfill below so fresh and existing databases get the same
// defaults; the submit controller skips the acknowledgement while any of
// these is empty, which doubles as the owner's off-switch.
const ACKNOWLEDGEMENT_DEFAULTS = {
  subject: 'Atelier Limoun ● Demande',
  intro:
    'Merci pour votre message ! Je l’ai bien reçu, je reviens vers vous sous 2–3 jours ouvrés.',
  outro:
    'Vous pouvez répondre directement à cet email pour ajouter des précisions.\n\nÀ très vite,\nAtelier Limoun',
};

// Optional partner identity (step 1 of the site wizard): required=false
// in the CMS — the site requires both names only when the visitor opts
// in. Unknown to the submit columns, so values land in `extra` (by design).
type ContactFieldDef = {
  label: string;
  name: string;
  kind: 'text' | 'email' | 'tel' | 'date' | 'textarea' | 'checkboxes';
  required: boolean;
  placeholder?: string;
  options?: string;
};
const PARTNER_CONTACT_FIELDS: ContactFieldDef[] = [
  { label: 'Prénom', name: 'partenairePrenom', kind: 'text', required: false },
  { label: 'Nom', name: 'partenaireNom', kind: 'text', required: false },
  { label: 'Email', name: 'partenaireEmail', kind: 'email', required: false },
  { label: 'Numéro de téléphone', name: 'partenaireTelephone', kind: 'tel', required: false },
];

// Partner labels dropped their redundant "de votre partenaire" suffix (the
// wizard step is titled "Votre partenaire"): fields still carrying the old
// seed label get renamed by the backfill; owner-customised labels stay.
const STALE_PARTNER_LABELS: Record<string, string> = {
  partenairePrenom: 'Prénom de votre partenaire',
  partenaireNom: 'Nom de votre partenaire',
  partenaireEmail: 'Email de votre partenaire',
  partenaireTelephone: 'Numéro de téléphone de votre partenaire',
};

// Project choices grouped under « Peinture » / « Papeterie » headers (a
// line without `|` is a group header), each group ending with its own
// « Autre ». Databases still carrying a flat seed list (the two variants
// below) get migrated by backfillContactProjectGroups.
const PROJECT_GROUPED_OPTIONS =
  'Peinture\nLive-painting|live-painting\nPeinture en atelier|atelier\nAutre|autre-peinture\nPapeterie\nIllustration unique|illustration\nFaire-part|faire-part\nPapeterie complète|complete\nAutre|autre-papeterie';
const STALE_PROJET_OPTIONS = new Set([
  'Peinture de mariage\nLive painting|live-painting\nPeinture en atelier|atelier\nPapeterie de mariage\nIllustration unique|illustration\nFaire-part|faire-part\nPapeterie complète|complete\nAutre|autre',
  'Peinture de mariage|peinture\nLive-painting|live-painting\nPeinture en atelier|atelier\nPapeterie de mariage|papeterie\nIllustration unique|illustration\nFaire-part|faire-part\nPapeterie complète|complete\nAutre|autre',
  'Peinture\nPeinture de mariage|peinture\nLive-painting|live-painting\nPeinture en atelier|atelier\nAutre|autre-peinture\nPapeterie\nPapeterie de mariage|papeterie\nIllustration unique|illustration\nFaire-part|faire-part\nPapeterie complète|complete\nAutre|autre-papeterie',
]);

const CONTACT_SUCCESS_MESSAGE =
  'Merci de votre confiance ! Votre demande a bien été confirmée et je reviens vers vous rapidement.';
const STALE_SUCCESS_MESSAGES = new Set([
  'Merci ! Votre message a bien été envoyé — je reviens vers vous très vite.',
  'Merci ! Votre message a bien été envoyé.\nJe reviens vers vous rapidement.',
]);

async function seedContactForm({ strapi }: { strapi: Core.Strapi }) {
  const existing = await strapi.documents('api::contact.contact').findMany({ limit: 1 });
  if (existing.length > 0) return false;
  const contact = await strapi.documents('api::contact.contact').create({
    data: {
      title: 'Parlez-moi de votre projet',
      fields: [
        { label: 'Prénom', name: 'prenom', kind: 'text', required: true },
        { label: 'Nom', name: 'nom', kind: 'text', required: true },
        { label: 'Email', name: 'email', kind: 'email', required: true },
        { label: 'Numéro de tél (facultatif)', name: 'telephone', kind: 'tel', required: false },
        ...PARTNER_CONTACT_FIELDS,
        { label: 'Date du mariage', name: 'date', kind: 'date', required: true },
        { label: 'Lieu du mariage', name: 'lieu', kind: 'text', required: true },
        {
          label: 'Votre projet',
          name: 'projet',
          kind: 'checkboxes',
          required: true,
          options: PROJECT_GROUPED_OPTIONS,
        },
        {
          label: 'Parlez-moi de vos idées et envies',
          name: 'message',
          kind: 'textarea',
          required: false,
        },
      ],
      submitLabel: 'Envoyer',
      seoTitle: 'Contact — Devis Peinture et Papeterie de Mariage',
      seoDescription:
        'Une question, un devis ? Écrivez à Atelier Limoun pour votre toile de mariage peinte en direct ou votre papeterie de mariage sur mesure.',
      successMessage: CONTACT_SUCCESS_MESSAGE,
      acknowledgementEmail: { ...ACKNOWLEDGEMENT_DEFAULTS },
    },
  });
  await strapi.documents('api::contact.contact').publish({ documentId: contact.documentId });
  return true;
}

// Fill any empty acknowledgement component field with the seed default so
// acks start on deploy, without ever overwriting copy the owner edited.
async function backfillContactAcknowledgement({ strapi }: { strapi: Core.Strapi }) {
  const entries = await strapi.documents('api::contact.contact').findMany({
    populate: ['acknowledgementEmail'],
    limit: 1,
  });
  const entry = entries[0] as unknown as
    | {
        documentId?: string;
        acknowledgementEmail?: { subject?: string; intro?: string; outro?: string } | null;
      }
    | undefined;
  if (!entry?.documentId) return;
  const component = entry.acknowledgementEmail ?? {};
  const resolved = {
    subject: component.subject?.trim() || ACKNOWLEDGEMENT_DEFAULTS.subject,
    intro: component.intro?.trim() || ACKNOWLEDGEMENT_DEFAULTS.intro,
    outro: component.outro?.trim() || ACKNOWLEDGEMENT_DEFAULTS.outro,
  };
  const data: {
    acknowledgementEmail?: typeof resolved;
  } = {};
  if (
    component.subject !== resolved.subject ||
    component.intro !== resolved.intro ||
    component.outro !== resolved.outro
  )
    data.acknowledgementEmail = resolved;
  if (Object.keys(data).length === 0) return;
  await strapi.documents('api::contact.contact').update({
    documentId: entry.documentId,
    data,
  });
  await strapi.documents('api::contact.contact').publish({
    documentId: entry.documentId,
  });
}

// Existing databases predate the partner fields (or carry their old
// verbose labels): insert whichever is missing right after the telephone
// field and rename stale seed labels, keeping owner-edited fields
// (labels, order, options) otherwise untouched.
async function backfillContactPartnerFields({ strapi }: { strapi: Core.Strapi }) {
  const contact = (await strapi.documents('api::contact.contact').findFirst({
    populate: ['fields'],
  })) as unknown as { documentId: string; fields?: Record<string, unknown>[] } | null;
  if (!contact?.documentId) return;
  const current = contact.fields ?? [];
  const names = new Set(current.map((field) => field.name as string));
  const missing = PARTNER_CONTACT_FIELDS.filter((field) => !names.has(field.name));
  const hasStaleLabel = current.some(
    (field) => STALE_PARTNER_LABELS[field.name as string] === field.label,
  );
  if (missing.length === 0 && !hasStaleLabel) return;
  const clean: ContactFieldDef[] = current.map((field) => {
    const seedDef = PARTNER_CONTACT_FIELDS.find((def) => def.name === field.name);
    const label =
      seedDef && STALE_PARTNER_LABELS[seedDef.name] === field.label
        ? seedDef.label
        : (field.label as string);
    return {
      label,
      name: field.name as string,
      kind: field.kind as ContactFieldDef['kind'],
      required: Boolean(field.required),
      ...(field.placeholder ? { placeholder: field.placeholder as string } : {}),
      ...(field.options ? { options: field.options as string } : {}),
    };
  });
  // Rebuild the partner block in seed order (keeping any owner-edited defs)
  // so newly added partner fields land after the existing ones, not before.
  const partnerNames = new Set(PARTNER_CONTACT_FIELDS.map((field) => field.name));
  const existingPartner = new Map(
    clean.filter((field) => partnerNames.has(field.name)).map((field) => [field.name, field]),
  );
  const withoutPartner = clean.filter((field) => !partnerNames.has(field.name));
  const orderedPartner = PARTNER_CONTACT_FIELDS.map(
    (field) => existingPartner.get(field.name) ?? field,
  );
  const telephoneIndex = withoutPartner.findIndex((field) => field.name === 'telephone');
  withoutPartner.splice(
    telephoneIndex >= 0 ? telephoneIndex + 1 : withoutPartner.length,
    0,
    ...orderedPartner,
  );
  clean.splice(0, clean.length, ...withoutPartner);
  await strapi.documents('api::contact.contact').update({
    documentId: contact.documentId,
    data: { fields: clean },
  });
  await strapi.documents('api::contact.contact').publish({ documentId: contact.documentId });
}

async function backfillContactProjectGroups({ strapi }: { strapi: Core.Strapi }) {
  const contact = (await strapi.documents('api::contact.contact').findFirst({
    populate: ['fields'],
  })) as unknown as { documentId: string; fields?: Record<string, unknown>[] } | null;
  if (!contact?.documentId) return;
  const current = contact.fields ?? [];
  const projet = current.find((field) => field.name === 'projet');
  if (!projet || !STALE_PROJET_OPTIONS.has(projet.options as string)) return;
  const clean: ContactFieldDef[] = current.map((field) => ({
    label: field.label as string,
    name: field.name as string,
    kind: field.kind as ContactFieldDef['kind'],
    required: Boolean(field.required),
    ...(field.placeholder ? { placeholder: field.placeholder as string } : {}),
    ...(field.options ? { options: field.options as string } : {}),
  }));
  const target = clean.find((field) => field.name === 'projet');
  if (!target) return;
  target.options = PROJECT_GROUPED_OPTIONS;
  await strapi.documents('api::contact.contact').update({
    documentId: contact.documentId,
    data: { fields: clean },
  });
  await strapi.documents('api::contact.contact').publish({ documentId: contact.documentId });
}

async function backfillContactSuccessMessage({ strapi }: { strapi: Core.Strapi }) {
  const contact = (await strapi.documents('api::contact.contact').findFirst()) as unknown as {
    documentId: string;
    successMessage?: string;
  } | null;
  if (!contact?.documentId || !STALE_SUCCESS_MESSAGES.has(contact.successMessage ?? '')) return;
  await strapi.documents('api::contact.contact').update({
    documentId: contact.documentId,
    data: { successMessage: CONTACT_SUCCESS_MESSAGE },
  });
  await strapi.documents('api::contact.contact').publish({ documentId: contact.documentId });
}

// The free-text message is optional: existing databases seed it required,
// so flip just that flag (copy and order untouched) until it sticks.
async function backfillContactMessageOptional({ strapi }: { strapi: Core.Strapi }) {
  const contact = (await strapi.documents('api::contact.contact').findFirst({
    populate: ['fields'],
  })) as unknown as { documentId: string; fields?: Record<string, unknown>[] } | null;
  if (!contact?.documentId) return;
  const current = contact.fields ?? [];
  const message = current.find((field) => field.name === 'message' && field.kind === 'textarea');
  if (!message?.required) return;
  const clean: ContactFieldDef[] = current.map((field) => ({
    label: field.label as string,
    name: field.name as string,
    kind: field.kind as ContactFieldDef['kind'],
    required: Boolean(field.required),
    ...(field.placeholder ? { placeholder: field.placeholder as string } : {}),
    ...(field.options ? { options: field.options as string } : {}),
  }));
  const target = clean.find((field) => field.name === 'message');
  if (!target) return;
  target.required = false;
  await strapi.documents('api::contact.contact').update({
    documentId: contact.documentId,
    data: { fields: clean },
  });
  await strapi.documents('api::contact.contact').publish({ documentId: contact.documentId });
}

async function backfillServiceKickers({ strapi }: { strapi: Core.Strapi }) {
  const defaults: Record<string, string> = {
    toiles: 'Live painting ● commandes',
    papeterie: 'Faire-part ● sur mesure',
  };
  for (const [slug, kicker] of Object.entries(defaults)) {
    const entries = await strapi.documents('api::service.service').findMany({
      filters: { slug },
    });
    const entry = entries[0] as unknown as Record<string, unknown> | undefined;
    if (!entry) continue;
    if (!entry.kicker) {
      await strapi.documents('api::service.service').update({
        documentId: entry.documentId as string,
        data: { kicker },
      });
    }
    // Entries are published: push the backfill to the published version too.
    const published = await strapi.documents('api::service.service').findMany({
      status: 'published',
      filters: { slug },
    });
    const pubEntry = published[0] as unknown as Record<string, unknown> | undefined;
    if (pubEntry && !pubEntry.kicker) {
      await strapi.documents('api::service.service').publish({
        documentId: entry.documentId as string,
      });
    }
  }
}
// One-time migration for the practicalDetails → details split: the old
// richtext blob is dropped with the schema change, so restore its paragraphs
// as structured items (owner copy kept verbatim). Only fills entries whose
// details are still empty — never touches owner-edited items.
async function backfillServiceDetails({ strapi }: { strapi: Core.Strapi }) {
  const defaults: Record<string, { title: string; text: string }[]> = {
    toiles: [
      {
        title: 'Réservation',
        text: 'Les réservations sont confirmées une fois le devis signé et après versement d’un acompte.',
      },
      {
        title: 'Délais et livraison',
        text: 'Après le mariage, je travaille votre toile en atelier, je précise les détails et assure la cohérence de votre œuvre. J’applique un vernis et vous expédie la toile dans un délai de 6 à 8 semaines après la prestation.',
      },
      {
        title: 'Déplacement et hébergement',
        text: 'Les frais de déplacements sont à la charge du client.\n\nAu-delà de 50km autour de l’atelier (Vaucluse), un hébergement est à prévoir et sera ajouté aux frais de déplacements.',
      },
    ],
    papeterie: [
      {
        title: 'Impression',
        text: 'Les aquarelles sont imprimées chez un imprimeur provençal sur du papier de haute qualité.',
      },
      {
        title: 'Tarifs',
        text: 'Les tarifs varient en fonction du nombre d’illustrations, d’éléments de papeterie différents et de la quantité d’éléments à imprimer.\n\nTarifs exprimés en euros nets. TVA non applicable, article 293 B du CGI.',
      },
    ],
  };
  for (const [slug, details] of Object.entries(defaults)) {
    const entries = await strapi.documents('api::service.service').findMany({
      filters: { slug },
      populate: ['details'],
    });
    const entry = entries[0] as unknown as Record<string, unknown> | undefined;
    if (!entry) continue;
    const current = entry.details as unknown[] | undefined;
    if (current && current.length > 0) continue;
    await strapi.documents('api::service.service').update({
      documentId: entry.documentId as string,
      data: { details },
    });
    // Entries are published: push the backfill to the published version too.
    await strapi.documents('api::service.service').publish({
      documentId: entry.documentId as string,
    });
  }
}
// One-time migration into the Painting collection: when no painting entry
// exists yet, turn every image of the `toiles` media folder into a published
// entry (title from the media alt text or humanized file name, description
// from its caption; date left for the owner to fill). Never runs again once
// entries exist, so owner deletions/edits are never resurrected.
async function backfillToilesPaintings({ strapi }: { strapi: Core.Strapi }) {
  const existing = await strapi.documents('api::painting.painting').findMany({ limit: 1 });
  if (existing.length > 0) return;
  const folder = (await strapi.db
    .query('plugin::upload.folder')
    .findOne({ where: { name: 'toiles' } })) as unknown as { id: number } | null;
  if (!folder) return;
  const files = (await strapi.db.query('plugin::upload.file').findMany({
    where: { folder: folder.id, mime: { $startsWith: 'image/' } },
    orderBy: { createdAt: 'asc' },
  })) as unknown as Array<{
    id: number;
    name: string;
    alternativeText?: string | null;
    caption?: string | null;
  }>;
  for (const file of files) {
    const base = file.name.replace(/\.[a-z0-9]+$/i, '');
    const words = base
      .split(/[_-]+/)
      .filter(Boolean)
      .filter((part) => !/^[0-9a-f]{6,}$/i.test(part));
    const humanized = words.join(' ').trim();
    const title =
      file.alternativeText?.trim() ||
      (humanized ? humanized.charAt(0).toUpperCase() + humanized.slice(1) : undefined);
    const entry = await strapi.documents('api::painting.painting').create({
      data: {
        title,
        description: file.caption?.trim() || undefined,
        image: file.id,
      } as never,
    });
    await strapi.documents('api::painting.painting').publish({ documentId: entry.documentId });
  }
}

async function seedServices({ strapi }: { strapi: Core.Strapi }) {
  // Per-slug guards keep existing editorial content untouched while still
  // backfilling demo services missing from the database.

  const seeds = [
    {
      title: 'Toiles',
      slug: 'toiles',
      order: 1,
      excerpt: 'Une toile créée en direct, sous vos yeux et ceux de vos invités.',
      seoTitle: 'Peinture de Mariage en Direct — Toile Personnalisée',
      seoDescription:
        'Une toile peinte en direct le jour de votre mariage, sous vos yeux et ceux de vos invités : un souvenir unique créé sur mesure.',
      kicker: 'Live painting ● commandes',
      steps: [
        { title: 'Premier contact', text: 'Parlez-nous de votre projet et de vos envies.' },
        { title: 'Croquis', text: 'Nous préparons une esquisse sur mesure.' },
        { title: 'Réalisation', text: 'La toile prend vie dans notre atelier.' },
        { title: 'Livraison', text: 'Votre toile, prête à accrocher.' },
      ],
      formules: [
        {
          name: 'Live',
          description: 'Création en direct lors de votre événement.',
          price: 'Sur devis',
        },
        {
          name: 'Atelier',
          description: 'Commande sur mesure réalisée à l’atelier.',
          price: 'Sur devis',
        },
      ],
      details: [
        { title: 'Délais', text: 'Comptez quelques semaines entre la commande et la livraison.' },
        {
          title: 'Livraison',
          text: 'Remise en main propre en Provence ou envoi soigné partout ailleurs.',
        },
      ],
    },
    {
      title: 'Papeterie de mariage',
      slug: 'papeterie',
      order: 2,
      navLabel: 'Papeterie',
      excerpt: 'Faire-part et papeterie de mariage, dessinés sur mesure.',
      seoTitle: 'Papeterie de Mariage sur Mesure — Faire-part Illustré',
      seoDescription:
        'Faire-part et papeterie de mariage sur mesure, illustrés à la main pour raconter votre histoire : invitations, menus et marque-places assortis.',
      kicker: 'Faire-part ● sur mesure',
      steps: [
        { title: 'Premier contact', text: 'Parlez-nous de votre projet et de vos envies.' },
        { title: 'Maquette', text: 'Nous préparons une maquette personnalisée.' },
        { title: 'Impression', text: 'Impression soignée sur papier de qualité.' },
        { title: 'Livraison', text: 'Votre papeterie, prête à envoyer.' },
      ],
      formules: [
        {
          name: 'Essentiel',
          description: 'Faire-part seul, design sur mesure.',
          price: 'Sur devis',
        },
        {
          name: 'Faire-part + suite',
          description: 'Faire-part, menus et marque-places assortis.',
          price: 'Sur devis',
        },
        {
          name: 'Jour J complet',
          description: 'Toute la papeterie du mariage, du faire-part aux remerciements.',
          price: 'Sur devis',
        },
      ],
      details: [
        {
          title: 'Délais',
          text: 'Prévoyez deux mois avant le jour J pour la création et l’impression.',
        },
        { title: 'Tarifs', text: 'Chaque projet est sur mesure : demandez un devis détaillé.' },
      ],
    },
  ];

  let seeded = false;
  for (const data of seeds) {
    const existing = await strapi.documents('api::service.service').findMany({
      filters: { slug: data.slug },
    });
    if (existing.length > 0) {
      // Entries created before `order` existed read back null: pin the seed
      // order once; owner reorders afterwards are never touched. Same for the
      // SEO defaults: fill only while empty, never overwrite owner copy.
      const entry = existing[0] as unknown as {
        documentId: string;
        order?: number | null;
        seoTitle?: string | null;
        seoDescription?: string | null;
      };
      const patch: Record<string, string | number> = {};
      if (entry.order == null) patch.order = data.order;
      if (!entry.seoTitle?.trim()) patch.seoTitle = data.seoTitle;
      if (!entry.seoDescription?.trim()) patch.seoDescription = data.seoDescription;
      if (Object.keys(patch).length > 0) {
        await strapi.documents('api::service.service').update({
          documentId: entry.documentId,
          data: patch,
        });
        await strapi.documents('api::service.service').publish({ documentId: entry.documentId });
        seeded = true;
      }
      continue;
    }
    const entry = await strapi.documents('api::service.service').create({ data });
    await strapi.documents('api::service.service').publish({
      documentId: entry.documentId,
    });
    seeded = true;
  }
  return seeded;
}

// Single source of truth for the livre d'or: one `testimonial` collection
// read everywhere. One-time migration: copy embedded service
// testimonials (owner copy kept verbatim) when the collection is empty,
// then seed demo entries on a fresh database.
async function seedTestimonials({ strapi }: { strapi: Core.Strapi }) {
  // Guard: a missing content-type (mid-restructure) must never kill the boot.
  if (!strapi.contentTypes['api::testimonial.testimonial']) {
    strapi.log.warn('Skipping testimonial seed: api::testimonial.testimonial is not registered');
    return false;
  }
  const existing = await strapi.documents('api::testimonial.testimonial').findMany({ limit: 1 });
  if (existing.length > 0) return false;

  // Demo entries on a fresh database only — the collection is the single
  // source of truth since the embedded service component was removed
  // (its one-time migration shipped 2026-12 and is gone with it).
  const demo = [
    { quote: 'Une toile magnifique, merci !', author: 'Marie' },
    { quote: 'Un moment inoubliable pendant notre mariage.', author: 'Sophie' },
    { quote: 'Nous la regardons chaque jour avec bonheur.', author: 'Camille' },
    { quote: 'Une papeterie à notre image, merci !', author: 'Léa' },
    { quote: 'Des détails que nos invités ont adorés.', author: 'Emma' },
    { quote: 'Tout était parfait, du début à la fin.', author: 'Chloé' },
  ];

  let order = 0;
  for (const data of demo) {
    const entry = await strapi.documents('api::testimonial.testimonial').create({
      data: { ...data, order: order++ },
    });
    await strapi.documents('api::testimonial.testimonial').publish({
      documentId: entry.documentId,
    });
  }
  return true;
}

// --- English localizations -------------------------------------------------
// Every localized entry gets an English version on boot: seeded strings are
// translated via EN_TRANSLATIONS, anything the owner wrote since is copied
// verbatim as a placeholder for her to correct in the admin. Entries that
// already have an English localization are never touched again.

const EN_LOCALE_CODE = 'en';

// Exact FR -> EN copy for every seeded string (plus the current owner copy,
// so today's prod content ships translated, not placeholdered).
const EN_TRANSLATIONS: Record<string, string> = {
  // Global
  'Créations artisanales': 'Handmade creations',
  'Tous droits réservés': 'All rights reserved',
  Galerie: 'Gallery',
  'Galerie — Peintures et Papeteries de Mariage': 'Gallery — Wedding Paintings & Stationery',
  'Découvrez les peintures réalisées en direct et les papeteries de mariage sur mesure créées par Atelier Limoun.':
    'Discover the paintings created live and the bespoke wedding stationery created by Atelier Limoun.',
  'Une question ?': 'A question?',
  "J'ai hâte d'en savoir plus sur votre histoire\net de découvrir ce que nous pourrions imaginer ensemble !":
    "I'd love to hear more about your story\nand discover what we could create together!",
  'Parlons de votre projet': "Let's talk about your project",
  'En savoir +': 'Learn more',
  'En savoir plus': 'Learn more',
  "Les mots d'amour de nos mariés": 'Kind words from our couples',
  // Home
  'Créations artisanales sur mesure': 'Bespoke handmade creations',
  "<p>Bienvenue à l'Atelier Limoun. Découvrez nos créations et notre galerie.</p>":
    '<p>Welcome to Atelier Limoun. Discover our creations and our gallery.</p>',
  "<p>Des toiles réalisées en live painting ou dans mon atelier aux papeteries illustrées sur mesure, j'imagine des créations uniques, pensées pour raconter votre histoire et en conserver les plus beaux souvenirs.</p>":
    '<p>From live-painted canvases and atelier pieces to bespoke illustrated stationery, I imagine unique creations designed to tell your story and preserve its most beautiful memories.</p>',
  'Donner vie à votre plus belle histoire': 'Bringing your most beautiful story to life',
  'Donnons vie à votre plus belle histoire': 'Bringing your most beautiful story to life',
  'Basée en Provence — disponible partout': 'Based in Provence — available everywhere',
  "Basée en Provence — Disponible en France et à l'étranger":
    'Based in Provence — available across France and abroad',
  Prestations: 'Services',
  'Découvrez leurs histoires': 'Discover their stories',
  'Découvrir la galerie': 'Discover the gallery',
  Accueil: 'Home',
  'Peinture et Papeterie de Mariage sur Mesure': 'Wedding Painting & Bespoke Stationery',
  'Live Painting Mariage & Papeterie sur Mesure': 'Wedding Live Painting & Bespoke Stationery',
  'Live painting de mariage et papeterie sur mesure en Provence : des créations uniques, pensées pour raconter votre histoire.':
    'Live wedding painting and bespoke stationery in Provence: unique creations designed to tell your story.',
  'Peinture et papeterie de mariage sur mesure en Provence : des créations uniques, pensées pour raconter votre histoire.':
    'Wedding live painting and bespoke stationery in Provence: unique creations crafted to tell your story.',
  // Service settings
  Fonctionnement: 'How it works',
  Formules: 'Packages',
  'Détails pratiques': 'Practical details',
  'À partir de': 'From',
  'Comprend :': 'Includes:',
  // Contact
  'Parlez-moi de votre projet': 'Tell me about your project',
  Prénom: 'First name',
  Nom: 'Last name',
  'Numéro de téléphone': 'Phone number',
  'Numéro de tél (facultatif)': 'Phone number (optional)',
  'Date du mariage': 'Wedding date',
  'Lieu du mariage': 'Wedding location',
  'Votre projet': 'Your project',
  'Parlez-moi de vos idées et envies': 'Tell me about your ideas and wishes',
  'Peinture\nLive-painting|live-painting\nPeinture en atelier|atelier\nAutre|autre-peinture\nPapeterie\nIllustration unique|illustration\nFaire-part|faire-part\nPapeterie complète|complete\nAutre|autre-papeterie':
    'Painting\nLive painting|live-painting\nStudio painting|atelier\nOther|autre-peinture\nStationery\nUnique illustration|illustration\nInvitation|faire-part\nFull stationery suite|complete\nOther|autre-papeterie',
  Envoyer: 'Send',
  'Contact — Devis Peinture et Papeterie de Mariage':
    'Contact — Wedding Painting & Stationery Quotes',
  'Contact — Devis Live Painting & Papeterie': 'Contact — Live Painting & Stationery Quote',
  'Une question, un devis ? Écrivez à Atelier Limoun pour votre toile de mariage en live painting ou votre papeterie sur mesure.':
    'A question, a quote? Write to Atelier Limoun about your live wedding painting or your bespoke stationery.',
  "Les mots d'❤︎ de nos mariés": 'Words of love from our couples',
  'Galerie — Toiles & Papeteries de Mariage': 'Gallery — Wedding Paintings & Stationery',
  'Découvrez les toiles peintes en direct et les papeteries sur mesure créées pour les mariages par Atelier Limoun.':
    'Discover the paintings created live and the bespoke stationery made for weddings by Atelier Limoun.',
  'Une question, un devis ? Écrivez à Atelier Limoun pour votre toile de mariage peinte en direct ou votre papeterie de mariage sur mesure.':
    'A question or a quote request? Write to Atelier Limoun about your live wedding painting or bespoke stationery.',
  'Merci de votre confiance ! Je reviens vers vous sous 2–3 jours ouvrés.':
    "Thank you for your trust! I'll get back to you within 2–3 business days.",
  "Vous pouvez également répondre directement à cet email pour ajouter des précisions.\n\nÀ très vite,\nChloé de l'Atelier Limoun":
    'You can also reply directly to this email to add any details.\n\nSee you soon,\nChloé from Atelier Limoun',
  'Merci de votre confiance ! Votre demande a bien été confirmée et je reviens vers vous rapidement.':
    'Thank you for your trust! Your request has been confirmed and I will get back to you shortly.',
  'Atelier Limoun — Demande': 'Atelier Limoun — Enquiry',
  'Merci pour votre message ! Je l’ai bien reçu — je reviens vers vous sous 2–3 jours ouvrés.':
    'Thank you for your message! I have received it, I will get back to you within 2–3 business days.',
  'Vous pouvez répondre directement à cet email pour ajouter des précisions.\n\nÀ très vite,\nAtelier Limoun':
    'You can reply directly to this email to add any details.\n\nSee you soon,\nAtelier Limoun',
  // Pages (demo + owner titles)
  'À propos': 'About',
  'Mentions légales': 'Legal notice',
  "<p>Page de démonstration. Éditez-la depuis l'admin du CMS.</p>":
    '<p>Demo page. Edit it from the CMS admin.</p>',
  '<p>Page de démonstration. Éditez-la depuis l’admin du CMS.</p>':
    '<p>Demo page. Edit it from the CMS admin.</p>',
  'Faisons connaissance': 'Getting to know each other',
  // Services — shared copy
  'Premier contact': 'First contact',
  'Parlez-nous de votre projet et de vos envies.': 'Tell us about your project and your wishes.',
  Croquis: 'Sketch',
  'Nous préparons une esquisse sur mesure.': 'We prepare a bespoke sketch.',
  Réalisation: 'Creation',
  'La toile prend vie dans notre atelier.': 'The canvas comes to life in our studio.',
  Livraison: 'Delivery',
  'Votre toile, prête à accrocher.': 'Your canvas, ready to hang.',
  'Sur devis': 'On quotation',
  Atelier: 'Studio',
  'Création en direct lors de votre événement.': 'Created live during your event.',
  'Commande sur mesure réalisée à l’atelier.': 'Bespoke commission made in the studio.',
  Délais: 'Timelines',
  'Comptez quelques semaines entre la commande et la livraison.':
    'Allow a few weeks between ordering and delivery.',
  'Remise en main propre en Provence ou envoi soigné partout ailleurs.':
    'Hand-delivered in Provence, or carefully shipped anywhere else.',
  Maquette: 'Mock-up',
  'Nous préparons une maquette personnalisée.': 'We prepare a personalised mock-up.',
  Impression: 'Printing',
  'Impression soignée sur papier de qualité.': 'Careful printing on quality paper.',
  'Votre papeterie, prête à envoyer.': 'Your stationery, ready to send.',
  Essentiel: 'Essential',
  'Faire-part seul, design sur mesure.': 'Invitation only, bespoke design.',
  'Faire-part + suite': 'Invitation + suite',
  'Faire-part, menus et marque-places assortis.': 'Matching invitations, menus and place cards.',
  'Jour J complet': 'Complete wedding-day suite',
  'Toute la papeterie du mariage, du faire-part aux remerciements.':
    'All your wedding stationery, from the invitation to the thank-you cards.',
  'Prévoyez deux mois avant le jour J pour la création et l’impression.':
    'Allow two months before the big day for creation and printing.',
  Tarifs: 'Prices',
  'Chaque projet est sur mesure : demandez un devis détaillé.':
    'Every project is bespoke: request a detailed quote.',
  Réservation: 'Booking',
  'Les réservations sont confirmées une fois le devis signé et après versement d’un acompte.':
    'Bookings are confirmed once the quote is signed and a deposit paid.',
  'Délais et livraison': 'Timelines and delivery',
  'Après le mariage, je travaille votre toile en atelier, je précise les détails et assure la cohérence de votre œuvre. J’applique un vernis et vous expédie la toile dans un délai de 6 à 8 semaines après la prestation.':
    'After the wedding, I work on your canvas in the studio, refining the details and ensuring the coherence of the piece. I apply a varnish and ship your canvas within 6 to 8 weeks after the event.',
  'Déplacement et hébergement': 'Travel and accommodation',
  'Les frais de déplacements sont à la charge du client.\n\nAu-delà de 50km autour de l’atelier (Vaucluse), un hébergement est à prévoir et sera ajouté aux frais de déplacements.':
    'Travel costs are the client’s responsibility.\n\nBeyond 50km from the studio (Vaucluse), accommodation must be provided and will be added to the travel costs.',
  'Les aquarelles sont imprimées chez un imprimeur provençal sur du papier de haute qualité.':
    'The watercolours are printed by a Provençal printer on high-quality paper.',
  'Les tarifs varient en fonction du nombre d’illustrations, d’éléments de papeterie différents et de la quantité d’éléments à imprimer.\n\nTarifs exprimés en euros nets. TVA non applicable, article 293 B du CGI.':
    'Prices vary according to the number of illustrations, different stationery items and quantities to print.\n\nPrices in euros net. VAT not applicable, article 293 B of the French tax code.',
  // Services — toiles
  Toiles: 'Paintings',
  'Une toile créée en direct, sous vos yeux et ceux de vos invités.':
    'A canvas created live, before your eyes and those of your guests.',
  'Peinture de Mariage en Direct — Toile Personnalisée': 'Live Wedding Painting — Bespoke Canvas',
  'Une toile peinte en direct le jour de votre mariage, sous vos yeux et ceux de vos invités : un souvenir unique créé sur mesure.':
    'A canvas painted live on your wedding day, before your eyes and those of your guests: a unique, bespoke keepsake.',
  'Live painting — commandes': 'Live painting — commissions',
  'Live painting mariage & Toile personnalisée pour Mariage':
    'Wedding Live Painting — Personalised Canvas',
  'Une toile peinte en direct le jour de votre mariage, sous vos yeux et ceux de vos invités : un souvenir unique créé sur mesure en Provence.':
    'A canvas painted live on your wedding day, before your eyes and those of your guests: a unique, bespoke keepsake created in Provence.',
  "Conservez l'émotion d'un instant unique.": 'Keep the emotion of a unique moment.',
  'Regardez votre souvenir prendre vie sous vos yeux et ceux de vos invités.\nVotre toile peut aussi être réalisée dans l’intimité de mon atelier.':
    'Watch your memory come to life before your eyes and those of your guests.\nYour canvas can also be created in the privacy of my studio.',
  // Services — toiles (owner copy)
  "Le jour de votre mariage est une succession de moments fugaces : une lumière particulière, un regard, un lieu qui vous est cher, l'énergie de vos proches réunis. Grâce à la peinture acrylique, je transforme cette émotion en une œuvre unique, en live painting pendant votre mariage ou a posteriori dans mon atelier.":
    'Your wedding day is a succession of fleeting moments: a particular light, a glance, a place dear to you, the energy of those closest to you gathered together. Through acrylic painting, I transform that emotion into a unique work, live painting during your wedding or afterwards in my studio.',
  'Live Painting Mariage — Toile Personnalisée': 'Wedding Live Painting — Personalised Canvas',
  "Via l'onglet contact, parlez-moi de vous et de vos envies pour cette toile. Qu’il s’agisse d’un live painting ou d’une création en atelier, chaque projet commence par un échange pour comprendre votre histoire, votre univers et ce que vous aimeriez voir représenté sur votre tableau.":
    "Via the contact tab, tell me about yourselves and what you imagine for this canvas. Whether it's live painting or a studio creation, every project begins with a conversation to understand your story, your world, and what you would love to see represented in your painting.",
  'Préparation du projet': 'Preparing the project',
  "Ensemble, nous définissons les éléments qui donneront vie à votre toile : lieu, ambiance, composition, couleurs et format.\nPour le live painting, cette étape permet également d'organiser mon intervention pendant votre célébration.":
    'Together, we define the elements that will bring your canvas to life: the venue, the atmosphere, the composition, the colours and the format.\nFor live painting, this step also lets us plan my work during your celebration.',
  'Si vous choisissez le live painting, la toile prend forme au fil de la journée de votre mariage, sous vos yeux et ceux de vos invités. À la fin de votre célébration, j’emporterai la toile avec moi pour poursuivre sa réalisation dans mon atelier.\n\nDans le cas de la création en atelier, la peinture est réalisée à partir de vos inspirations, de vos photographies et de nos échanges.':
    'If you choose live painting, the canvas takes shape over the course of your wedding day, before your eyes and those of your guests. At the end of your celebration, I will take the canvas with me to complete it in my studio.\n\nFor a studio creation, the painting is made from your inspirations, your photographs and our conversations.',
  'Finitions et expédition': 'Finishing touches & shipping',
  'Une fois la toile réalisée, je la vernis et je l’emballe soigneusement avant de vous l’envoyer.\nChaque toile s’accompagne d’un certificat d’authenticité.':
    'Once the canvas is complete, I varnish it and pack it carefully before sending it to you.\nEach canvas comes with a certificate of authenticity.',
  'Peinture en atelier': 'Painting in the studio',
  '- Un échange préparatoire avant le mariage.\n- La recherche de composition artistique\n- La création en direct pendant votre cérémonie, parfaite animation pour vos invités.\n- Finalisation complète en atelier.\n- Vernissage et expédition de votre toile.\n\nFormats disponibles :\n- 60 × 50 cm\n- 70 × 60 cm':
    '- A preparation call before the wedding.\n- Artistic composition research\n- Live creation during your ceremony, wonderful entertainment for your guests.\n- Full completion in the studio.\n- Varnishing and shipping of your canvas.\n\nAvailable sizes:\n- 60 × 50 cm\n- 70 × 60 cm',
  '- Un échange préparatoire autour de votre histoire\n- La recherche de composition artistique\n- La création de votre toile dans mon atelier\n- Vernissage et expédition de votre toile.\n\nFormats disponibles :\n- 60 × 50 cm\n- 70 × 60 cm':
    '- A preparation call about your story\n- Artistic composition research\n- Creation of your canvas in my studio\n- Varnishing and shipping of your canvas.\n\nAvailable sizes:\n- 60 × 50 cm\n- 70 × 60 cm',
  'Une œuvre qui naît sous les yeux de vos invités': "A work born before your guests' eyes",
  'Une œuvre réalisée dans l’intimité de mon atelier':
    'A work created in the intimacy of my studio',
  'Les frais de déplacements sont à la charge du client.\n\nAu-delà de 50 km autour de l’atelier (Vaucluse), un hébergement est à prévoir et sera ajouté aux frais de déplacements.':
    "Travel costs are the client's responsibility.\n\nBeyond 50 km from the studio (Vaucluse), accommodation must be planned and will be added to the travel costs.",
  // Services — papeterie
  'Papeterie de mariage': 'Wedding stationery',
  Papeterie: 'Stationery',
  'Faire-part et papeterie de mariage, dessinés sur mesure.':
    'Wedding invitations and stationery, designed bespoke.',
  'Papeterie de Mariage sur Mesure — Faire-part Illustré':
    'Bespoke Wedding Stationery — Illustrated Invitation',
  'Faire-part et papeterie de mariage sur mesure, illustrés à la main pour raconter votre histoire : invitations, menus et marque-places assortis.':
    'Bespoke wedding invitations and stationery, hand-illustrated to tell your story: invitations, menus and matching place cards.',
  'Faire-part — sur mesure': 'Invitation — bespoke',
  'Créez une papeterie à votre image': 'Create stationery that looks like you',
  'De l’illustration unique à la papeterie complète, chaque création est pensée sur mesure autour de votre univers.':
    'From a single illustration to a complete stationery suite, every creation is thoughtfully designed around your world.',
  'Papeterie sur mesure pour Mariage': 'Bespoke Wedding Stationery — Illustrated Invitation',
  // Services — papeterie (owner copy)
  "Chaque mariage découle d’une histoire unique, la vôtre. À travers l'aquarelle, je réalise une papeterie qui vous ressemble, où chaque illustration représente une partie de votre univers.\n\nDu faire-part au carton de remerciement, ces créations accompagneront vos invités pendant votre mariage et en prolongeront le souvenir.":
    'Every wedding grows out of a unique story, yours. Through watercolour, I create stationery that reflects who you are, where every illustration represents part of your world.\n\nFrom the invitation to the thank-you card, these creations will accompany your guests throughout your wedding and prolong its memory.',
  'Papeterie de Mariage sur Mesure — Faire-part illustré':
    'Bespoke Wedding Stationery — Illustrated Invitation',
  "Via l'onglet contact, racontez-moi votre projet. Parlez-moi de vous, de votre rencontre et de vos envies pour la papeterie de votre mariage, tous ces éléments me permettront de traduire au mieux votre histoire sur le papier.":
    'Via the contact tab, tell me about your project. Tell me about yourselves, how you met and what you imagine for your wedding stationery, all of these elements will help me translate your story onto paper as faithfully as possible.',
  Projet: 'Project',
  "Ensemble, nous choisissons la formule et le thème qui vous convient le mieux et qui s'intègrera parfaitement à la DA de votre mariage.\nAprès quelques échanges, vous choisissez la version idéale et je m'attèle à la réalisation.":
    "Together, we choose the package and theme that suit you best and will blend perfectly with your wedding's visual identity.\nAfter a few exchanges, you choose the ideal version and I set to work creating it.",
  'Chez Atelier Limoun, tout est réalisé sans IA.\nJe réalise les aquarelles sur papier et les numérise pour ensuite les mettre en page selon vos goûts.':
    'At Atelier Limoun, everything is made without AI.\nI paint the watercolours on paper and digitise them, then lay them out according to your taste.',
  'Impression et expédition': 'Printing & shipping',
  'Une fois que les fichiers sont prêts et que vous les avez validés, je fais appel à mon imprimeur pour assurer la meilleure qualité pour ce jour si important pour vous, et vous expédie toute la papeterie de votre mariage.':
    'Once the files are ready and you have approved them, I call on my printer to ensure the finest quality for this day that matters so much to you, and ship your complete wedding stationery.',
  "L'illustration": 'The illustration',
  'Le faire-part': 'The invitation',
  'La papeterie complète': 'The complete stationery suite',
  '- Une aquarelle personnalisée (votre lieu, votre couple ou un élément symbolique).\n- Fichier numérique HD.\n- 2 séries de modifications incluses.':
    '- A personalised watercolour (your venue, your couple portrait or a symbolic element).\n- HD digital file.\n- 2 rounds of revisions included.',
  '- Une aquarelle personnalisée (votre lieu, votre couple ou un élément symbolique).\n- Création graphique du faire-part.\n- Impression sur papier de qualité et expédition.':
    '- A personalised watercolour (your venue, your couple portrait or a symbolic element).\n- Graphic design of the invitation.\n- Printing on quality paper and shipping.',
  '- Illustration du lieu à l’aquarelle.\n- Illustrations secondaires à l’aquarelle (fleurs, animaux, paysages…).\n- Choix et réalisation des éléments de papeterie (ex : faire-part, menu, plan de table, numéros de table, panneau de bienvenue, cartes de remerciement...)\n- Impression sur papier de qualité et expédition.':
    '- Watercolour illustration of your venue.\n- Secondary watercolour illustrations (flowers, animals, landscapes…).\n- Choice and creation of the stationery pieces (e.g. invitation, menu, seating plan, table numbers, welcome sign, thank-you cards...)\n- Printing on quality paper and shipping.',
  'Une illustration unique pour votre papeterie': 'A unique illustration for your stationery',
  'Un faire-part élégant sur mesure': 'An elegant bespoke invitation',
  'Une collection pour l’ensemble de votre mariage': 'A collection for your whole wedding',
  // Testimonials (demo)
  'Une toile magnifique, merci !': 'A magnificent canvas, thank you!',
  'Un moment inoubliable pendant notre mariage.': 'An unforgettable moment during our wedding.',
  'Nous la regardons chaque jour avec bonheur.': 'We look at it every day with joy.',
  'Une papeterie à notre image, merci !': 'Stationery that looks like us, thank you!',
  'Des détails que nos invités ont adorés.': 'Details our guests loved.',
  'Tout était parfait, du début à la fin.': 'Everything was perfect, from start to finish.',
  // Testimonials (owner)
  'Merci beaucoup Chloé pour cette magnifique toile. Un souvenir unique, qui nous fait sourire tous les jours.':
    'Thank you so much Chloé for this magnificent canvas. A unique keepsake that makes us smile every day.',
  "Un grand merci à Chloé qui, grâce à son talent, a retranscrit l'émotion de ce moment très précieux pour nous.":
    'A big thank you to Chloé who, thanks to her talent, captured the emotion of this very precious moment for us.',
  'Grâce à sa large palette de compétences, Chloé a sublimé nos faire-part et réalisé de magnifiques aquarelles mettant en image avec justesse les émotions du jour J.':
    'Thanks to her wide range of skills, Chloé elevated our invitations and created magnificent watercolours that aptly captured the emotions of the big day.',
  'Sakina et Nicolas - mai 2026': 'Sakina and Nicolas — May 2026',
  'Julie et Thomas - décembre 2026': 'Julie and Thomas — December 2026',
  // Gallery demo + owner paintings
  'Exemple de galerie': 'Sample gallery',
  'Un exemple de démonstration — remplacez-le depuis le CMS.':
    'A demo example, replace it from the CMS.',
  'Acrylique sur toile, 60 × 50 cm, réalisée en direct pendant la cérémonie':
    'Acrylic on canvas, 60 × 50 cm, painted live during the ceremony',
  'Huile sur toile, Lisbonne au coucher du soleil': 'Oil on canvas, Lisbon at sunset',
  'Aquarelle et encre, balade au Japon': 'Watercolour and ink, a stroll in Japan',
  'Toile de mariage réalisée en direct': 'Wedding canvas painted live',
};

// Localized slugs get natural English URLs; everything else keeps its slug.
const EN_SLUG_OVERRIDES: Record<string, string> = {
  toiles: 'paintings',
  papeterie: 'stationery',
  'a-propos': 'about',
  'mentions-legales': 'legal-notice',
  'exemple-de-galerie': 'sample-gallery',
  galerie: 'gallery',
};

// Owner long-form pages: full translations keyed by French slug (the string
// map above cannot hold these without brittleness). Owner corrects in admin.
const EN_PAGE_OVERRIDES: Record<string, { title: string; content: string }> = {
  'a-propos': {
    title: 'Getting to know each other',
    content:
      "My journey has always been guided by curiosity and the desire to explore. Trained as an engineer, I evolved in varied worlds, from furniture design to robotic programming, via lighting creation. This multidisciplinary path taught me to imagine, experiment and bring ideas to life. But it is in artistic creation, through painting and drawing, that I now find the most meaning and fulfilment.\n\nIt was while helping organise a friend's wedding that I discovered a world that immediately touched me. By creating his invitations and watercolour illustrations, I became aware of the place creation can take in such special moments. Little by little, the desire to make it my profession imposed itself, until Atelier Limoun was born. Located in Provence, this atelier bears a Provençal name, where « limoun » means lemon, a nod to my roots and to the gentleness of this region. Behind each creation there is a single person, a sensitivity, and the desire to put my artistic eye at the service of your stories.\n\nToday, I create unique wedding memories, striving to faithfully capture the atmosphere of each union. I love taking the time to observe, understand and translate these emotions, with particular attention to realism and finesse of detail. From the versatility of acrylic to the delicacy of watercolour, each technique offers me a singular way to tell your story.",
  },
  'mentions-legales': {
    title: 'Legal notice',
    content:
      '1. Site publisher\n\nThis site is published by:\n\nChloé GRIPPI, sole trader (EI), trading as Atelier Limoun.\n\nBusiness address:\n1083 route de Robion\n84300 CAVAILLON\n\nSIREN: 133760587\n\nSIRET: 13376058700013\n\nEmail: contact@atelierlimoun.fr\n\nActivity: artistic services and bespoke creations in the wedding industry, notably live painting, studio painting, illustration and graphic creation.\n\n2. VAT\n\nVAT not applicable, article L. 223-3 of the French General Tax Code on taxes on goods and services (CIBS).\n\n3. Professional insurance\n\n[Insurer name]\n\nPolicy no.: [XXXXXXXX]\n\nGeographical area covered: [XXXXXXXX]\n\n4. Host\n\nThis site is hosted by:\nOVH SAS\n2 rue Kellermann\n59100 Roubaix\nFrance\n\nRCS Lille Métropole 424 761 419 00045\nhttps://www.ovhcloud.com/fr/\n\n5. Intellectual property\n\nAll elements on this site, in particular texts, photographs, illustrations, graphic creations, logos, images and visual elements, are protected by intellectual property law.\n\nUnless otherwise stated, the texts, illustrations, graphic creations and works presented on this site are protected by intellectual property rights and belong to Chloé GRIPPI or are used with the authorisation of their rights holders.\n\nPhotographs and other content belonging to third parties remain the property of their authors or rights holders. Their reproduction or reuse without authorisation is prohibited.\n\n6. Cookies\n\nThis site uses a language-preference cookie (`atelier-lang`) which remembers your chosen or detected language (French or English) so the site is shown in that language on future visits. Retention: 1 year. This cookie is not used for analytics or advertising tracking.\n\nThe display theme (light/dark) is stored only in your browser (local storage) and is never sent to the site.',
  },
};

// Mirror of the schemas' localized attributes (keep in sync with
// pluginOptions.i18n.localized in cms/src/api/*/schema.json).
const LOCALIZED_FIELDS: Record<string, string[]> = {
  'api::contact.contact': [
    'title',
    'submitLabel',
    'successMessage',
    'seoTitle',
    'seoDescription',
    'seoNoIndex',
  ],
  'api::gallery.gallery': ['title', 'slug', 'description'],
  'api::global.global': [
    'tagline',
    'address',
    'footerText',
    'galleryTitle',
    'gallerySeoTitle',
    'gallerySeoDescription',
    'ctaTitle',
    'ctaButtonLabel',
    'ctaSubtitle',
    'moreLabel',
    'testimonialsTitle',
  ],
  'api::home.home': [
    'title',
    'subtitle',
    'intro',
    'heroBaseline',
    'heroTitle',
    'servicesTitle',
    'storiesTitle',
    'storiesLinkLabel',
    'seoTitle',
    'seoDescription',
    'seoNoIndex',
  ],
  'api::page.page': [
    'title',
    'navLabel',
    'slug',
    'content',
    'seoTitle',
    'seoDescription',
    'seoNoIndex',
  ],
  'api::painting.painting': ['title', 'description'],
  'api::service-setting.service-setting': [
    'stepsTitle',
    'formulesTitle',
    'detailsTitle',
    'pricePrefix',
    'includesLabel',
  ],
  'api::service.service': [
    'title',
    'navLabel',
    'cardTitle',
    'slug',
    'intro',
    'excerpt',
    'kicker',
    'seoTitle',
    'seoDescription',
    'seoNoIndex',
  ],
  'api::stationery.stationery': ['title'],
  'api::testimonial.testimonial': ['quote', 'author'],
  'api::wedding.wedding': ['title', 'place'],
};

// Component attributes copied (and string-translated) into the English
// entry; populated components carry no __component marker outside dynamic
// zones, so they are listed explicitly per type.
const COMPONENT_FIELDS: Record<string, string[]> = {
  'api::contact.contact': ['fields', 'acknowledgementEmail'],
  'api::global.global': ['socialLinks'],
  'api::service.service': ['steps', 'formules', 'details'],
};

type DocRecord = Record<string, unknown>;

interface DocumentsService {
  findMany(params: DocRecord): Promise<DocRecord[]>;
  findOne(params: DocRecord): Promise<DocRecord | null>;
  findFirst(params: DocRecord): Promise<DocRecord | null>;
  create(params: DocRecord): Promise<DocRecord>;
  update(params: DocRecord): Promise<unknown>;
  publish(params: DocRecord): Promise<unknown>;
}

function docsOf(strapi: Core.Strapi, uid: string): DocumentsService {
  return strapi.documents(uid as never) as unknown as DocumentsService;
}

function isMediaFile(value: unknown): value is DocRecord {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as DocRecord).url === 'string' &&
    typeof (value as DocRecord).mime === 'string'
  );
}

function mediaRef(file: DocRecord): string | number | undefined {
  return (file.id as string | number | undefined) ?? (file.documentId as string | undefined);
}

// Deep-copy a populated value for the English entry: strings go through the
// translation map, media files become bare references, ids/timestamps drop.
function localizeValue(value: unknown): unknown {
  if (typeof value === 'string') return EN_TRANSLATIONS[value] ?? value;
  if (Array.isArray(value)) return value.map(localizeValue);
  if (isMediaFile(value)) return mediaRef(value);
  if (typeof value === 'object' && value !== null) {
    const out: DocRecord = {};
    for (const [key, entry] of Object.entries(value as DocRecord)) {
      if (
        key === 'id' ||
        key === 'documentId' ||
        key === 'createdAt' ||
        key === 'updatedAt' ||
        key === 'publishedAt' ||
        key === 'locale' ||
        key === 'localizations'
      ) {
        continue;
      }
      out[key] = localizeValue(entry);
    }
    return out;
  }
  return value;
}

interface LocalesService {
  find(): Promise<Array<{ code: string }>>;
  create(data: { code: string; name: string }): Promise<unknown>;
  getDefaultLocale(): Promise<string | null>;
  setDefaultLocale(data: { code: string }): Promise<unknown>;
}

// Runs before any seeding: on a fresh database Strapi auto-creates an 'en'
// default locale, which would label the French demo seed as English. Pin
// fr-FR as default (no-op where it already is, e.g. production), then make
// sure the English locale exists for seedLocalizations.
async function ensureLocales({ strapi }: { strapi: Core.Strapi }) {
  const locales = strapi.service('plugin::i18n.locales') as unknown as LocalesService;
  const existing = await locales.find();
  if (!existing.some((locale) => locale.code === 'fr-FR')) {
    await locales.create({ code: 'fr-FR', name: 'French (France)' });
  }
  if ((await locales.getDefaultLocale()) !== 'fr-FR') {
    await locales.setDefaultLocale({ code: 'fr-FR' });
    strapi.log.info('French locale set as default');
  }
  if (!existing.some((locale) => locale.code === EN_LOCALE_CODE)) {
    await locales.create({ code: EN_LOCALE_CODE, name: 'English (English)' });
    strapi.log.info('English locale created');
  }
}

async function createEnglishVersion(strapi: Core.Strapi, uid: string, source: DocRecord) {
  const data: DocRecord = {};
  const fields = [...(LOCALIZED_FIELDS[uid] ?? []), ...(COMPONENT_FIELDS[uid] ?? [])];
  for (const key of fields) {
    if (key in source) data[key] = localizeValue(source[key]);
  }
  if (typeof data.slug === 'string' && EN_SLUG_OVERRIDES[data.slug]) {
    data.slug = EN_SLUG_OVERRIDES[data.slug];
  }
  if (uid === 'api::page.page' && typeof source.slug === 'string') {
    const override = EN_PAGE_OVERRIDES[source.slug];
    if (override) {
      data.title = override.title;
      data.content = override.content;
    }
  }

  // Locale versions share the source documentId: create under it with
  // locale 'en' (bare creates make orphan documents instead). Only
  // localized fields are sent — publishing copies every shared field
  // (media, relations, order…) from the French sibling, same documentId.
  data.documentId = source.documentId;
  const docs = docsOf(strapi, uid);
  await docs.create({ data, locale: EN_LOCALE_CODE });
  if (source.publishedAt) {
    await docs.publish({ documentId: source.documentId, locale: EN_LOCALE_CODE });
  }
}

async function hasEnglishVersion(
  strapi: Core.Strapi,
  uid: string,
  documentId: string,
): Promise<boolean> {
  const docs = docsOf(strapi, uid);
  const published = await docs.findOne({ documentId, locale: EN_LOCALE_CODE, status: 'published' });
  if (published) return true;
  const draft = await docs.findOne({ documentId, locale: EN_LOCALE_CODE, status: 'draft' });
  return Boolean(draft);
}

async function ensureTypeLocalizations(
  strapi: Core.Strapi,
  uid: string,
  populate: DocRecord,
  single = false,
) {
  const docs = docsOf(strapi, uid);
  const sources = single
    ? [await docs.findFirst({ status: 'published', populate })].filter(Boolean)
    : await docs.findMany({ status: 'published', populate, limit: 500 });
  for (const source of sources as DocRecord[]) {
    if (!source.documentId) continue;
    try {
      if (await hasEnglishVersion(strapi, uid, source.documentId as string)) continue;
      await createEnglishVersion(strapi, uid, source);
    } catch (err) {
      strapi.log.warn(
        `Skipping English localization for ${uid} ${String(source.documentId)}: ${(err as Error).message}`,
      );
    }
  }
}

// English versions created before the formules populate fix have no
// formule images (the source fetch did not populate nested media, so
// the refs never reached the create payload). Copy them over from the
// French sibling by index whenever missing; idempotent.
async function backfillFormuleImages(strapi: Core.Strapi) {
  const docs = docsOf(strapi, 'api::service.service');
  const populate = { formules: { populate: ['image'] } };
  const services = (await docs.findMany({
    status: 'published',
    populate,
    limit: 500,
  })) as unknown as DocRecord[];
  for (const fr of services) {
    try {
      const frFormules = (fr.formules ?? []) as DocRecord[];
      if (!frFormules.some((f) => f.image)) continue;
      const en = (await docs.findOne({
        documentId: fr.documentId as string,
        locale: EN_LOCALE_CODE,
        status: 'published',
        populate,
      })) as DocRecord | null;
      if (!en) continue;
      const enFormules = (en.formules ?? []) as DocRecord[];
      const needsFix = enFormules.some(
        (f, i) => frFormules[i]?.image && !(f.image as DocRecord | null),
      );
      if (!needsFix) continue;
      const formules = enFormules.map((f, i) => ({
        name: f.name,
        description: f.description,
        price: f.price,
        kicker: f.kicker,
        image:
          ((f.image as DocRecord | null)?.documentId as string | undefined) ??
          ((frFormules[i].image as DocRecord).documentId as string),
      }));
      await docs.update({
        documentId: fr.documentId as string,
        locale: EN_LOCALE_CODE,
        data: { formules },
      });
      await docs.publish({ documentId: fr.documentId as string, locale: EN_LOCALE_CODE });
      strapi.log.info(`Formule images copied to the English service ${String(fr.documentId)}`);
    } catch (err) {
      strapi.log.warn(
        `Formule image backfill skipped for ${String(fr.documentId)}: ${(err as Error).message}`,
      );
    }
  }
}

// English acknowledgement emails created before the owner strings were
// added to EN_TRANSLATIONS still carry French intro/outro (the subject
// matched an older dict entry, so it translated). Rewrite any field
// whose current value is an exact dict key; idempotent.
async function backfillAckEmail(strapi: Core.Strapi) {
  const docs = docsOf(strapi, 'api::contact.contact');
  const fr = (await docs.findFirst({
    status: 'published',
    populate: ['acknowledgementEmail'],
  })) as unknown as DocRecord | null;
  if (!fr?.documentId) return;
  const en = (await docs.findOne({
    documentId: fr.documentId as string,
    locale: EN_LOCALE_CODE,
    status: 'published',
    populate: ['acknowledgementEmail'],
  })) as unknown as DocRecord | null;
  if (!en) return;
  const ack = (en.acknowledgementEmail ?? {}) as DocRecord;
  const translate = (value: unknown) =>
    typeof value === 'string' ? (EN_TRANSLATIONS[value] ?? value) : value;
  const acknowledgementEmail = {
    subject: translate(ack.subject),
    intro: translate(ack.intro),
    outro: translate(ack.outro),
  };
  if (
    acknowledgementEmail.subject === ack.subject &&
    acknowledgementEmail.intro === ack.intro &&
    acknowledgementEmail.outro === ack.outro
  ) {
    return;
  }
  await docs.update({
    documentId: fr.documentId as string,
    locale: EN_LOCALE_CODE,
    data: { acknowledgementEmail },
  });
  await docs.publish({ documentId: fr.documentId as string, locale: EN_LOCALE_CODE });
  strapi.log.info('English acknowledgement email updated from the translation dictionary');
}

async function seedLocalizations({ strapi }: { strapi: Core.Strapi }) {
  try {
    // Relations (painting -> wedding etc.) resolve per-locale by shared
    // documentId at publish time, so no manual wiring is needed.
    await ensureTypeLocalizations(strapi, 'api::wedding.wedding', {
      localizations: true,
      paintings: true,
      stationeries: true,
    });
    await ensureTypeLocalizations(strapi, 'api::painting.painting', {
      image: true,
      wedding: true,
      localizations: true,
    });
    await ensureTypeLocalizations(strapi, 'api::stationery.stationery', {
      image: true,
      wedding: true,
      localizations: true,
    });

    await ensureTypeLocalizations(strapi, 'api::gallery.gallery', {
      coverImage: true,
      gallery: true,
      localizations: true,
    });
    await ensureTypeLocalizations(
      strapi,
      'api::home.home',
      {
        heroImage: true,
        seoImage: true,
        localizations: true,
      },
      true,
    );
    await ensureTypeLocalizations(
      strapi,
      'api::global.global',
      {
        socialLinks: true,
        logo: true,
        defaultSeoImage: true,
        localizations: true,
      },
      true,
    );
    await ensureTypeLocalizations(
      strapi,
      'api::contact.contact',
      {
        fields: true,
        acknowledgementEmail: true,
        seoImage: true,
        localizations: true,
      },
      true,
    );
    await ensureTypeLocalizations(
      strapi,
      'api::service-setting.service-setting',
      {
        localizations: true,
      },
      true,
    );
    await ensureTypeLocalizations(strapi, 'api::page.page', {
      heroImage: true,
      seoImage: true,
      localizations: true,
    });
    await ensureTypeLocalizations(strapi, 'api::service.service', {
      heroImage: true,
      seoImage: true,
      steps: true,
      formules: { populate: ['image'] },
      details: { populate: ['image'] },
      localizations: true,
    });
    await backfillFormuleImages(strapi);
    await backfillAckEmail(strapi);
    await ensureTypeLocalizations(strapi, 'api::testimonial.testimonial', {
      image: true,
      localizations: true,
    });
  } catch (err) {
    // Localization must never kill the boot (same guard as the demo seed).
    strapi.log.warn(`English localizations skipped: ${(err as Error).message}`);
  }
}

const DEV_MCP_TOKEN_NAME = 'local-mcp';
const DEV_MCP_TOKEN_VALUE = 'atelier-limoun-dev-mcp-token';

// Dev-only token value is public by design; never created in production.
async function seedDevMcpToken({ strapi }: { strapi: Core.Strapi }) {
  const existing = await strapi.db
    .query('admin::api-token')
    .findOne({ where: { name: DEV_MCP_TOKEN_NAME } });
  if (existing) return;

  if (process.env.NODE_ENV === 'production') {
    strapi.log.info('No local-mcp token: create an admin token in /admin for MCP access');
    return;
  }

  const owner = await strapi.db.query('admin::user').findOne({ where: {}, orderBy: { id: 'asc' } });
  if (!owner) return;

  const rawToken = process.env.SEED_MCP_TOKEN ?? DEV_MCP_TOKEN_VALUE;
  const salt = strapi.config.get('admin.apiToken.salt', '') as string;
  const accessKey = crypto.createHmac('sha512', salt).update(rawToken).digest('hex');
  let token: { id: number };
  try {
    token = await strapi.db.query('admin::api-token').create({
      data: {
        name: DEV_MCP_TOKEN_NAME,
        description: 'Dev-only token for local MCP access',
        kind: 'admin',
        accessKey,
        lifespan: null,
        expiresAt: null,
        adminUserOwner: owner.id,
      },
    });
  } catch (err) {
    if (isUniqueViolation(err)) {
      strapi.log.warn('Dev MCP token collided with a concurrent boot; keeping the existing one.');
      return;
    }
    throw err;
  }

  const superAdminRole = await strapi.db
    .query('admin::role')
    .findOne({ where: { code: 'strapi-super-admin' } });
  if (superAdminRole) {
    const rolePerms = await strapi.db
      .query('admin::permission')
      .findMany({ where: { role: superAdminRole.id } });
    for (const perm of rolePerms) {
      await strapi.db.query('admin::permission').create({
        data: {
          action: perm.action,
          subject: perm.subject,
          properties: perm.properties,
          conditions: perm.conditions,
          role: null,
          apiToken: token.id,
        },
      });
    }
  }

  strapi.log.warn('Created dev MCP token "local-mcp" — development only, never use in production');
}

import { triggerIndexNow } from './api/shared/indexnow';
import { triggerSiteRebuild } from './api/shared/rebuild';

// Types whose changes must never rebuild the site (machine-written, not content).
const NO_REBUILD_UIDS = new Set(['api::contact-message.contact-message']);

// One subscriber for every content type, present and future. Replaces the old
// per-type lifecycles.ts files (which silently missed new types).
// - entry.publish fires for draft-and-publish types (Page, Gallery,
//   Service, and the Home, Global, Contact singletons). Draft saves carry
//   no publishedAt, so the create/update guard below skips them: saving a
//   draft never rebuilds, only Publish does.
async function subscribePublishRebuild({ strapi }: { strapi: Core.Strapi }) {
  strapi.eventHub.on(
    'entry.publish',
    async ({ uid, entry }: { uid: string; entry?: Record<string, unknown> }) => {
      if (NO_REBUILD_UIDS.has(uid)) return;
      await triggerSiteRebuild();
      await triggerIndexNow(uid, entry, process.env.CLIENT_URL);
    },
  );
  for (const event of ['entry.create', 'entry.update'] as const) {
    strapi.eventHub.on(
      event,
      async ({ uid, entry }: { uid: string; entry?: Record<string, unknown> }) => {
        if (NO_REBUILD_UIDS.has(uid)) return;
        const published = entry as { publishedAt?: unknown } | undefined;
        if (!published?.publishedAt) return;
        await triggerSiteRebuild();
        await triggerIndexNow(uid, entry, process.env.CLIENT_URL);
      },
    );
  }
}

// Announce a fresh build so CI rebuilds the site against this CMS version,
// not the previous one. Fires at most once per build: the announced SHA is
// stored in core_store (no schema change), so plain restarts stay silent.
// Local builds have no baked BUILD_SHA and never announce. A failed dispatch
// never blocks boot — the next boot retries.
async function announceBuild({ strapi }: { strapi: Core.Strapi }) {
  const buildSha = process.env.BUILD_SHA;
  if (!buildSha || buildSha === 'unknown') return;

  const store = strapi.store({ type: 'plugin', name: 'deployer', key: 'announced_build_sha' });
  try {
    if ((await store.get()) === buildSha) return;

    if (!(await triggerSiteRebuild())) return; // already logs why it skipped/failed
    await store.set({ value: buildSha });
    strapi.log.info(`Announced build ${buildSha} for site rebuild`);
  } catch (err) {
    strapi.log.error(`Site rebuild announce failed, will retry on next boot: ${err}`);
  }
}

export default {
  async bootstrap({ strapi }: { strapi: Core.Strapi }) {
    await grantPublicRead({ strapi });
    await seedAdminUser({ strapi });
    await ensureLocales({ strapi });
    await seedDemoContent({ strapi });
    await seedLocalizations({ strapi });
    await seedDevMcpToken({ strapi });
    subscribePublishRebuild({ strapi });
    await announceBuild({ strapi });
  },
};
