<div align="center">

![header](https://capsule-render.vercel.app/api?type=waving&height=220&color=0:cba6f7,25:b4befe,50:89dceb,75:f5c2e7,100:f38ba8&text=atelier-limoun&fontSize=60&fontColor=11111b&desc=craft%2C%20served%20static&descSize=18&descAlignY=62&descAlign=50&fontAlignY=38&animation=fadeIn&fontAlign=50)

[![CI](https://github.com/pierreWagou/atelier-limoun/actions/workflows/ci.yml/badge.svg)](https://github.com/pierreWagou/atelier-limoun/actions/workflows/ci.yml)
![Astro](https://img.shields.io/badge/Astro-FF5D01?logo=astro&logoColor=white)
![Strapi](https://img.shields.io/badge/Strapi-4945FF?logo=strapi&logoColor=white)
![Node.js](https://img.shields.io/badge/Node-22.24-339933?logo=node.js&logoColor=white)
![Dokploy](https://img.shields.io/badge/Dokploy-self--hosted-1a1a2e?logo=docker&logoColor=white)
![Cloudflare](https://img.shields.io/badge/Cloudflare-F38020?logo=cloudflare&logoColor=white)
[![Docs](https://img.shields.io/badge/docs-GitHub%20Pages-blue)](https://pierreWagou.github.io/atelier-limoun/)

</div>

---

Showcase website for a craft atelier — `atelierlimoun.fr`. A static Astro site baked at build time from a Strapi headless CMS, running on a single VPS behind Dokploy and Cloudflare.

Full documentation lives at **https://pierreWagou.github.io/atelier-limoun/** ([Stack](https://pierreWagou.github.io/atelier-limoun/stack) · [Design](https://pierreWagou.github.io/atelier-limoun/design) · [SEO](https://pierreWagou.github.io/atelier-limoun/seo) · [Deployment](https://pierreWagou.github.io/atelier-limoun/deploy) · [Infrastructure](https://pierreWagou.github.io/atelier-limoun/infrastructure)). Serve it locally with `mise run docs:dev`.

## Start here

- **Content editor?** You only need the CMS and the [Guide d'édition](https://pierreWagou.github.io/atelier-limoun/edit) (in French). Editing is covered [below](#editing-the-site).
- **Developer?** Prerequisites and setup are [below](#developing-locally). Then read the [Stack overview](https://pierreWagou.github.io/atelier-limoun/stack) and the rules in [AGENTS.md](AGENTS.md).

## Editing the site

1. Open [cms.atelierlimoun.fr](https://cms.atelierlimoun.fr) and log in.
2. Follow the [Guide d'édition](https://pierreWagou.github.io/atelier-limoun/edit): Home for the landing page, Galeries for entries, Pages for static pages, Prestations for Toiles/Papeterie.
3. Click **Save**, then **Publish**. The public site rebuilds automatically in a few minutes — use the **Preview** button on published entries to check the result.

Every field explains itself in the admin (French hints under each input). If something doesn't update after ~5 minutes, contact Pierre.

## Developing locally

### Prerequisites

- [mise](https://mise.jdx.dev) — manages Node.js, standalone CLIs, and dev tasks. Install, then activate it in your shell **once** (required for `mise run …`, `biome`, and `ansible-*` on `PATH`):

  ```bash
  echo 'eval "$(mise activate zsh)"' >> ~/.zshrc   # macOS default; bash + ~/.bashrc on Linux
  exec zsh -l                                        # reload (or open a new terminal)
  ```

### Setup and dev loop

```bash
mise install && mise run setup   # Node + all dependencies + Playwright browser + git hooks
mise run dev                     # full environment (mprocs: cms, site, tests, types-site, types-cms, docs)
```

In the mprocs TUI: `Tab`/`n`/`p` move between panes, `r` restarts the focused pane, `q` kills it, `Q` quits everything. CMS on `:1337`, site on `:4321`, docs on `:5176`.

Without mise: install Node matching the root `.node-version` (`22.24.0`; `docs/` overrides with `22.22.3`), then `npm ci` in `site/`, `cms/`, and `docs/`, copy each app's `.env.example` to `.env`, install biome + lefthook manually, and run the per-app npm scripts directly (see `mise.toml` for the equivalent commands).

### Working against real content

The local CMS boots with demo seed data — enough for schema work, tests, and CI. To work against a prod copy: put a transfer token in `cms/.env` as `CMS_TRANSFER_TOKEN`, then `mise run cms:setup` (wipe + refresh + admin setup) or `mise run cms:refresh` (update in place). `mise run cms:admin` ensures the dev login on its own. Token flow: deploy current code first, create a Transfer token in the source admin, pull, revoke.

### MCP access (opencode)

The repo `.opencode/opencode.json` connects to the local CMS for content work — see the `cms` skill for the dev token and usage. The token value is public by design (dev-only, non-production DBs).

## Working agreements

- **The CMS owns content, the site owns design.** Never hardcode editorial copy in components; fix the layout, never rewrite her French text to fit it.
- **PRs target `staging`, never `main`.** Staging auto-deploys for review (`:latest`), merging to `main` ships prod (`:release`). `main` is protected.
- **Schema changes ship in two waves** (CMS live first, verify endpoints, then site rebuild) and update client + seed + E2E in the same change. Public API stays read-only.
- **Never commit secrets.** Only `.env.example` files are tracked; production secrets live in Dokploy env vars; `gitleaks` blocks the rest.
- **Design replicates Penpot, read-only.** Never edit Penpot content; route design changes back to the human. Tokens in `site/src/styles/global.css`, no hardcoded hex.

Details: [Stack](https://pierreWagou.github.io/atelier-limoun/stack) · [Deployment](https://pierreWagou.github.io/atelier-limoun/deploy) · [Design](https://pierreWagou.github.io/atelier-limoun/design) · agent rules in [AGENTS.md](AGENTS.md).

## Quality gates

| When | What | Tools |
|---|---|---|
| `git commit` | format + lint staged files, block secrets | Biome (auto-fix, restaged), gitleaks |
| `git push` | unit tests + typecheck both apps | Vitest, `astro check`, `tsc --noEmit` |
| PR (CI) | everything above + build + E2E smoke | Playwright against seeded CMS |

Run them with `mise run lint`, `mise run lint:ansible`, `mise run check`, `mise run test`, `mise run test:e2e`. E2E specs assert **plumbing** (pages render, navigation works, no console errors) against the demo seed — never the editorial content, which changes weekly.

## Architecture

```
                         PRODUCTION (Dokploy, via Cloudflare Tunnel)
  ┌──────────────┐      ┌────────────────────────────────────────┐
  │  Cloudflare  │      │   VPS                                  │
  │  DNS + proxy │ ───► │   Tunnel ──► Traefik (plain HTTP)      │
  └──────────────┘      │   ├── atelierlimoun.fr → site (static) │
                        │   ├── cms.atelierlimoun.fr → Strapi    │
                        │   ├── deploy.atelierlimoun.fr → UI     │
                        │   └── staging.* → review lane          │
                        │   Strapi ──► Postgres (internal only)  │
                        └────────────────────────────────────────┘
         publish ──► CI workflow_dispatch ──► Dokploy pulls rebuild
```

## Structure

```
atelier-limoun/
├── site/               # Astro — static build, fetches Strapi at build time
│   ├── e2e/            # Playwright smoke specs (plumbing, not content)
│   └── src/lib/strapi.ts  # CMS client — the API contract
├── cms/                # Strapi 5 — Global, Home, Prestation, Galerie, Page, Contact, Testimonial, Contact-message types
│   └── src/index.ts    # bootstrap: demo seed + public read permissions
├── docs/               # VitePress docs site (GitHub Pages)
│   ├── edit.md         # French editing guide — the page to hand the atelier owner
│   ├── stack.md        # stack overview — layers, content flow, environments
│   ├── design.md       # Penpot process + design contract pointer
│   ├── seo.md          # how referencing works, Strapi's role, verification
│   ├── infrastructure.md # VPS, Ansible, DNS, tunnel, secrets, backups
│   └── deploy.md       # deployment workflow + VPS + Dokploy ops runbook
├── AGENTS.md           # rules for AI coding agents (cross-harness)
├── lefthook.yml        # git hooks (pre-commit, pre-push)
├── .github/workflows/  # CI (lint, typecheck, unit, E2E)
├── mise.toml           # the command registry + tool versions (setup, dev, test, …)
├── mprocs.yaml         # dev services
├── biome.jsonc         # formatting + linting
└── gitleaks.toml       # secret detection rules
```

## Quick Reference

| Action | Command |
|---|---|
| Setup | `mise run setup` |
| Dev | `mise run dev` |
| Reseed local CMS | `rm cms/.tmp/data.db` + restart the cms pane (bootstrap re-seeds demo + dev admin) |
| Setup from prod (one token) | `mise run cms:setup` (token from `cms/.env`) |
| Refresh prod content | `mise run cms:refresh` (token from `cms/.env`) |
| Ensure dev login | `mise run cms:admin` (stop the cms pane first) |
| Lint | `mise run lint` (JS/TS/CSS) + `mise run lint:ansible` (VPS playbooks) |
| Typecheck | `mise run check` |
| Unit tests | `mise run test` |
| E2E | `mise run test:e2e` |
| Secret scan | `mise run secret-scan` |
| Docs | `mise run docs:dev` |

## License

Private — all rights reserved.
