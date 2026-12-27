## Development

Design lives here; content comes from the CMS — see the root AGENTS.md and the `cms` skill before changing what pages display.

Dev servers are owned by process-compose (`process-compose.yaml` via `mise run dev`), behind Portless: site at `https://atelierlimoun.localhost`, `cms` at `https://atelierlimoun-cms.localhost` (random direct ports underneath; `portless list` shows them). Reuse them — never shut them down.

- Before rendering, check with `curl -sf https://atelierlimoun.localhost >/dev/null` and `curl -sf https://atelierlimoun-cms.localhost/api/global >/dev/null`. If up, use them. (In `PORTLESS=0` fallback mode the direct ports are `:4321`/`:1337`.)
- Only if the site is down, start `astro dev --background` — note a bare background server bypasses Portless (direct `:4321`, and its CMS fetch needs a direct CMS on `:1337`). Never run `astro dev stop`, `pkill`, `kill`, or `lsof -ti:* | xargs kill` on the dev servers.

## Visual iteration (mandatory)

After any `.astro`/CSS change affecting rendering, the agent MUST look at its own work:

1. Render locally (seeded CMS via the `cms` pane + `astro dev`) — no pushes to see local work, no committed scripts. Captures are throwaway local commands (ephemeral Playwright/Chromium one-liner into gitignored `test-results/`); cloud screenshots of staging are a pre-merge sanity check only.
2. Run the machine gates before judging pixels: `npm run check:design` (no hardcoded hex outside `src/styles/global.css`) and `npm run test:e2e -- e2e/design.spec.ts` (no horizontal overflow, no key-element overlap, h1 inside viewport at 1440px and 375px). Fix red gates first.
3. Capture full-page at desktop 1440px and mobile 375px: `/`, `/toiles`, `/papeterie`, `/contact`, `/a-propos`, `/galerie`.
4. `read` every PNG and walk the checklist: no overlap → no horizontal scroll → no clipped headings/buttons → sections aligned to the shell → rhythm/whitespace even → hierarchy clear → contrast OK → mobile stacks (hero grids, bands, masonry) instead of squeezing.
5. Fix, re-capture, re-read until clean and matching `site/DESIGN.md`; cite screenshot passes in the summary.

## Documentation

Full documentation: https://docs.astro.build

Consult these guides before working on related tasks:

- [Adding pages, dynamic routes, or middleware](https://docs.astro.build/en/guides/routing/)
- [Working with Astro components](https://docs.astro.build/en/basics/astro-components/)
- [Using React, Vue, Svelte, or other framework components](https://docs.astro.build/en/guides/framework-components/)
- [Adding or managing content](https://docs.astro.build/en/guides/content-collections/)
- [Adding styles or using Tailwind](https://docs.astro.build/en/guides/styling/)
- [Supporting multiple languages](https://docs.astro.build/en/guides/internationalization/)
