# Design

Warm artisanal minimal. Every visual change converges toward the contract below, not generic taste. The canonical reference is [`site/DESIGN.md`](https://github.com/pierreWagou/atelier-limoun/blob/staging/site/DESIGN.md); this page is the process around it.

## Penpot is the source — and it is read-only

Design lives in Penpot; the site replicates the Penpot base. The rule, from the agent guidelines:

- **Never create, update, or delete Penpot content via tools.** Read designs when a task needs them.
- Design changes go back to the human (the owner), never straight into code. Code implements approved design; it doesn't invent it.
- Compare screenshots against the approved staging render, not against other sites.

## The contract (summary)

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

Type: `font-display` (Gloock) for h1/h2/hero/logo, `font-sans` (Manrope) for body. Hero `2.5rem/1.05`, body `line-height 1.6`. Shell `68rem`, full-bleed color only via the `band` utility.

Rhythm and rules that matter most:

- Section gap `4rem` mobile / `5rem` desktop; zen first, density never.
- One accent per section; quiet hairlines over boxes; generous whitespace.
- Cards `8px` radius, hairline border, even padding. Imagery `4/3`, `object-fit: cover`, `4px` radius.
- Never paste text against a band edge; never center long body copy; never mix uppercase treatments in one view.
- Styling is Tailwind v4 utilities in templates; the only CSS exceptions live in `global.css` (`@layer base` and `@layer components`). No component-scoped `<style>` blocks.

Hard requirements:

- French editorial copy stays **verbatim** — never rewrite CMS text to fit a layout; fix the layout.
- Logo always visible in header and footer; never restyle it with CSS filters.
- No text-on-image overlay unless explicitly requested for that section.
- Forms stay usable without JS for reading; the date picker degrades to plain inputs.

Component mapping (reuse, don't reinvent — new component only when nothing fits): header/nav/footer → `Base.astro`; hero split/band; full-bleed `band` variants; service card/page (`ServiceCard`, `ServicePage` composing `Steps`, `Offres`, `LivreOr`, `CtaContact`); contact form + date picker (`ContactForm`, `DatePicker`); gallery museum wall (`MuseumWall`), art wall (`ArtWall`), carousel (`Carousel`). Full list in `site/DESIGN.md`.

## Visual iteration workflow

After any `.astro`/CSS change affecting rendering, the work is only done when it has been *seen*:

1. Render locally — seeded CMS via the `cms` pane (`https://atelierlimoun-cms.localhost`) + `astro dev`. No pushes to see local work; no committed scripts. Captures are throwaway local commands into gitignored `test-results/`.
2. Run the machine gates first: `npm run check:design` (no hardcoded hex outside tokens) and `test:e2e -- e2e/design.spec.ts` (no horizontal overflow, no key-element overlap, h1 in viewport at 1440px and 375px). Fix red gates before judging pixels.
3. Capture full-page at desktop 1440px and mobile 375px: `/`, `/toiles`, `/papeterie`, `/contact`, `/a-propos`, `/galerie` (there is no `/galerie/[slug]` detail page — legacy detail URLs redirect to the mosaic).
4. Read every PNG and walk the checklist: no overlap → no horizontal scroll → no clipped headings/buttons → sections aligned to the shell → rhythm/whitespace even → hierarchy clear → contrast OK → mobile stacks instead of squeezing.
5. Fix, re-capture, re-read until clean and matching `site/DESIGN.md`.

## Stack fit

Astro is a content-first static framework: server-rendered HTML plus small islands of vanilla JS. Anything implying significant client-side behavior — multi-step flows, client state, realtime updates, heavy widgets — gets an explicit estimate first, and a different stack recommendation when the request has outgrown Astro. The static site never silently becomes an app.
