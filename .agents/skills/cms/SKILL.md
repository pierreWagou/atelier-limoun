---
name: cms
description: Work with the Atelier Limoun Strapi CMS — content model, editing entries via the strapi-mcp server, seeding, pulling production content, and the local/staging/production tiers. Load for any task that reads or writes CMS content, changes what the site displays, or touches seed data.
---

## Source of truth

The CMS owns **content**, `site/` owns **design**. Editorial copy, images, prices, and testimonials live in Strapi and are fetched at build time — never hardcode them in components. Reorganizing CMS content (entries, components, media) to fit the site structure is normal work: keep copy verbatim, publish what the site reads, delete what the site no longer renders.

## Content model

| Type | Shape | Consumed by |
|---|---|---|
| **Global settings** (singleton) | site name, tagline, contact, `logo` (single media), `socialLinks`, footer text | header, nav, footer on every route |
| **Home** (singleton) | title, subtitle, `heroImage`, intro | `/` hero (fallback when no `accueil` page exists) |
| **Prestation** (collection) | title, slug, `intro`, `heroImage`, `excerpt` (card text), `steps`, `formules` (name/description/price), `testimonials`, `practicalDetails` | `/toiles`, `/papeterie` detail template; cards on `/` |
| **Galerie** (collection) | title, slug, description, cover + gallery, `order` | `/galerie`, detail pages, home carousel |
| **Page** (draft & publish) | title, slug, richtext `content`, `heroImage` | generic `/[slug]` routes (`contact`, `a-propos`, …) |

Conventions: `~~double-tilde~~` segments in richtext are author notes — stripped at render, never shown. `excerpt` is the short card text. French editorial copy stays French; never "fix" it into English.

## Working with content (via `strapi-mcp`)

The repo `opencode.json` points the server at the local CMS (`http://localhost:1337/mcp`, `oauth: false`, `Authorization: Bearer {env:STRAPI_MCP_TOKEN}`). The dev token is seeded (`local-mcp`, full admin permissions); export `STRAPI_MCP_TOKEN=atelier-limoun-dev-mcp-token` and check `opencode mcp list`.

- **Read first**: `get_*` / `list_*` (filter by `slug` for pages/prestations). Media: `media_list_assets` (numeric ids), no uploads over MCP — add files via the admin UI, then reference them.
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
| CMS | `localhost:1337`, sqlite, demo or pulled copy | `staging-cms.*`, own throwaway DB | `cms.atelierlimoun.fr`, Postgres, owner-edited |
| Site builds against | local CMS (or prod URL override in `site/.env`) | staging CMS content (nightly prod copy) | prod CMS |
| Purpose | schema + design work | review code against real content | the live site |

Rule: **code lands on `staging` first (auto-deploy), then merges to `main` for prod (manual deploy); content lives in prod and is pulled down, never pushed up** (except the empty-DB seed). Full topology, deploy, and backups: `docs/deploy.md`.

## The owner

She edits through the Strapi admin UI (French guide: `docs/edit.md`), is non-technical, and must never be routed to code or git. Keep the admin obvious: one field per site block, `excerpt`/`description` hints in plain language, required fields minimal so Publish never blocks her.
