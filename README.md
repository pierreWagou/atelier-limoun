<div align="center">

![header](https://capsule-render.vercel.app/api?type=waving&height=220&color=0:cba6f7,25:b4befe,50:89dceb,75:f5c2e7,100:f38ba8&text=atelier-limoun&fontSize=60&fontColor=11111b&desc=oil%20on%20CSS%20and%20pasHTML&descSize=18&descAlignY=62&descAlign=50&fontAlignY=38&animation=fadeIn&fontAlign=50)

[![CI](https://github.com/pierreWagou/atelier-limoun/actions/workflows/ci.yml/badge.svg)](https://github.com/pierreWagou/atelier-limoun/actions/workflows/ci.yml)
![Astro](https://img.shields.io/badge/Astro-FF5D01?logo=astro&logoColor=white)
![Strapi](https://img.shields.io/badge/Strapi-4945FF?logo=strapi&logoColor=white)
![Node.js](https://img.shields.io/badge/Node-24.24-339933?logo=node.js&logoColor=white)
[![Docs](https://img.shields.io/badge/docs-GitHub%20Pages-blue)](https://pierreWagou.github.io/atelier-limoun/)

</div>

---

# Atelier Limoun

Showcase website for a craft atelier — [atelierlimoun.fr](https://atelierlimoun.fr). The owner edits all content in Strapi (French copy, no code); developers work on the Astro site and the CMS schema. **The CMS owns content, the site owns design** — pages are baked from the CMS at build time, never edited in code.

> Just editing content? Skip this page — the [Guide d'édition](https://pierreWagou.github.io/atelier-limoun/edit) (in French) covers it.

## Stack

| Layer | Tech | Role |
|---|---|---|
| Site | Astro 7 static + Tailwind v4 | Public pages, content fetched from the CMS at build time |
| CMS | Strapi 5 | Admin UI + read-only public API; sole write is the contact form |
| Database | SQLite (local/staging) · Postgres (prod) | Prod DB is internal to the VPS, Dokploy-managed |
| Hosting | Single VPS · Dokploy · Cloudflare Tunnel | CI builds GHCR images, Dokploy only pulls — nothing builds on the server |
| Docs | VitePress → GitHub Pages | Full documentation; this README is its homepage |

Details: [Stack overview](https://pierreWagou.github.io/atelier-limoun/stack) — layers, request path, content flow, environments, content model.

## Architecture

```mermaid
graph TD
    O["Owner edits in Strapi"] --> P["Publish"]
    P --> B["CI builds site image"]
    B --> D["Dokploy pulls on VPS"]
    D --> T["Tunnel + Traefik"]
    V["Visitor"] --> C["Cloudflare"]
    C --> T
    T --> S["Static site"]
```

Publishing rebuilds the site with the live CMS content baked in — visitors never hit the CMS. Three tiers (local · staging · prod): see [Stack — Environments](https://pierreWagou.github.io/atelier-limoun/stack) and [Deployment — Tiers & promotion](https://pierreWagou.github.io/atelier-limoun/deploy).

## Getting started

Prerequisite: [mise](https://mise.jdx.dev) (manages Node, CLIs, and all dev tasks, registered in `mise.toml`). Activate it in your shell once:

```bash
echo 'eval "$(mise activate zsh)"' >> ~/.zshrc   # bash: ~/.bashrc
exec zsh -l
```

```bash
mise install && mise run setup   # Node + deps (site, cms, docs) + Playwright + git hooks
portless proxy start             # once per machine: HTTPS proxy on :443 (may prompt sudo); also registers the Mailpit alias below
portless alias atelierlimoun-mail 8025   # once per machine: Mailpit UI route (SMTP stays direct on :1025)
mise run dev                     # process-compose: CMS, site, mail (Mailpit), docs, typechecks
```

Local services run behind [Portless](https://github.com/vercel-labs/portless) (pinned in `mise.toml`) at stable HTTPS names — no port memorization, no conflicts between worktrees (`<branch>.atelierlimoun.localhost` in linked worktrees). `PORTLESS=0 mise run dev` bypasses the proxy and falls back to direct ports (CMS `:1337`, site `:4321`, docs `:5176`); point `STRAPI_URL` in `site/.env` at `http://localhost:1337` for that mode, and for phone-over-LAN testing. `portless list` / `portless doctor` show routes and diagnose proxy issues. CI, Docker, and Dokploy are unaffected.

| Service | Local URL |
|---|---|
| CMS | `https://atelierlimoun-cms.localhost` |
| Site | `https://atelierlimoun.localhost` |
| Docs | `https://atelierlimoun-docs.localhost` |
| Mailpit UI | `https://atelierlimoun-mail.localhost` |

In the process-compose TUI: `s` starts, `x` stops, `r` restarts the selected process, `q` quits everything, `Ctrl-T` switches themes (bindings and Catppuccin theme in `~/.config/process-compose/`, chezmoi-managed). The local CMS boots with demo seed data — enough for schema work, tests, and CI.

<details>
<summary>Without mise</summary>

Install Node matching the root `.node-version` (`24.24.0`; no app overrides it — Dockerfiles receive it from CI as the `NODE_VERSION` build-arg), run `npm ci` in `site/`, `cms/`, and `docs/`, copy each app's `.env.example` to `.env`, and install Biome + lefthook manually. Per-app npm scripts are in each `package.json` (`mise.toml` wraps the same commands).

</details>

### Real content locally

To work against a copy of prod instead of the demo seed, put a transfer token in `cms/.env` as `CMS_TRANSFER_TOKEN`. For a fresh copy: stop the cms pane, delete `cms/.tmp/data.db`, run `mise run cms:refresh`, then `mise run dev` (first boot seeds the dev admin). For an in-place refresh, just run `mise run cms:refresh`. Transfer requires matching schemas — see [Deployment](https://pierreWagou.github.io/atelier-limoun/deploy).

## Repo map

```
atelier-limoun/
├── site/       # Astro frontend — src/lib/strapi.ts is the CMS client contract
├── cms/        # Strapi 5 — src/index.ts bootstraps demo seed + public permissions
├── docs/       # VitePress docs (GitHub Pages)
├── ansible/    # VPS baseline — see Infrastructure docs
├── mise.toml   # command registry: mise run <task>
└── AGENTS.md   # rules for developers and AI agents
```

## Before you change code

- **Never hardcode editorial copy in components** — copy, images, and prices live in the CMS. Fix the layout, never rewrite her French text to fit it.
- **PRs target `staging`, never `main`** — staging auto-deploys for review; `main` (protected) ships prod. Details: [Deployment](https://pierreWagou.github.io/atelier-limoun/deploy).
- **Schema changes ship in two waves** (CMS live first, verify endpoints, then rebuild the site) and update the client, seed, and E2E specs in the same change. Public API stays read-only.
- **Design replicates Penpot, read-only** — never edit Penpot content; design tokens live in `site/src/styles/global.css`, no hardcoded hex elsewhere. Details: [Design](https://pierreWagou.github.io/atelier-limoun/design).
- **No Strapi Cloud** — the CMS deploys as a GHCR image pulled by Dokploy; never run `strapi deploy`.
- **Never commit secrets** — only `.env.example` files are tracked; prod secrets live in Dokploy; `gitleaks` blocks the rest.

## Everyday commands

| Action | Command |
|---|---|
| Setup | `mise run setup` |
| Dev | `mise run dev` |
| Lint | `mise run lint` (+ `mise run lint:ansible`) |
| Typecheck | `mise run check` |
| Unit tests | `mise run test` |
| E2E smoke | `mise run test:e2e` |
| Docs locally | `mise run docs:dev` |
| Reseed local CMS | Stop the cms pane, `rm cms/.tmp/data.db`, `mise run cms:refresh` (token in `cms/.env`), then restart the cms pane (first boot seeds the dev admin) |

Git hooks and CI run these same `mise` tasks ([Deployment — How code ships](https://pierreWagou.github.io/atelier-limoun/deploy)). E2E specs assert plumbing against the demo seed — pages render, navigation works — never editorial content, which changes weekly.

## Documentation

Full docs: **https://pierreWagou.github.io/atelier-limoun/** — serve locally with `mise run docs:dev`.

| Need | Go to |
|---|---|
| Editing content (atelier owner, French) | [Guide d'édition](https://pierreWagou.github.io/atelier-limoun/edit) |
| Stack, environments, content model | [Stack](https://pierreWagou.github.io/atelier-limoun/stack) |
| Design and Penpot workflow | [Design](https://pierreWagou.github.io/atelier-limoun/design) |
| SEO | [SEO](https://pierreWagou.github.io/atelier-limoun/seo) |
| Deployment workflow and ops runbook | [Deployment](https://pierreWagou.github.io/atelier-limoun/deploy) |
| VPS, DNS, tunnel, secrets, backups | [Infrastructure](https://pierreWagou.github.io/atelier-limoun/infrastructure) |
| Rules for developers and AI agents | [AGENTS.md](AGENTS.md) |

## License

Private — all rights reserved.
