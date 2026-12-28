# Stack overview

Showcase website for a craft atelier (`atelierlimoun.fr`): a **static Astro site** baked at build time from a **Strapi headless CMS**, running on a **single VPS** behind Dokploy and Cloudflare. The owner edits content in the CMS — no code, ever.

## Layers

| Layer | Technology | Role |
|---|---|---|
| Edge | Cloudflare (free plan) | DNS, TLS termination, WAF; origin IP never exposed |
| Ingress | Cloudflare Tunnel (`cloudflared`) | Outbound-only tunnel VPS → edge; no open 80/443 on the VPS |
| Reverse proxy | Traefik (Dokploy-managed) | Routes hostnames to apps on loopback |
| Site | Astro 7 static, standalone Node (`@astrojs/node`) | Pre-rendered HTML served by a small Node server + the one SSR `/preview` route |
| CMS | Strapi 5 + SQLite (local/staging) / Postgres (prod) | Admin UI + read-only content API |
| Database | Dokploy-managed Postgres (prod only) | CMS persistence; internal Docker network, no public route |
| Images | GHCR (`ghcr.io/pierrewagou/atelier-limoun-*`) | CI-built, pulled by Dokploy (no builds on the VPS) |
| CI | GitHub Actions | Lint, typecheck, unit, E2E, image builds |
| Docs | VitePress → GitHub Pages | This site, including the [owner's editing guide](/edit) |

Pinned versions: Node `24.24.0` (root `.node-version`; no app overrides it — Dockerfiles take it as the `NODE_VERSION` build-arg passed by CI, enforced in CI), Tailwind v4, Biome, Playwright, Vitest — see `mise.toml` and each `package.json`. `mise` is the command registry: every workflow (local, hooks, CI) calls `mise run <task>`, never a re-spelled command.

## Request path

```mermaid
graph TD
    V[visitor] --> CF[Cloudflare edge]
    CF --> CD[cloudflared on VPS]
    CD --> T[Traefik]
    T --> S[site static + node /preview]
    T --> C[cms Strapi]
    T --> D[deploy panel]
    C --> P[Postgres internal]
```

No Let's Encrypt anywhere: Cloudflare terminates TLS (mode **Full (strict)**) and everything behind it is plain HTTP on loopback. HTTPS is deliberately **OFF** on every Dokploy app — enabling it causes redirect loops behind the tunnel.

## Content flow: baked at build time

The site has no runtime CMS connection. `astro build` fetches the CMS API (`STRAPI_URL` build-arg) and bakes entries into static HTML:

```mermaid
graph TD
    O[owner edits in Strapi] --> P[Publish]
    P --> W[rebuild trigger]
    W --> CI[build-site image]
    CI --> G[push to GHCR]
    G --> K[Dokploy pulls and redeploys]
```

- Publishing fires the CMS publish-event subscriber (`POST SITE_REBUILD_URL`); a fresh CMS deploy announces its `BUILD_SHA` the same way. Both dispatch `build-site.yml` via `workflow_dispatch` with the matching `ref`.
- The build bakes the **live** CMS, so schema changes ship in two waves: CMS live first (new types + public grants), verify the endpoint, then rebuild the site.
- Local dev runs both live behind Portless: site at `https://atelierlimoun.localhost`, Strapi at `https://atelierlimoun-cms.localhost` (`mise run dev` → process-compose processes `cms`, `site`, `types-site`, `types-cms`, `docs`; `PORTLESS=0` falls back to direct `:1337`/`:4321`).

## Environments

|  | Local | Staging | Production |
|---|---|---|---|
| CMS | `atelierlimoun-cms.localhost` (Portless; direct `:1337` under it), sqlite, demo seed or pulled copy | `staging-cms.*`, own throwaway DB | `cms.atelierlimoun.fr`, Postgres, owner-edited |
| Site builds against | local CMS (or prod URL override in `site/.env`) | staging CMS (nightly prod copy) | prod CMS |
| Branch | — | `staging` (auto-deploy, images `:latest`) | `main` (auto-deploy, images `:release`) |

Rule: **code lands on `staging` first, then merges to `main`** (`main` is protected). Content flows the opposite way: it lives in prod and is pulled down, never pushed up — except the empty-DB seed. Open PRs against `staging`, never directly against `main`.

## Content model

The CMS owns content, the site owns design. Editorial copy, images, prices, and testimonials live in Strapi — never hardcoded in components.

| Type | Shape | Consumed by |
|---|---|---|
| **Global settings** (singleton) | site name, tagline, contact, `logo`, `socialLinks`, footer text, gallery/CTA titles, section labels | header, nav, footer, CTA band, section titles on every route |
| **Home** (singleton) | title, subtitle, `heroImage`, intro, `heroBaseline`, `heroTitle`, section titles | `/` hero, prestations band, gallery carousel |
| **Service** (collection) | title, slug, `intro`, `heroImage`, `excerpt`, `kicker`, `steps`, `formules`, `details` (title/text + optional `image` — kept in the schema, owner-uploaded in prod, but **not rendered** by the site) | `/toiles`, `/papeterie` detail template + stories carousel; cards on `/` |
| **Gallery** (collection) | title, slug, description, cover + gallery, `order` | `/galerie` mosaic, home carousel (no per-gallery detail route) |
| **Painting** (collection) | title, `type` (`live`/`atelier`), description, `date` (MM/YY), `image`, `wedding` | `/galerie` « Peintures » room (cartel icon per type), `/toiles` carousel |
| **Wedding** (collection) | title, `date` (MM/YY), `place` | `/papeterie` carousel subtitles |
| **Papeterie** (collection) | `wedding`, `type` enum, `title`, `image` | `/papeterie` carousel |
| **Testimonial** (collection) | `quote`, `author`, optional `image`, `order` | `/` livre d'or band |
| **Service settings** (singleton) | `stepsTitle`, `formulesTitle`, `detailsTitle`, `pricePrefix`, `includesLabel` | shared section titles + formule prices on every Service page |
| **Page** (draft & publish) | title, slug, richtext `content`, `heroImage` | generic `/[slug]` routes (`a-propos`, `mentions-legales`, …) |
| **Contact form** (singleton) + **Message de contact** (collection, admin-only) | form definition; one entry per submission | `/contact` form posts to `POST /api/contact/submit` (validated, honeypotted, throttled, stored, owner notified) |

Conventions: `~~double-tilde~~` segments in richtext are author notes — stripped at render, never shown. `excerpt` is the short card text. Content is French-first with English localizations shipped (`site/src/pages/en/**`, localized CMS fields, UI strings in `site/src/lib/i18n.ts`); French editorial copy stays verbatim — never "fix" it into English. Every field documents itself in the admin in French (schema `description`s, e.g. where it appears and whether it feeds Google).

API access: the public role is **read-only** (granted in bootstrap, `cms/src/index.ts`); the only public write is the contact-submit route. Full contract: [AGENTS.md](https://github.com/pierreWagou/atelier-limoun/blob/staging/AGENTS.md).

### Bootstrap seeding & contact submit

Bootstrap (`cms/src/index.ts`) is idempotent: it seeds demo content only into empty types (global/home/service-setting/services/testimonials/demo pages) and backfills only empty fields — including on published versions — never overwriting owner copy. `SEED_DEMO=false` skips demo seeding entirely; `SEED_DEMO_MEDIA=1` adds the CI-only demo gallery fixture. Public grants stay narrow: weddings are not public (the site reads them only via painting/stationery relations; grants are additive-only, so pre-existing DBs keep old wedding grants until revoked manually), media is public metadata-only (name/url/dimensions — uploads stay admin-only), and folder listing is read-only metadata. The custom contact-submit action is the only public write (contact-message CRUD stays admin-only); submissions are validated and throttled (single-process, in-memory — one VPS) before storage.

Contact submit stores CMS-defined fields in their columns and any other validated field in `extra`, so owner-added form fields are never lost. The acknowledgement email is skipped while any acknowledgement copy field is empty (the owner's off-switch); logos/social icons are embedded as CID PNGs from the app root (`email-icons/`, outside the deployed `public/` volume) because mail clients strip inline SVG and remote images — failures fall back to text and never block the acknowledgement, which is built with tables + inline styles on the house tokens since clients strip classes/webfonts.

## SEO posture

- Static HTML per route, one `<h1>`, meta descriptions derived from CMS fields, locale-aware `lang` (`fr` on bare paths, `en` under `/en/`) with `hreflang` alternates (`fr`, `en`, `x-default` → French).
- `sitemap-index.xml` via `@astrojs/sitemap`, `robots.txt`, canonical URLs, Open Graph/Twitter cards (with `og:locale:alternate` for the other language), `LocalBusiness` JSON-LD.
- Staging is never indexed: the `staging-noindex` Cloudflare Worker sends `X-Robots-Tag: noindex, nofollow` for the staging host only (see [Deployment](/deploy) §2 — prerendered pages bypass Astro middleware in the standalone Node adapter; `site/src/middleware.ts` remains as defense in depth for SSR routes); the draft `/preview` route always sends it.

## Further reading

- [Deployment](/deploy) — how code ships from push to prod, plus the ops runbook.
- [SEO](/seo) — how referencing works here, Strapi's role, verification.
- [Infrastructure](/infrastructure) — VPS, Ansible, DNS, tunnel, secrets, backups.
- [Design](/design) — Penpot process and the design contract.
- [Ops runbook](/deploy) — the step-by-step procedures behind the pages above.
