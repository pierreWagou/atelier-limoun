# Site — Astro 7 static frontend

`atelierlimoun.fr`. Content comes from the Strapi CMS (`../cms`) at build time; design and structure live here (`DESIGN.md`, Penpot is the source of truth).

- Dev: `mise run dev` from the repo root (process-compose owns the servers, behind Portless — site `https://atelierlimoun.localhost`, CMS `https://atelierlimoun-cms.localhost`).
- Gates: `mise run check:site` and `mise run test` / `test:e2e` (repo root tasks; see `../AGENTS.md`).
- Build/deploy: `Dockerfile` → GHCR image via `.github/workflows/build-site.yml`; ops details in `../../docs/deploy.md`.

Full onboarding and architecture: repo-root [README](../README.md).
