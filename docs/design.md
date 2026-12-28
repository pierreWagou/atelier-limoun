# Design

Warm artisanal minimal. Every visual change converges toward the contract below, not generic taste. This page is the canonical design contract for the site, plus the visual-iteration process around it.

## Penpot is the source — and it is read-only

Design lives in Penpot; the site replicates the Penpot base. The rule, from the agent guidelines:

- **Never create, update, or delete Penpot content via tools.** Read designs when a task needs them.
- Design changes go back to the human (the owner), never straight into code. Code implements approved design; it doesn't invent it.
- Compare screenshots against the approved staging render, not against other sites.

## The contract

Tokens (source: `@theme` in `site/src/styles/global.css` — no hex anywhere else):

| Token | Value | Use |
|---|---|---|
| `cream` | `#faf7f2` | page background |
| `ink` | `#24201d` | text |
| `taupe` | `#655345` | muted |
| `sage` | `#65725b` | accent |
| `gold` | `#e4b93a` | highlight |
| `hairline` | `#d9d3cc` | borders |
| `error` | `#9c2b2b` | form errors |

- **Dark mode** (opt-in header toggle, light by default, persisted in `localStorage['atelier-theme']`): the `atelier-dark` daisy theme + `:root[data-theme="atelier-dark"]` token flip (cream `#211d1a`, ink `#f3ede4`, taupe `#b3a08c`, hairline `#40382f`, error `#e0655f`; sage/gold unchanged, pinned daisy content colours where text must not flip). On-band text that would flip unreadable uses `dark:text-ink` / `dark:text-cream` spot fixes (the flipping cream/ink pair keeps gold-band text dark in both modes); the ink logo is inverted under dark. No dark Penpot boards exist — dark is code-only design debt.
- No new hex values anywhere. Need a color? Add a `--color-*` token.
- Type: `font-display` (Gloock) for h1/h2/hero/logo, `font-sans` (Manrope) for body. Hero `text-hero` (`2.5rem/1.05`), body `line-height 1.6`.
- Shell: `max-w-shell` (`68rem`), `main` centered with `px-5 pt-8 pb-5 md:pb-[60px]` padding.
- Full-bleed color only via the `band` utility (`margin-inline: calc(50% - 50vw)` + explicit `px-[calc(50vw_-_50%)]` padding). Never break out of the shell any other way.
- Styling is Tailwind v4 utilities in the templates. Two exceptions live in `site/src/styles/global.css`: `@layer base` (body, headings, links, CMS-rendered `.content`) and `@layer components` (JS-built datepicker cells, carousel loop spacing). No component-scoped `<style>` blocks.
- Buttons are daisyUI's `btn` (shipped): the `atelier` theme in `site/src/styles/global.css` maps daisy tokens onto the house tokens above, and the atelier skin — pill shape, uppercase label, gold→ink hover inversion on `btn-primary`, `btn-reverse` (cream on dark bands), `btn-atelier-ghost` (bordered wizard Retour), `btn-atelier-icon` (carousel arrows) — sits in `@layer utilities` after the plugin, because daisy ships its components in that layer. Variants/sizes in use: `btn-primary`, `btn-ghost`, `btn-circle`; submit loading uses daisy's `loading loading-spinner`. Also daisy: `input`/`textarea` form fields (sage focus border, no ring — see the skin block in `site/src/styles/global.css`), `checkbox-secondary` (partner toggle), `alert-error` (wizard error box, colors pinned dark-on-tint), `collapse` (Steps fallback accordion), museum recenter `btn-circle`. Field errors follow the Untitled invalid pattern in house colors: reserved hint slot under the field (French message, regular weight), subtle error border at rest → solid on focus, trailing alert icon, required asterisk turns error-red.

Rhythm and rules that matter most:

