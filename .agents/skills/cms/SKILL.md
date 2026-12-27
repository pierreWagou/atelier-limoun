---
name: cms
description: Work with the Atelier Limoun Strapi CMS — content model, editing entries via the strapi-local server, seeding, pulling production content, and the local/staging/production tiers. Load for any task that reads or writes CMS content, changes what the site displays, or touches seed data.
---

## Source of truth

The CMS owns **content**, `site/` owns **design**. Editorial copy, images, prices, and testimonials live in Strapi and are fetched at build time — never hardcode them in components. Reorganizing CMS content (entries, components, media) to fit the site structure is normal work: keep copy verbatim, publish what the site reads, delete what the site no longer renders.

## Content model

| Type | Shape | Consumed by |
|---|---|---|
| **Global settings** (singleton) | site name, tagline, contact, `logo` (single media), `socialLinks`, footer text, `galleryTitle`, CTA (`ctaTitle`, `ctaSubtitle`, `ctaButtonLabel`), labels (`moreLabel`, `testimonialsTitle`) | header, nav, footer, CTA band, section titles on every route |
| **Home** (singleton) | title, `heroTitle`, subtitle, `heroImage`, intro, `heroBaseline`, `servicesTitle`, `storiesTitle`, `storiesLinkLabel` | `/` hero, services band, gallery carousel |
| **Service** (collection) | title, slug, `navLabel` (menu label), `cardTitle` (home card title; empty falls back to `navLabel`, then `title`), `order` (menu + card sort, ascending), `intro`, `heroImage`, `excerpt` (card text), `kicker` (brown card kicker), `steps`, `formules` (name/description/price/optional `image`), `details` (title/text + optional `image` — kept in the schema, owner-uploaded in prod, but **not rendered** by the site; confirmation pending design) | `/toiles`, `/papeterie` detail template + stories carousel; cards on `/` |
| **Service settings** (singleton) | `stepsTitle`, `formulesTitle`, `detailsTitle`, `pricePrefix`, `includesLabel` (generic service-template labels, shared by every service) | `/toiles`, `/papeterie` detail template section titles + formule prices |
| **Testimonial** (collection) | `quote`, `author`, `image` (optional), `order` | `/` livre d'or (single source of truth; the embedded service component was removed 2026-12 after migrating its content) |
| **Gallery** (collection) | title, slug, description, cover + gallery, `order` | `/galerie` mosaic, home carousel (no detail route) |
| **Painting** (collection) | title, `type` enum (`live`/`atelier` → palette/easel cartel icon), description (cartel subtitle), `date` (MM/YY string as entered), `image`, `wedding` relation (its date/place fall back onto the cartel) | `/galerie` « Peintures » room + `/toiles` stories carousel (backfilled once from the `toiles` media folder; entry title/description/date win over image alt/caption; folder carousel is the empty fallback) |
| **Wedding** (collection) + **Papeterie** (`Stationery`, collection) | Wedding: title, `date` (MM/YY), `place`. Stationery: `wedding` relation, `type` enum (faire-part/invitation/illustration/nom/menu/plan-de-table/remerciement/autre), optional `title` override, `image` | `/papeterie` stories carousel (flat, grouped ordering by wedding then type; folder carousel is the empty fallback) |
| **Page** (draft & publish) | title, slug, `navLabel` (menu label, e.g. À propos), richtext `content`, `heroImage` | generic `/[slug]` routes (`a-propos`, `mentions-legales`, …) — never `contact` (contact single type owns `/contact`) or `accueil` (hero is 100% Home singleton; `Accueil` nav label is hardcoded) |
| **Contact form** (singleton) + **Message de contact** (collection, admin-only) | form def as before; messages hold one entry per submission (columns + `extra` JSON) | `/contact` form posts to `POST /api/contact/submit` (custom public route: validates, honeypots, throttles, saves, emails owner). Public role holds only that route; CRUD stays admin-only |

Site structure rules (agents must respect these):
- Nav labels come from the CMS (accueil/contact/à-propos page titles — à-propos via its `navLabel`, service `navLabel` falling back to `title` — and `galleryTitle`) in fixed order; only casing (`uppercase`) and the active state live in code.
- `/contact` is driven by the Contact singleton — a Page with slug `contact` would collide at build time, so never create one.
- A new Service entry needs no new route file: pages are slug-generated via `site/src/pages/[slug].astro` + `site/src/lib/static-paths.ts` (reserved slugs: `contact`, `accueil`, `galerie`); the nav links `/${slug}` directly.

