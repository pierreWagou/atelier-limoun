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
  'api::wedding.wedding.find',
  'api::wedding.wedding.findOne',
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
          heroBaseline: 'Basée en Provence — disponible partout',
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
        heroBaseline: 'Basée en Provence — disponible partout',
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
            description: 'Un exemple de démonstration — remplacez-le depuis le CMS.',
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
  subject: 'Atelier Limoun — Demande',
  intro:
    'Merci pour votre message ! Je l’ai bien reçu — je reviens vers vous sous 2–3 jours ouvrés.',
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
    toiles: 'Live painting — commandes',
    papeterie: 'Faire-part — sur mesure',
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
      kicker: 'Live painting — commandes',
      folder: 'toiles',
      showInGallery: true,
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
      kicker: 'Faire-part — sur mesure',
      folder: 'papeterie',
      showInGallery: false,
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
    await seedDemoContent({ strapi });
    await seedDevMcpToken({ strapi });
    subscribePublishRebuild({ strapi });
    await announceBuild({ strapi });
  },
};
