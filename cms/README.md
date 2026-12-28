# CMS — Strapi 5 (headless)

Content backend for `atelierlimoun.fr`. Deploys as a GHCR image pulled by Dokploy (`../../docs/deploy.md`) — there is no Strapi Cloud here; never use `strapi deploy`.

- Dev: `mise run dev` from the repo root (CMS behind Portless at `https://atelierlimoun-cms.localhost`). First boot on an empty DB seeds the dev admin (`dev@atelierlimoun.fr` outside production).
- Content model & tiers: the `cms` skill (`.agents/skills/cms/SKILL.md`); schema changes follow the contract in `../../AGENTS.md`.
- Gates: `mise run check:cms` (repo root task).

Full onboarding: repo-root [README](../README.md).
