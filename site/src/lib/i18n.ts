export type Locale = 'fr' | 'en';

export function localeOf(current: string | undefined | null): Locale {
  return current === 'en' ? 'en' : 'fr';
}

export function stringsFor(locale: Locale | string | undefined | null) {
  return UI_STRINGS[localeOf(locale)];
}

/** Path without any locale prefix: '/en/toiles' → '/toiles', '/en' → '/'. */
export function stripLocalePrefix(pathname: string): string {
  if (pathname === '/en') return '/';
  return pathname.startsWith('/en/') ? pathname.slice(3) : pathname;
}

/** Prefix a root-relative path for a locale: ('en', '/toiles') → '/en/toiles'. */
export function localePath(locale: Locale, path: string): string {
  if (locale === 'fr') return path;
  return path === '/' ? '/en/' : `/en${path}`;
}

export const SLUG_PAIRS: Record<string, string> = {
  toiles: 'paintings',
  papeterie: 'stationery',
  'a-propos': 'about',
  'mentions-legales': 'legal-notice',
};
const SLUG_PAIRS_REVERSE: Record<string, string> = Object.fromEntries(
  Object.entries(SLUG_PAIRS).map(([fr, en]) => [en, fr]),
);

/** The same page in the other locale (language-switcher targets).
 *  Slug pages need segment translation: /en/paintings ↔ /toiles. */
export function alternatePath(locale: Locale, pathname: string): string {
  const bare = stripLocalePrefix(pathname);
  const target: Locale = locale === 'en' ? 'fr' : 'en';
  const segments = bare.split('/').filter(Boolean);
  if (segments.length > 0) {
    const map = target === 'en' ? SLUG_PAIRS : SLUG_PAIRS_REVERSE;
    const first = segments[0];
    if (first && map[first]) segments[0] = map[first];
  }
  return localePath(target, `/${segments.join('/')}`);
}

