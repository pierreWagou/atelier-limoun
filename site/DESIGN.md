# Design contract — atelier-limoun site

Warm artisanal minimal. Every visual change must converge toward this, not generic taste.

## Tokens (source: `@theme` in `src/styles/global.css`)

- Cream `cream #faf7f2` page bg, ink `#24201d` text, taupe `#655345` muted, sage `#65725b` accent, gold `#e4b93a` highlight, hairline `#d9d3cc` borders, error `#9c2b2b`.
- Dark mode (opt-in header toggle, light by default, persisted in `localStorage['atelier-theme']`): the `atelier-dark` daisy theme + `:root[data-theme="atelier-dark"]` token flip (cream `#211d1a`, ink `#f3ede4`, taupe `#b3a08c`, hairline `#40382f`, error `#e0655f`; sage/gold unchanged, pinned daisy content colours where text must not flip). On-band text that would flip unreadable uses `dark:text-ink` / `dark:text-cream` spot fixes (the flipping cream/ink pair keeps gold-band text dark in both modes); the ink logo is inverted under dark. No dark Penpot boards exist — dark is code-only design debt.
- No new hex values anywhere. Need a color? Add a `--color-*` token.
- Type: `font-display` (Gloock) for h1/h2/hero/logo, `font-sans` (Manrope) for body. Hero `text-hero` (`2.5rem/1.05`), body `line-height 1.6`.
- Shell: `max-w-shell` (`68rem`), `main` centered with `px-5 pt-8 pb-5 md:pb-[60px]` padding.
- Full-bleed color only via the `band` utility (`margin-inline: calc(50% - 50vw)` + explicit `px-[calc(50vw_-_50%)]` padding). Never break out of the shell any other way.
- Styling is Tailwind v4 utilities in the templates. Two exceptions live in `global.css`: `@layer base` (body, headings, links, CMS-rendered `.content`) and `@layer components` (JS-built datepicker cells, carousel loop spacing). No component-scoped `<style>` blocks.
- Buttons are daisyUI's `btn` (shipped): the `atelier` theme in `global.css` maps daisy tokens onto the house tokens above, and the atelier skin — pill shape, uppercase label, gold→ink hover inversion on `btn-primary`, `btn-reverse` (cream on dark bands), `btn-atelier-ghost` (bordered wizard Retour), `btn-atelier-icon` (carousel arrows) — sits in `@layer utilities` after the plugin, because daisy ships its components in that layer. Variants/sizes in use: `btn-primary`, `btn-ghost`, `btn-circle`; submit loading uses daisy's `loading loading-spinner`. Also daisy: `input`/`textarea` form fields (sage focus border, no ring — see the skin block in `global.css`), `checkbox-secondary` (partner toggle), `alert-error` (wizard error box, colors pinned dark-on-tint), `collapse` (Steps fallback accordion), museum recenter `btn-circle`. Field errors follow the Untitled invalid pattern in house colors: reserved hint slot under the field (French message, regular weight), subtle error border at rest → solid on focus, trailing alert icon, required asterisk turns error-red.

## Rhythm and layout

- Section gap `4rem` mobile / `5rem` desktop (`main` gives every following `section` that air automatically) — zen first, density never. The header and footer are *not* sections: keep the site's own shell rhythm instead — `2rem` under the header (`main`'s `pt-8`), `60px` desktop / `1.25rem` mobile above the footer (`main`'s bottom padding, Penpot-derived). Card gaps `1.5–2rem`, band padding `3rem/3.5rem`.
- Within a section, every non-straddle `section-title` carries `mb-10` (`2.5rem`) of air before its content; straddle titles keep their `-1.4rem` boundary overlap. Hero text stacks with `space-y-4`; CMS-rendered `.content` paragraphs get `1em` rhythm (preflight removes UA margins, so rhythm is always explicit, never inherited).
- Section titles centered; never paste text against a band edge.
- Cards: `8px` radius, hairline border, even padding. No mixed radii on one page.
- Imagery: `aspect-ratio 4/3`, `object-fit: cover`; hero frames square-cornered, card/carousel frames `4px` radius. Placeholder tone only where the CMS image is missing.

## Do / don't

- Do: generous whitespace, one accent per section, quiet hairlines over boxes.
- Don't: overlay text on images, stretch or crop faces, center long body copy, mix uppercase treatments in one view.

## Hard requirements

- French editorial copy stays verbatim — never rewrite CMS text to fit a layout; fix the layout.
- Logo always visible in header and footer; never restyle it with CSS filters.
- No text-on-image overlay unless explicitly requested for that section.
- Forms stay usable without JS for reading; date picker degrades to plain inputs.

## Component mapping (design tool -> code)

Keep one mapping, reuse instead of reinventing. New component only when nothing below fits.

- Header / nav / footer -> `src/layouts/Base.astro` (+ `SocialLinks.astro`); on home the header renders below the wall as the first content block
- Fullscreen draggable art wall (home hero, logo + title over photos by explicit request) -> `src/components/ArtWall.astro` (+ `.artwall-*` in `global.css`)
- Hero split (image + text) -> grid sections in `src/components/HomePage.astro`, `src/components/SlugPage.astro`, `src/components/ServicePage.astro` (image via `src/components/HeroImage.astro`)
- Hero band (mustard) -> `.band bg-gold` full-bleed section (see below)
- Full-bleed band -> `.band` + `bg-sage` / `bg-gold` / `bg-taupe` with `pt-12 pb-14` padding (only full-bleed pattern; every band shares that padding)
- Service card -> `src/components/ServiceCard.astro` (grid in `src/components/HomePage.astro`)
- Service page (steps + offers + testimonials + CTA) -> `src/components/ServicePage.astro` with `Steps.astro`, `Offres.astro` (formules + détails pratiques in one band), `LivreOr.astro`, `CtaContact.astro`
- Gallery carousel -> `src/components/Carousel.astro`
- Contact wizard (5 steps: coordonnées / partenaire (collapsible, case « partenaire ») / événement / projet / message; ticking the partner checkbox on step 1 expands the collapsible partner step — and its breadcrumb segment — into the flow; the post-submit success panel shows an animated confirmation and a return-to-home CTA; fields grouped by CMS name/kind in `ContactForm.astro`, each field rendered by `ContactField.astro`, date range via `DatePicker.astro`) -> `src/components/ContactForm.astro` inside the contact page; without JS all steps render as one long form
- Gallery mosaic -> museum wall (`src/components/MuseumWall.astro` + `.museum-*` in `global.css`, rooms via `src/lib/gallery.ts`); fullscreen staggered citron tile across the page via `wallpaper` on `Base.astro` + `body[data-wallpaper]` (tile composed at build time in `src/lib/wallpaper.ts`)

## Reference

Compare screenshots against the approved staging render, not against other sites.
