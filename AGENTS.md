# Atelier Limoun — AI Agent Guidelines

## Project

Showcase website for a friend's craft atelier — `atelierlimoun.fr`.
Astro 7 static site (`site/`) + Strapi 5 headless CMS (`cms/`) on a single VPS behind Dokploy and Cloudflare. Human onboarding lives in the [README](README.md).

## Source of truth

- **The CMS owns content, the site owns design.** Editorial copy, images, prices, and testimonials live in Strapi and are fetched at build time — never hardcode them in components.
- The agent **may reorganize CMS content** (entries, components, media) to fit the site structure, using the `strapi-local` server (repo `.opencode/opencode.json`, local CMS) — writes are local-only, staging/prod MCP servers are read-only by permission rules. Content edits are normal work, not schema drift: keep copy verbatim, publish what the site reads, delete what the site no longer renders.
- Schema changes still follow the CMS contract below — content changes don't.
- **Penpot drives design and is read-only.** The site replicates the Penpot base; never create, update, or delete Penpot content via tools. Read designs when a task needs them and route any design change back to the user.

## Rules

### Commands & gates

- Each app's `package.json` scripts are the base command layer for that app; `mise.toml` tasks are the repo-level entry points over them (`dev`, `lint`, `lint:fix`, `lint:site`, `lint:cms`, `lint:ansible`, `lint:ansible:fix`, `check`, `check:site`, `check:cms`, `test`, `test:e2e`, `secret-scan`, `setup`, `cms:refresh`, `cms:push:staging`, `cms:push:prod`, `docs:dev`, `docs:build`, `ops:*`) and must delegate to the npm layer (`npm run … --prefix <app>`), never re-spell the underlying commands or wrap them in root shell scripts. lefthook, CI and contributors must call the mise tasks. Exception: pre-commit jobs in `lefthook.yml` keep raw tool invocations (`biome … {staged_files}`, `gitleaks …`) — hook plumbing, not a portable primitive.
- Before finishing any task, keep the gates green: `mise run lint`, `mise run lint:ansible`, `mise run check`, `mise run test`. CI additionally runs the Playwright smoke against a seeded CMS.

### Stack fit

- Astro is a content-first static framework: server-rendered HTML plus small islands of vanilla JS. If a request implies significant client-side behavior — multi-step flows, client state, realtime updates, heavy widgets — stop and say so before implementing. Estimate the JS/behavior cost, state plainly whether it still fits this stack (static + island, Alpine, or vanilla progressive enhancement), and recommend a different stack when the request has outgrown Astro. Never silently turn the static site into an app.

### Language & content

- All repo artifacts (docs, comments, commit messages, tooling) are in English.
- The **website content** is French-first with English localizations live (`site/src/pages/en/**`, CMS-localized fields, plus UI strings in `site/src/lib/i18n.ts` — not in `pages/`). French editorial copy stays verbatim — do not "fix" it into English.

### CMS contract

- The site reads `/api/global`, `/api/home`, `/api/pages`, `/api/galleries`, `/api/services`, `/api/service-setting`, `/api/testimonials`, `/api/contact`, `/api/paintings`, `/api/stationeries`, `/api/weddings`, `POST /api/contact/submit`, `/folder-media`, and `/upload/files` through `site/src/lib/strapi.ts` — that client is the contract (see the `cms` skill for the full content model).
- Any content-type schema change must update, in the same change: that client, the bootstrap seed (`cms/src/index.ts`), and the E2E specs if they touch the affected content. Deploy in waves: CMS live first (new types + public grants), verify the endpoints, then rebuild the site — the build bakes the live CMS, so build order alone can't guarantee compatibility.
- Public API permissions are read-only (granted in bootstrap) — never grant write access to the public role.
- E2E specs assert plumbing against the demo seed content ("Exemple de galerie", "a-propos"); keep them independent of editorial content the owner changes weekly.

### Deployment

- Each app's Dockerfile (`site/Dockerfile`, `cms/Dockerfile`) is the **deployer contract** — Dokploy pulls CI-built GHCR images, runtime env lives in Dokploy. Changing the build (deps, ports, start command) requires updating the deployment runbook (`docs/deploy.md`) in the same change.
- Branch mapping: `staging` auto-deploys (images tagged `:latest`), `main` auto-deploys prod (images tagged `:release`). Open PRs against `staging`, never directly against `main` — `main` is protected (no force-pushes, no deletions, CI must pass).
- Tagged releases are **lockstep** (one `vMAJOR.MINOR.PATCH` for site+cms+docs, on `main` commits only): a merge to `main` touching `site/**` or `cms/**` auto-increments the tag and creates its GitHub Release (`.github/workflows/bump-tag.yml`: cms code/schema → minor, site-only → patch) in parallel with the branch builds, which are the sole image builders (`:<sha>` + `:release`); a manual annotated tag on the deployed `main` commit marks a major. `package.json` versions are inert. Full rules in `docs/deploy.md` §5.
- The ops runbook (VPS, DNS, Dokploy, rebuild webhook, backups, handover) lives in `docs/deploy.md`.
- The docs site builds via `mise run docs:build` (VitePress, a `docs/` devDependency) and deploys through `.github/workflows/docs.yml` to GitHub Pages. `docs/index.md` includes the README — keep that include working when restructuring either file.

### Code style

- Code should be self-documenting. Keep a short comment only when the line itself isn't explicit enough (non-obvious why, surprising behavior, version quirks).
- Long explanations don't belong in code — move them to the right doc (`README.md` for dev env, `docs/deploy.md` for ops, the `cms` skill for content workflows) and leave at most a pointer.
- No dead code, no commented-out code.

### Secrets

- Never commit secrets. Only `.env.example` files are tracked; real `.env` files are gitignored; production secrets live in Dokploy env vars.
- `gitleaks` blocks commits containing secret-like strings; don't add allowlist entries for real secrets.

### Node

- The root `.node-version` is the repo-wide default (nearest file wins for fnm/mise); no app currently overrides it. Bump per app deliberately — add an app-level file only when one must differ.
- `engines.node` in an app's `package.json` is the deployer-visible floor (enforced by npm at install; the Docker base image pins the exact version). Keep it honest: it must satisfy the strictest dep requirement. Apps without a Docker deploy (docs/) may omit it.
- `engine-strict` is on in each app's `.npmrc`; do not bypass it.