const fr = {
  navHome: 'Accueil',
  navContact: 'Contact',
  navGallery: 'Galerie',
  navAbout: 'À propos',
  navMain: 'Principal',
  legal: 'Mentions légales',
  legalSlug: 'mentions-legales',
  rightsReserved: 'Tous droits réservés',
  creditBy: 'Synthétisé par',
  sourceCode: 'Code source du site',
  themeDark: 'Activer le mode sombre',
  themeLight: 'Activer le mode clair',
  language: 'Langue',
  pageNotFoundTitle: 'Page introuvable',
  pageNotFoundHeading: 'Page introuvable',
  pageNotFoundBody: "Cette page n'existe pas ou plus.",
  notFoundMessage: "Oups.. la page que vous recherchez n'existe pas",
  backToAtelier: "Retour à l'atelier",
  formPreparing: 'Le formulaire est en cours de préparation, revenez bientôt.',
  submit: 'Envoyer',
  contactHeading: 'Contact',
  galleryHeading: 'Galerie',
  servicesTitle: 'Prestations',
  testimonialsTitle: "Les mots d'amour de nos mariés",
  moreLabel: 'En savoir +',
  ctaQuestion: 'Une question ?',
  ctaButton: 'Parlons de votre projet',
  stepsTitle: 'Fonctionnement',
  formulesTitle: 'Formules',
  detailsTitle: 'Détails pratiques',
  storiesTitle: 'Découvrez leurs histoires',
  storiesLink: 'Découvrir la galerie',
  priceFrom: 'À partir de',
  includesLabel: 'Comprend :',
  serviceFallbackTitle: 'Prestation',
  homeSeoTitle: 'Peinture et Papeterie de Mariage sur Mesure',
  homeSeoDescription:
    'Peinture et papeterie de mariage sur mesure en Provence : des créations uniques, pensées pour raconter votre histoire.',
  contactSeoTitle: 'Contact ● Devis Peinture et Papeterie de Mariage',
  contactSeoDescription:
    'Une question, un devis ? Écrivez à Atelier Limoun pour votre toile de mariage peinte en direct ou votre papeterie de mariage sur mesure.',
  gallerySeoTitle: 'Galerie ● Peintures et Papeteries de Mariage',
  gallerySeoDescription:
    'Découvrez les peintures réalisées en direct et les papeteries de mariage sur mesure créées par Atelier Limoun.',
  serviceSeoTitles: {
    toiles: 'Peinture de Mariage en Direct ● Toile Personnalisée',
    papeterie: 'Papeterie de Mariage sur Mesure ● Faire-part Illustré',
  } as Record<string, string>,
  previewDisabled: 'Désactivé en prévisualisation',
  previewUnavailableTitle: 'Aperçu indisponible',
  previewUnavailableMessage:
    'Le jeton de prévisualisation est manquant côté site (STRAPI_PREVIEW_TOKEN).',
  stepTitles: [
    'Vos coordonnées',
    'Votre partenaire',
    'Votre événement',
    'Votre projet',
    'Votre message',
  ],
  partnerAdd: 'Ajouter mon/ma partenaire',
  successFallback: 'Message envoyé. Merci !',
  backHome: 'Retour à l’accueil',
  companyHoneypot: 'Société',
  back: 'Retour',
  continue: 'Continuer',
  stepOf: (position: number, total: number, title: string) =>
    `Étape ${position + 1} sur ${total} ● ${title}`,
  submitErrorDetail: (detail: string) => `L'envoi a échoué : ${detail}`,
  submitErrorGeneric: "L'envoi a échoué, réessayez ou écrivez-moi directement par email.",
  fieldPartnerFirstMissing: 'Veuillez indiquer le prénom de votre partenaire.',
  fieldPartnerLastMissing: 'Veuillez indiquer le nom de votre partenaire.',
  fieldFirstMissing: 'Veuillez indiquer votre prénom.',
  fieldLastMissing: 'Veuillez indiquer votre nom.',
  fieldPlaceMissing: 'Veuillez indiquer le lieu du mariage.',
  fieldEmailMissing: 'Veuillez indiquer votre email.',
  fieldTextareaMissing: 'Veuillez nous en dire un peu plus.',
  fieldGenericMissing: 'Veuillez remplir ce champ.',
  fieldEmailInvalid: 'Veuillez saisir une adresse email valide.',
  fieldTelInvalid: 'Ce numéro semble incorrect.',
  fieldGenericInvalid: 'Ce format semble incorrect.',
  chooseDays: 'Choisir des jours',
  monthPrev: 'Mois précédent',
  monthNext: 'Mois suivant',
  weekdayShort: ['Lu', 'Ma', 'Me', 'Je', 'Ve', 'Sa', 'Di'],
  wallDescription:
    'Mur de peintures explorable : faites glisser pour vous déplacer dans toutes les directions, ou utilisez les flèches du clavier.',
  scrollToContent: 'Défiler vers le contenu',
  galleryWallAria: 'Mur de la galerie : flèches pour se déplacer, plus et moins pour zoomer',
  exhibitionRoom: "Salle d'exposition",
  roomPrefix: 'Salle',
  zoomOn: 'Zoomer sur :',
  zoomTypeLive: 'en direct',
  zoomTypeAtelier: 'en atelier',
  recenter: 'Recentrer',
  galleryComingSoon: "La galerie s'accroche, revenez bientôt.",
  carouselPrev: 'Précédent',
  carouselNext: 'Suivant',
  testimonialPrev: 'Témoignage précédent',
  testimonialNext: 'Témoignage suivant',
  testimonialPhoto: 'Photo de mariage des mariés',
  bookCover: 'Couverture',
  scrollHint: 'Faites défiler',
  paintedLive: 'Peint en direct',
  paintedAtelier: "Peint à l'atelier",
};

export type UiStrings = typeof fr;