- Section gap `4rem` mobile / `5rem` desktop (`main` gives every following `section` that air automatically); zen first, density never. The header and footer are *not* sections: keep the site's own shell rhythm instead — `2rem` under the header (`main`'s `pt-8`), `60px` desktop / `1.25rem` mobile above the footer (`main`'s bottom padding, Penpot-derived). Card gaps `1.5–2rem`, band padding `3rem/3.5rem`.
- Within a section, every non-straddle `section-title` carries `mb-10` (`2.5rem`) of air before its content; straddle titles keep their `-1.4rem` boundary overlap. Hero text stacks with `space-y-4`; CMS-rendered `.content` paragraphs get `1em` rhythm (preflight removes UA margins, so rhythm is always explicit, never inherited).
- Section titles centered; never paste text against a band edge; never center long body copy; never mix uppercase treatments in one view.
- Cards `8px` radius, hairline border, even padding. No mixed radii on one page.
- Imagery: `aspect-ratio 4/3`, `object-fit: cover`; hero frames square-cornered, card/carousel frames `4px` radius. Never stretch or crop faces. Placeholder tone only where the CMS image is missing.
- Do: generous whitespace, one accent per section, quiet hairlines over boxes. Don't: overlay text on images, stretch or crop faces, center long body copy, mix uppercase treatments in one view.

Hard requirements:

- French editorial copy stays **verbatim** — never rewrite CMS text to fit a layout; fix the layout.
- Logo always visible in header and footer; never restyle it with CSS filters.
- No text-on-image overlay unless explicitly requested for that section.
- Forms stay usable without JS for reading; the date picker degrades to plain inputs.

Component mapping (reuse, don't reinvent — new component only when nothing below fits):

- Header / nav / footer -> `site/src/layouts/Base.astro` (+ `SocialLinks.astro`); on home the header renders below the wall as the first content block
- Fullscreen draggable art wall (home hero, logo + title over photos by explicit request) -> `site/src/components/ArtWall.astro` (+ `.artwall-*` in `site/src/styles/global.css`)
- Hero split (image + text) -> grid sections in `site/src/components/HomePage.astro`, `site/src/components/SlugPage.astro`, `site/src/components/ServicePage.astro` (image via `site/src/components/HeroImage.astro`)
- Hero band (mustard) -> `.band bg-gold` full-bleed section (see below)
- Full-bleed band -> `.band` + `bg-sage` / `bg-gold` / `bg-taupe` with `pt-12 pb-14` padding (only full-bleed pattern; every band shares that padding)
- Service card -> `site/src/components/ServiceCard.astro` (grid in `site/src/components/HomePage.astro`)
- Service page (steps + offers + testimonials + CTA) -> `site/src/components/ServicePage.astro` with `Steps.astro`, `Offres.astro` (formules + détails pratiques in one band), `LivreOr.astro`, `CtaContact.astro`
- Gallery carousel -> `site/src/components/Carousel.astro`
- Contact wizard (5 steps: coordonnées / partenaire (collapsible, case « partenaire ») / événement / projet / message; ticking the partner checkbox on step 1 expands the collapsible partner step — and its breadcrumb segment — into the flow; the post-submit success panel shows an animated confirmation and a return-to-home CTA; fields grouped by CMS name/kind in `ContactForm.astro`, each field rendered by `ContactField.astro`, date range via `DatePicker.astro`) -> `site/src/components/ContactForm.astro` inside the contact page; without JS all steps render as one long form
- Gallery mosaic -> museum wall (`site/src/components/MuseumWall.astro` + `.museum-*` in `site/src/styles/global.css`, rooms via `site/src/lib/gallery.ts`); fullscreen staggered citron tile across the page via `wallpaper` on `Base.astro` + `body[data-wallpaper]` (tile composed at build time in `site/src/lib/wallpaper.ts`)

Interaction notes (behavior the code alone doesn't make obvious):

- **Art wall:** explored by drag; the guided exit is time-driven (a 1s linear rush), never scroll-driven, and drag panning composes with the exit on the same wrapping track. The language selector rides out with the wall copy; the theme toggle and header controls sit out while the wall fills the screen.
- **Museum wall:** salon hang — frame widths cycle so neighbours rarely match, cartels alternate sides/heights, very tall canvases are height-capped at build time. Until the visitor takes the camera (pan/zoom/focus), layout shifts (fonts, images) re-anchor the middle instead of drifting it, and the travel area keeps a small equal gap to the viewport edges.
- **Livre d'or:** self-play opens the book when it scrolls into view and ambles between pages; any direct manipulation (buttons, page click, drag, arrows) pauses it and it resumes after an idle spell if still on screen; hover peeks and hidden tabs pause without handing control back early; never runs under reduced motion. Drags scrub the identical fold motion buttons play.
- **Steps thread:** scroll-scrubbed drawing inside a tall sticky track — the scrollbar always represents the whole page, the drawing is a pure function of scroll position (reverse on scroll-up), with a small spring for lag-and-settle. Reduced-motion and no-JS visitors get the static full drawing.
- **Carousel:** the set is hung twice and advances one card at a time, wrapping invisibly by half the track so every rest shows whole paintings; hover, focus and touch suspend auto-advance. Reduced motion disables auto-advance (buttons still scroll, instantly).
- **Dark-mode reveal:** a circular clip expands from the toggle and colors snap instantly while the snapshot is captured.

## Visual iteration workflow

After any `.astro`/CSS change affecting rendering, the work is only done when it has been *seen*:

1. Render locally — seeded CMS via the `cms` pane (`https://atelierlimoun-cms.localhost`) + `astro dev`. No pushes to see local work; no committed scripts. Captures are throwaway local commands into gitignored `test-results/`.
2. Run the machine gates first: `test:e2e -- e2e/design.spec.ts` (no horizontal overflow, no key-element overlap, h1 in viewport at 1440px and 375px). Fix red gates before judging pixels.
3. Capture full-page at desktop 1440px and mobile 375px: `/`, `/toiles`, `/papeterie`, `/contact`, `/a-propos`, `/galerie` (there is no `/galerie/[slug]` detail page — legacy detail URLs redirect to the mosaic).
4. Read every PNG and walk the checklist: no overlap → no horizontal scroll → no clipped headings/buttons → sections aligned to the shell → rhythm/whitespace even → hierarchy clear → contrast OK → mobile stacks instead of squeezing.
5. Fix, re-capture, re-read until clean and matching this contract.

## Stack fit

Astro is a content-first static framework: server-rendered HTML plus small islands of vanilla JS. Anything implying significant client-side behavior — multi-step flows, client state, realtime updates, heavy widgets — gets an explicit estimate first, and a different stack recommendation when the request has outgrown Astro. The static site never silently becomes an app.