Conventions: `~~double-tilde~~` segments in richtext are author notes — stripped at render, never shown. `excerpt` is the short card text. French editorial copy stays French; never "fix" it into English. Media-by-name slots: the livre d'or covers resolve exactly two files named `front`/`back` via `/upload/files`, the 404 page resolves one file named `404`, and the home stories band lists a media-library folder via `/folder-media` (responses carry `formats` — the carousel renders the medium thumb) (read-only public grants — see `docs/deploy.md`).

## Working with content (via `strapi-local`, `strapi-staging`, `strapi-prod`)

The repo `.opencode/opencode.json` defines one MCP server per CMS tier (`oauth: false`, `Authorization: Bearer {file:./.secrets/strapi-<tier>-token}`). Writes are allowed on local only — staging and prod write tools are denied in `opencode.json` permissions, so those tiers are read-only for agents. Check `opencode mcp list`.
- **local** (`https://atelierlimoun-cms.localhost/mcp`): dev token seeded by bootstrap (`local-mcp`, full admin permissions), stored in gitignored `.secrets/strapi-local-token`. Full read/write. (Portless wraps the local CMS; a direct `PORTLESS=0` CMS is back at `http://localhost:1337/mcp`.)
- **staging** (`https://staging-cms.atelierlimoun.fr/mcp`): token created manually in the staging admin (Settings → API Tokens), pasted into `.secrets/strapi-staging-token`. Reads only.
- **prod** (`https://cms.atelierlimoun.fr/mcp`): token created manually in the prod admin (Settings → API Tokens), pasted into `.secrets/strapi-prod-token`. Reads only. The CMS may sit behind a tunnel — if `mcp list` shows it unconnected, that is expected off-tunnel.

- **Read first**: `get_*` / `list_*` (filter by `slug` for pages/services). Media: `media_list_assets` (numeric ids), no uploads over MCP — add files via the admin UI, then reference them.
- **Write**: `write_*`, `create_*`, `update_*`, then `publish_*` (drafts are invisible to the site until published). Single types merge create/update into `write_*`.
- **Delete** migrated-away content so stale entries don't shadow the new structure (e.g. prose pages after moving to structured entries).

## Local data workflows

| Goal | Command | Notes |
|---|---|---|
| Prod copy, one token | `mise run cms:setup` (token in `cms/.env`) | wipes DB → refresh → admin setup |
| Refresh in place | `mise run cms:refresh` | overwrites content, keeps DB file |
| Ensure dev login | `mise run cms:admin` (stop the cms pane first) | boots once, creates dev admin + token if missing |
| Push local → staging/prod (exceptional) | `mise run cms:push staging\|prod` | human-only, typed YES required; see “Pushing local content out” in `docs/deploy.md` |

Staging refreshes itself nightly from prod via a Dokploy Scheduled Job — see the “Staging content refresh” section in `docs/deploy.md` (nothing to run by hand).

Bootstrap (`cms/src/index.ts`) runs on every start and is idempotent: public read-only grants, dev admin + dev MCP token (non-production empty DBs only), demo seed (empty DBs only). Production already has content and an admin, so all of it no-ops there.

## Tiers

|  | Local | Staging | Production |
|---|---|---|---|
| CMS | `atelierlimoun-cms.localhost` (Portless; direct `:1337` under it), sqlite, demo or pulled copy | `staging-cms.*`, own throwaway DB | `cms.atelierlimoun.fr`, Postgres, owner-edited |
| Site builds against | local CMS (or prod URL override in `site/.env`) | staging CMS content (nightly prod copy) | prod CMS |
| Purpose | schema + design work | review code against real content | the live site |

Rule: **code lands on `staging` first (auto-deploy), then merges to `main` for prod (auto-deploy on push); content lives in prod and is pulled down, never pushed up** (except the empty-DB seed). Full topology, deploy, and backups: `docs/deploy.md`.

## The owner

She edits through the Strapi admin UI (French guide: `docs/edit.md`), is non-technical, and must never be routed to code or git. Keep the admin obvious: one field per site block, `excerpt`/`description` hints in plain language, required fields minimal so Publish never blocks her.