const en: UiStrings = {
  navHome: 'Home',
  navContact: 'Contact',
  navGallery: 'Gallery',
  navAbout: 'About',
  navMain: 'Main',
  legal: 'Legal notice',
  legalSlug: 'legal-notice',
  rightsReserved: 'All rights reserved',
  creditBy: 'Synthesized by',
  sourceCode: 'Website source code',
  themeDark: 'Switch to dark mode',
  themeLight: 'Switch to light mode',
  language: 'Language',
  pageNotFoundTitle: 'Page not found',
  pageNotFoundHeading: 'Page not found',
  pageNotFoundBody: 'This page no longer exists.',
  notFoundMessage: 'Oops.. the page you are looking for does not exist',
  backToAtelier: 'Back to the atelier',
  formPreparing: 'The form is being prepared, please come back soon.',
  submit: 'Send',
  contactHeading: 'Contact',
  galleryHeading: 'Gallery',
  servicesTitle: 'Services',
  testimonialsTitle: 'Words of love from our couples',
  moreLabel: 'Learn more',
  ctaQuestion: 'A question?',
  ctaButton: 'Let’s talk about your project',
  stepsTitle: 'How it works',
  formulesTitle: 'Packages',
  detailsTitle: 'Practical details',
  storiesTitle: 'Discover their stories',
  storiesLink: 'Discover the gallery',
  priceFrom: 'From',
  includesLabel: 'Includes:',
  serviceFallbackTitle: 'Service',
  homeSeoTitle: 'Bespoke Wedding Painting & Stationery',
  homeSeoDescription:
    'Live wedding painting and bespoke stationery in Provence: unique creations designed to tell your story.',
  contactSeoTitle: 'Contact ● Wedding Painting & Stationery Quote',
  contactSeoDescription:
    'A question, a quote? Write to Atelier Limoun about your live wedding painting or bespoke stationery.',
  gallerySeoTitle: 'Gallery ● Wedding Paintings & Stationery',
  gallerySeoDescription:
    'Discover the paintings created live and the bespoke wedding stationery made by Atelier Limoun.',
  serviceSeoTitles: {
    toiles: 'Wedding Live Painting ● Personalised Canvas',
    paintings: 'Wedding Live Painting ● Personalised Canvas',
    papeterie: 'Bespoke Wedding Stationery ● Illustrated Invitation',
    stationery: 'Bespoke Wedding Stationery ● Illustrated Invitation',
  },
  previewDisabled: 'Disabled in preview',
  previewUnavailableTitle: 'Preview unavailable',
  previewUnavailableMessage:
    'The preview token is missing on the site side (STRAPI_PREVIEW_TOKEN).',
  stepTitles: ['Your details', 'Your partner', 'Your wedding', 'Your project', 'Your message'],
  partnerAdd: 'Add my partner',
  successFallback: 'Message sent. Thank you!',
  backHome: 'Back to home',
  companyHoneypot: 'Company',
  back: 'Back',
  continue: 'Continue',
  stepOf: (position: number, total: number, title: string) =>
    `Step ${position + 1} of ${total} ● ${title}`,
  submitErrorDetail: (detail: string) => `Sending failed: ${detail}`,
  submitErrorGeneric: 'Sending failed, please try again or email me directly.',
  fieldPartnerFirstMissing: "Please enter your partner's first name.",
  fieldPartnerLastMissing: "Please enter your partner's last name.",
  fieldFirstMissing: 'Please enter your first name.',
  fieldLastMissing: 'Please enter your last name.',
  fieldPlaceMissing: 'Please enter the wedding venue.',
  fieldEmailMissing: 'Please enter your email.',
  fieldTextareaMissing: 'Please tell us a little more.',
  fieldGenericMissing: 'Please fill in this field.',
  fieldEmailInvalid: 'Please enter a valid email address.',
  fieldTelInvalid: 'This number seems incorrect.',
  fieldGenericInvalid: 'This format seems incorrect.',
  chooseDays: 'Choose days',
  monthPrev: 'Previous month',
  monthNext: 'Next month',
  weekdayShort: ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'],
  wallDescription:
    'Explorable wall of paintings: drag to move in any direction, or use the arrow keys.',
  scrollToContent: 'Scroll to content',
  galleryWallAria: 'Gallery wall: arrows to move, plus and minus to zoom',
  exhibitionRoom: 'Exhibition room',
  roomPrefix: 'Room',
  zoomOn: 'Zoom on:',
  zoomTypeLive: 'painted live',
  zoomTypeAtelier: 'painted in the studio',
  recenter: 'Recentre',
  galleryComingSoon: 'The gallery is being hung, please come back soon.',
  carouselPrev: 'Previous',
  carouselNext: 'Next',
  testimonialPrev: 'Previous testimonial',
  testimonialNext: 'Next testimonial',
  testimonialPhoto: 'Wedding photo of the couple',
  bookCover: 'Cover',
  scrollHint: 'Scroll',
  paintedLive: 'Painted live',
  paintedAtelier: 'Painted in the studio',
};

const UI_STRINGS: Record<Locale, UiStrings> = { fr, en };
