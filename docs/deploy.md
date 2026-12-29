# Deployment — workflow + ops runbook

How code ships, and how the infrastructure it ships to is built and operated.

Production topology:

```
atelierlimoun.fr            → public site (Astro standalone Node: static pages + SSR /preview)
cms.atelierlimoun.fr        → Strapi admin, prod (your friend edits here)
staging-cms.atelierlimoun.fr → Strapi admin, staging (own throwaway DB)
staging.atelierlimoun.fr    → staging site (tracks staging, staging CMS content)
deploy.atelierlimoun.fr     → Dokploy dashboard
```

## Tiers & promotion

|  | Local | Staging | Production |
|---|---|---|---|
| CMS | `atelierlimoun-cms.localhost` (Portless; direct `:1337` under it), sqlite, demo seed or pulled copy | `staging-cms.*`, own throwaway DB | `cms.atelierlimoun.fr`, Postgres, owner-edited |
| Site builds against | local CMS (or prod URL in `site/.env`) | staging CMS content (nightly prod copy) | prod CMS |
| Purpose | schema + design work | review code against real content | the live site |
| Branch | — | `staging` (auto-deploy on push) | `main` (auto-deploy on push) |

The rule: **code lands on `staging` first (auto-deploys), then merges to `main` for prod (also auto-deploys on push); content lives in prod and is pulled down, never pushed up** (except the empty-DB seed and the exceptional human-only `cms:push:staging`/`cms:push:prod` flows in "Pushing local content out" below). Open PRs against `staging`, never directly against `main` — `main` is protected (no force-pushes, no deletions, CI must pass). The friend edits prod directly and never sees staging. To work locally against her content (see the `cms` skill): stop the CMS, delete the local DB, put `CMS_TRANSFER_TOKEN=<transfer-token>` in `cms/.env`, run `mise run cms:refresh`, then `mise run dev` (first boot seeds the dev admin) — after deploying current code to the source CMS, since transfer requires matching schemas.

## How code ships

Principles: **images, not builds, ship** (CI builds into GHCR; Dokploy only pulls — nothing compiles on the VPS). **Branch selects the target** (`staging` → `:latest`, `main` → `:release`). **The site bakes the live CMS**, so CMS and site deploys are ordered, not simultaneous (see Schema waves below).

```mermaid
graph TD
    PR[PR against staging] --> CI[CI checks and E2E]
    CI --> ST[Push to staging, images built, auto-deploy]
    ST --> RV[Review on staging site]
    RV --> M[Merge staging into main]
    M --> P[Prod images built, auto-deploy]
```

`ci.yml` runs on pushes to `main`/`staging` and on pull requests; a changes job scopes the rest:

| Job | When | What |
|---|---|---|
| `checks-site` | `site/**` or shared config changed | Biome, `astro check`, Vitest |
| `checks-cms` | `cms/**` or shared config changed | Biome, `tsc --noEmit` |
| `checks-docs` | `docs/**` or shared config changed | `npm ci` + `docs:build` (VitePress) |
| `ansible` | `ansible/**` or shared config changed | `ansible-lint` |
| `e2e` | site, cms, or shared changed | Seeded SQLite Strapi + `astro build` + Playwright smoke |

`build-site.yml` / `build-cms.yml` push to GHCR, then curl that lane's Dokploy hook (a missing hook skips the redeploy with a log line instead of failing):

| Lane | `STRAPI_URL` baked in | Tags |
|---|---|---|
| staging | `https://staging-cms.atelierlimoun.fr` | `:<sha>` + `:latest` |
| prod | `https://cms.atelierlimoun.fr` | `:<sha>` + `:release` |

Rollback is always "previous Dokploy deployment" — no forward fix required. Per-PR preview deployments are **off** (nested `*.preview.*` hostnames can never terminate TLS behind the tunnel); `staging.*` is the review lane instead.

**Schema changes ship in two waves, CMS first.** Deploy the CMS, verify the new endpoints answer (`curl .../api/<type>?pagination[limit]=1`), then rebuild the site. A red site build after a schema change almost always means this order was skipped. Same-change rule: schema change = client (`site/src/lib/strapi.ts`) + bootstrap seed (`cms/src/index.ts`) + E2E specs if touched.

**Content-triggered rebuilds** (full mechanism in §4): publishing in Strapi dispatches `build-site.yml` via `workflow_dispatch`, as does a fresh CMS deploy announcing its `BUILD_SHA`. Related flows: the nightly staging refresh (Scheduled Job, prod → staging transfer) and the exceptional human-only `mise run cms:push:staging` / `cms:push:prod`.

**Verification checklist** (per deploy): review the changed pages on staging and submit the contact form once (entry in Strapi admin + owner inbox); after promotion, `curl -sI https://atelierlimoun.fr/` must print no `x-robots-tag` (the `noindex` header is staging-only — verify it prints on staging); after a CMS deploy, confirm the site rebuilt (new `BUILD_SHA` announced in CMS logs → workflow dispatch → Dokploy redeploy).

## 1. VPS (one-time, reproducible via Ansible)

The VPS baseline (users, SSH hardening, swap, UFW, fail2ban, auto-updates)
is code in `ansible/` — re-runnable and reviewable. Ansible is agentless: it is
installed on your laptop via mise, the VPS only needs SSH + Python (Ubuntu
26.04 ships both).

::: tip Why swap is in the baseline
The box has 3.8 GB RAM and ran Nixpacks builds on it at the time. An OOM-killed build
on 2026-10-19 (no swap at the time) spiked load to 35, starved the
tunnel's QUIC connections (instant edge 530s) and flapped the Dokploy
swarm service. The `swap` role (4 GB, swappiness 10) turns build spikes
into slowness instead of kills. If the edge ever 530s again, check
`dmesg | grep -i oom` and `free -m` first.
:::

```bash
# One-time per contributor: ansible + all other dev tools
mise install

# ...and activate mise in your shell (once — puts its tools on PATH;
# without this, bare calls like ansible-lint fail with "command not found"):
eval "$(mise activate zsh)"   # bash + ~/.bashrc on Linux; persist in ~/.zshrc

# First converge only, while just the OVH image user exists
# (afterwards `wagou` is the default — use the plain tasks):
mise run ops:check:first

# Dry-run first: shows what WOULD change, changes nothing
mise run ops:check

# Apply. Keep this SSH session open and verify a NEW login works
# before closing it (SSH hardening disables passwords + root login).
mise run ops:converge
```

The target (IP), users, and admin SSH keys are committed in
`ansible/group_vars/all/main.yml` — the host is identical for everyone and
the keys are public by design. Granting someone access = adding their pubkey
to `vps_users` via PR. To point at a different address in an emergency
(e.g. a fresh IP before DNS cutover): `ATELIER_LIMOUN_VPS_HOST=<ip>`.

Unattended upgrades never reboot (single VPS — an untimely reboot mid-build
or mid-transfer is worse than a pending kernel): reboot manually and check
the site afterwards. Galaxy collections (`ansible/requirements.yml`) install
automatically before `lint:ansible` when missing — re-run
`mise run ops:collections` by hand after bumping versions.

### The dedicated atelier-limoun SSH key

VPS access uses its own keypair — never a personal or work key — so revoking
atelier-limoun access never touches homeserver access and vice versa:

```bash
# Generated once on your Mac (passphrase prompt — use one, Keychain remembers it)
ssh-keygen -t ed25519 -C "atelier-limoun" -f ~/.ssh/id_ed25519_atelier_limoun_wagou
ssh-add --apple-use-keychain ~/.ssh/id_ed25519_atelier_limoun_wagou
# Back up the private key encrypted (Bitwarden secure note). The .pub goes in vps_users below.
```

Pin it for the host in `~/.ssh/config` (explicit `IdentityFile` also avoids
the multi-key `MaxAuthTries` trap):

```
Host atelier-limoun
    HostName 149.202.40.156
    User wagou
    IdentityFile ~/.ssh/id_ed25519_atelier_limoun_wagou
    AddKeysToAgent yes
    UseKeychain yes

Host atelier-limoun-ubuntu
    HostName 149.202.40.156
    User ubuntu
    IdentityFile ~/.ssh/id_ed25519_atelier_limoun_ubuntu
    AddKeysToAgent yes
    UseKeychain yes
```

Rollout is two converges so a bad key can never lock you out:

1. **Add, don't replace**: append the new `.pub` to `ubuntu` + `wagou` in
   `vps_users`, converge (authenticating with the old key), then verify from
   a new session with *only* the new key:
   `ssh -i ~/.ssh/id_ed25519_atelier_limoun_wagou -o IdentitiesOnly=yes wagou@149.202.40.156`.
2. **Remove**: delete the old personal-key lines, converge again. Old keys
   are dead from that point; homeservers are untouched.

### Onboarding Chloe (SSH access when she's ready)

Chloe's account has its own keypair (`atelier-limoun-chloe`, generated on
the operator's Mac and delivered to her via Bitwarden Send; login verified).
To onboard or rotate:

1. Generate an ed25519 pair: easiest is Termius (Settings → Keychain → + generates
   in-app, no terminal needed). Otherwise generate one for her and hand over the
   private key via Bitwarden Send (one-time link, not email/chat).
2. She sends back the `.pub` line; add it to her `keys:` in `vps_users` via PR.
3. `mise run ops:converge` — her login activates. Verify with
   `ssh chloe@<vps-ip>` before telling her it's ready.

She has sudo (break-glass only — day-to-day she uses the Strapi web UI, never
SSH). Revoking later = removing the key line + converge.

### The `ubuntu` account (break-glass, not daily use)

`ubuntu` is the original OVH image user, kept and managed by Ansible so its
access can't drift outside the repo. Its own dedicated keypair
(`atelier-limoun-ubuntu`, separate from `wagou`'s daily key so either can be
revoked independently; backed up in Bitwarden like the daily key), sudo,
never used day-to-day. Reach for it only if the personal accounts are locked
out (lost keys). If SSH itself is broken (bad `sshd_config`, firewall
lockout), no account helps — use OVH rescue mode (Fallback below).

Re-running `ops:converge` is always safe (idempotent): the second run reports
zero changes. To converge again after a repo change, just re-run it.

### Secrets

App secrets (Strapi keys, `DATABASE_*`) stay in the **Dokploy env UI**, never
in git. Host-level secrets (currently: the Cloudflare Tunnel token; later
candidates: a backup-encryption passphrase, an SMTP relay password, a
Cloudflare API token) live in `ansible/group_vars/all/secrets.sops.yml`,
encrypted with **`sops` + `age`** (recipients in `.sops.yaml`). The tunnel
role deploys them; values never appear in logs (`no_log`) or git history
in plaintext.

Contributor setup (one-time, via mise): `mise install` provides `sops` +
`age`. Your private key lives at `~/.config/sops/age/keys.txt` — generated
with `age-keygen -o ~/.config/sops/age/keys.txt`, never shared, backed up
in Bitwarden like the SSH key (entry `Atelier Limoun age key`).

Onboarding a new contributor: they PR their `age1…` public key into
`.sops.yaml`; a maintainer runs
`sops updatekeys ansible/group_vars/all/secrets.sops.yml` and commits the
re-encrypted file. Without a key, any converge fails fast at decryption
with a sops error — that is intentional (fail fast, not halfway).

Rotation (e.g. recipient added/removed): regenerate the value at its
source (tunnel token: Zero Trust → Networks → Tunnels → `atelier-vps`),
update the sops file, `sops -e -i` is not needed for edits —
`sops ansible/group_vars/all/secrets.sops.yml` opens the decrypted editor —
then converge.

Lost identity (happened 2026-12, recipient rotated): if no local key
matches `.sops.yaml`, converge fails at the tunnel sops lookup. Recover
the value from the VPS (`sudo cat /etc/cloudflared/token` over SSH into a
temp file — never printed), write a fresh `secrets.sops.yml` with only
`cloudflared_token:` encrypted to the current
`~/.config/sops/age/keys.txt` identity (`sops --encrypt --age <pub>`),
update `.sops.yaml`, verify with `sops -d … >/dev/null` and a plain
`ops:check` (token task `ok`, no connector restart), then back up the
current age key in Bitwarden (entry `Atelier Limoun age key`).

Explicit non-goals: no ansible-vault (shared-passphrase distribution
problem). Emergency interim if sops is ever unusable:
`ansible-vault create` with `--ask-vault-pass` (interactive prompt, zero
setup), replaced by sops right after.
### Fallback: OVH rescue mode

If Ansible/SSH is ever unusable (e.g. rescue mode after an SSH or firewall
breakage), reinstall the server from the OVH manager (the imperative
bootstrap script was retired 2026-10 — the Ansible baseline is the single
source of truth), then re-run this whole section: converge, Dokploy
install, tunnel converge.

Then install Dokploy (official, kept manual so the version stays explicit):

```bash
curl -fsSL https://dokploy.com/install.sh | sh
```

## 2. DNS + Cloudflare Tunnel (hides the VPS, no open web ports)

Prerequisite: `atelierlimoun.fr` lives on Cloudflare (free plan) — add the
domain, copy the 2 assigned nameservers into the OVH manager (Domains →
`atelierlimoun.fr` → DNS servers → custom), wait for `Active`. Keep the OVH
zone (with its MX records) intact for a week as rollback. Mail stays at OVH
(MX untouched, always grey-cloud — never proxy mail).

Traffic flow afterwards (Dokploy's official tunnel pattern):

```
visitor ──TLS──▶ Cloudflare edge ──tunnel (outbound 7844)──▶ cloudflared ──http://localhost:80──▶ Traefik ──▶ apps
```

No Let's Encrypt anywhere, no open 80/443 on the VPS (UFW is SSH-only),
no Cloudflare Access in v1 (it conflicts with Dokploy's auth — app logins
are the boundary). Cloudflare SSL/TLS mode → **Full (strict)**.

### Tunnel setup (Cloudflare dashboard, manual)

1. **Zero Trust → Networks → Tunnels → Create tunnel** → `atelier-vps`
   (connector type Cloudflared). Copy the **token** — it is shown once.
2. **Public hostnames** (routes), each → Service URL `http://localhost:80`:

| Hostname | Purpose |
|---|---|
| `atelierlimoun.fr` | site (apex — Cloudflare flattens the CNAME automatically) |
| `www.atelierlimoun.fr` | site alias — edge-redirected to apex by Worker (below), never reaches the tunnel app |
| `cms.atelierlimoun.fr` | Strapi admin (prod) |
| `staging-cms.atelierlimoun.fr` | Strapi admin (staging — own throwaway DB, never prod's) |
| `staging.atelierlimoun.fr` | staging site (tracks `staging`, builds against staging CMS content — nightly prod copy, so it stays representative) |
| `staging-mail.atelierlimoun.fr` | Mailpit UI (staging mail capture — holds contact-form PII, unlinked; protected by Cloudflare Access, allowlist only) |
| `deploy.atelierlimoun.fr` | Dokploy dashboard |

Naming rule (decided 2026-10-19): environment first, service second,
prod gets the bare name (`cms.*`, `staging-cms.*`). No `preview-*` names:
Dokploy's per-PR preview URLs (`preview-<app>-<id>.preview…`) are nested
two levels deep and can never terminate TLS here — see step 3. Per-PR
previews are dropped until/unless that changes; `staging.*` is the review
flow instead.

   Each route auto-creates a proxied (orange) DNS record. Nothing is grey:
   the origin IP never appears in DNS.

**Edge Workers** (Workers & Pages → Workers, routes on this zone — created
2026-12-21; the site's own Astro middleware cannot do either job because
prerendered pages bypass it in the standalone Node adapter):

- `www-apex-redirect` on `www.atelierlimoun.fr/*` — 301 to the apex host,
  path and query preserved (canonical host; the tunnel route above is only
  the DNS carrier).
- `staging-noindex` on `staging.atelierlimoun.fr/*` — adds
  `X-Robots-Tag: noindex, nofollow` to every staging response (prod
  unaffected). Verify: `curl -sI https://staging.atelierlimoun.fr/ | grep -i x-robots-tag`
  prints the header; apex prints none.
- `lang-redirect` on `atelierlimoun.fr/*` — language selection at the edge
  (2026-12-21). Explicit `/en/…` URLs always serve and set the
  `atelier-lang=en` cookie (1 yr); French URLs 307-redirect to the `/en/`
  equivalent (FR↔EN slug pairs mapped in the worker) when the cookie is
  `en`, or when no cookie exists and `Accept-Language` prefers English.
  A `fr` cookie (set by the selector in `Base.astro`) always wins over
  `Accept-Language`. Only known page paths redirect — assets, `/preview`,
  sitemap/robots and unknown paths pass through. Verify:
  `curl -sI -H 'Accept-Language: en' https://atelierlimoun.fr/toiles` →
  `307 location: …/en/paintings`; with `-H 'Cookie: atelier-lang=fr'` → `200`.
3. Nested hostnames (`*.preview.atelierlimoun.fr`) can never terminate TLS on
   this setup — verified 2026-10-19 via `curl` handshake failure. Why: the
   Universal cert covers exactly one wildcard level, and Total TLS
   **excludes tunnel-routed hostnames** (Cloudflare docs) while itself
   requiring the paid add-on. Revisit path if per-PR HTTPS previews are ever
   needed: Advanced Certificate Manager with an explicit `*.preview` entry
   (~$10/mo). Until then: no `preview.*` routes, no preview deployments in
   Dokploy (they'd generate TLS-dead URLs); `staging.*` covers review.

### Connector + firewall (on the VPS, via Ansible)

The tunnel token is managed by Ansible now: it is decrypted from
`ansible/group_vars/all/secrets.sops.yml` on your laptop at converge time
and deployed to the host as `/etc/cloudflared/token` (`0600 root:root`).
No manual paste needed — just converge (tunnel role installs `cloudflared`,
writes the systemd unit, deploys the token, starts the connector; firewall
role then drops 80/443 — safe order, same run):

```bash
mise run ops:check && mise run ops:converge
```

Fallback (no age key, or sops unusable): place the token manually as root
(typed/pasted, never committed, never in shell history — write from a file,
then shred it), and converge skips the sops task:

```bash
install -m 600 /dev/stdin /etc/cloudflared/token <<'EOF'
<paste token>
EOF
```

3. Verify: tunnel shows **Healthy** in the dashboard, `ufw status` allows
   only `22/tcp`, `curl -sI https://cms.atelierlimoun.fr` returns 200
   through Traefik. From outside: `nc -vz 149.202.40.156 80` must fail.

Rollback (each step verified independently): stop cloudflared → reopen
80/443 by temporarily setting `firewall_extra_open_ports: [80, 443]` in
`ansible/group_vars/all/main.yml` and converging (or raw
`ansible-playbook … -e firewall_extra_open_ports=[80,443]`, since npm scripts
don't forward extra args) → origin serves directly again. DNS CNAMEs keep
resolving throughout; only the origin path changes.

### Cloudflare security posture (dashboard, manual — 2026-11-30)

- **Bot Fight Mode is OFF** (Security → Bots). It challenged every automated
  fetch of the CMS API ("Just a moment..." 403s on `npm run build`, both from
  Dokploy and GitHub runners) while browsers passed — invisible in API logs,
  diagnosed via the failing build output. Revisit only with per-request
  exceptions, never by re-enabling it globally.
- **WAF custom ruleset `atelier-limoun CMS API`** (phase
  `http_request_firewall_custom`): Skip managed rules, rate limiting, Super
  Bot Fight, BIC, security level and WAF for
  `(cms|staging-cms).atelierlimoun.fr` + path `/api/*`. Public read APIs only;
  writes still need Strapi auth. Belt-and-braces alongside BFM-off (covers
  rate-limit false positives during build bursts).

## 3. Dokploy (behind the tunnel — no TLS here)

Install Dokploy *before* the tunnel converge (its installer requires ports
80/443/3000 free to listen on — UFW state doesn't matter, listeners do):

```bash
curl -fsSL https://dokploy.com/install.sh | sh
```

::: warning Ubuntu 26.04 caveat (hit 2026-10-18, Dokploy v0.30.8)
The VPS runs Ubuntu 26.04 (resolute). Dokploy v0.30.8's installer pins
Docker CE 28.5.0, which does not exist for resolute (repo minimum is 29.x —
upstream issues Dokploy/dokploy#4501, #5471). The installer fails at
`Failed to initialize Docker Swarm` and leaves holds on the uninstalled
packages. Workaround (why the manual Docker install below is legitimate):
unhold, install Docker 29.x from the official resolute repo the installer
already configured, then re-run the installer (it detects Docker and skips
that step):

```bash
sudo apt-mark unhold docker-ce docker-ce-cli docker-ce-rootless-extras
sudo apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
curl -fsSL https://dokploy.com/install.sh | sudo sh
```

Installed this way on 2026-10-18: Docker 29.9.1 + Dokploy v0.30.8
(dokploy / dokploy-traefik / dokploy-postgres healthy, swarm active).
Re-check the upstream issues before the next fresh install — a fixed
installer makes the workaround unnecessary.
:::

Then, per Dokploy's Cloudflare Tunnel guide: **disable Let's Encrypt** and
leave the **HTTPS toggle OFF** on every app — Cloudflare terminates TLS at
the edge and talks plain HTTP to Traefik on loopback. Turning HTTPS on
anywhere in Dokploy causes redirect loops behind the tunnel.

1. First access is via SSH forward — the dashboard listens on `:3000` but UFW
   blocks it publicly, and `deploy.` returns 404 until step 2 routes it:
   ```bash
   ssh -L 3000:localhost:3000 atelier-limoun   # Host alias from §1
   ```
   then open `http://localhost:3000`, create the admin account, **enable 2FA**.
2. Panel routing is Ansible-owned, not UI-owned: `mise run ops:converge`
   writes Traefik's `dokploy.yml` with `Host(deploy.atelierlimoun.fr)` and
   every converge re-asserts it — so leave **Server Domain empty** in
   Settings → Server (saving a host there makes Dokploy rewrite the file;
   converge would revert it). From then on `https://deploy.atelierlimoun.fr`
   serves the panel through the tunnel. GitHub webhook URLs are pasted
   manually as `https://deploy.atelierlimoun.fr/api/webhook/...`.

::: tip Tunnel login shows "Invalid origin"?
Dokploy's Better Auth only trusts origins from `webServerSettings`
(`http://<serverIp>:3000`, `https://<host>`) plus the owner's
`user.trustedOrigins` array. With Server Domain empty, the tunnel origin is
trusted only via the array: with one owner row present,
`UPDATE "user" SET "trustedOrigins" = ARRAY['https://deploy.atelierlimoun.fr']`
(single-row table at the time — scope the `WHERE` if that ever changes).
Rollback is setting it back to null. Snapshot the DB (`pg_dump --data-only`)
before touching auth state.
:::
**Build location (switched 2026-11-30):** images build in GitHub Actions
(`.github/workflows/build-site.yml`, `build-cms.yml` → public GHCR,
tags `<sha>` plus `:latest` on staging or `:release` on main)
and Dokploy pulls them (Docker provider). Rationale: on-server Nixpacks builds
spiked load (Oct OOM → edge 530s) and pinned a stale Node (22.14 vs the
`>=22.23.4` floor in `site/package.json` engines — Nov staging outage). The Dockerfiles are the new deployer
contract: `site/Dockerfile` (node build → standalone Node serves `dist/server` on 80) and
`cms/Dockerfile` (`strapi build` → `npm start` on 1337). The Dockerfiles carry no Node version: each declares a bare `ARG NODE_VERSION` before its first `FROM`, and the build workflows pass the root `.node-version` value, so images run exactly the Node tested in CI (a CI guard fails on any hardcoded `node:x.y.z` literal). Local image builds must pass it explicitly: `docker build --build-arg NODE_VERSION=$(cat .node-version) site` (likewise `cms`). Runtime env still
lives in Dokploy; `STRAPI_URL` is the only lane-dependent build-arg (baked into the site
image, derived from the branch unless overridden; `REBUILD_ID`/`BUILD_SHA` are cache-bust/announce inputs — see §4). Draft preview secrets
(`PREVIEW_SECRET` on both apps, `STRAPI_PREVIEW_TOKEN` on the site) are
runtime-only and never baked.

CMS runtime image quirks: `tsconfig.json` is copied because `strapi start` resolves distDir from it (without it the config never loads and boot crashes on `db.config.connection`), and `src/`, `config/`, plus the committed generated types in `types/` are copied because `strapi transfer` runs a full TypeScript compile (`compileStrapi`) inside the runtime container — with only `dist/` present it exits `TS18003` (no inputs) before any transfer starts, which silently broke the nightly refresh until the sources were included (the compile simply re-emits the same sources to `dist/`); `email-icons/` lives outside `public/` because the `/app/public` volume mount shadows image files there, so emails could never reach them otherwise; and `npm start`'s `prestart` hook in `cms/package.json` (`mkdir -p public/uploads .tmp`) creates the runtime dirs at container start — the volume shadows the image's own `uploads/`, and `.tmp` (staging SQLite) is not copied into the runtime image. The site image has no equivalent: the standalone server needs no writable dirs beyond what the build produced.

3. **Project → New project** → `atelier-limoun` (default environment), then:

### `postgres` (Databases → Postgres)

Dokploy-managed Postgres, internal Docker network only — never a Traefik
route, never publicly resolvable. Note the service's host/port/name/user/
password (Apps → Environment tab shows them as `DATABASE_*`). Scheduled
backups → S3 destination when one exists (see §6).

### `cms` (Strapi 5, GHCR image)

| Setting | Value |
|---|---|
| Provider | Docker (pull-only) — image `ghcr.io/pierrewagou/atelier-limoun-cms` (built by CI, see `cms/Dockerfile`; start `npm start`) |
| Port | `1337` |
| Domain | `cms.atelierlimoun.fr`, **HTTPS toggle OFF**, no certificate |
| Watch paths | `cms/**` (a `site/`-only push must not rebuild the CMS) |

Env (secrets never committed — `.env.example` holds placeholders only):

| Var | Value |
|---|---|
| `HOST` / `PORT` | `0.0.0.0` / `1337` |
| `DATABASE_CLIENT` | `postgres` |
| `DATABASE_HOST/PORT/NAME/USERNAME/PASSWORD` | from the `postgres` service |
| `DATABASE_URL` (optional override) | single connection URL; when set it takes precedence over the `DATABASE_HOST/PORT/NAME/USERNAME/PASSWORD` vars above (see `cms/config/database.ts`) |
| `APP_KEYS`, `JWT_SECRET` | fresh `openssl rand -hex 16` (APP_KEYS: two comma-separated) |
| `API_TOKEN_SALT`, `ADMIN_JWT_SECRET`, `TRANSFER_TOKEN_SALT` | fresh `openssl rand -hex 16` each |
| `ENCRYPTION_KEY` | fresh random secret (encrypts admin sessions; required since the admin auth rework) |
| `SITE_REBUILD_URL` (+ `SITE_REBUILD_TOKEN`, or `GITHUB_APP_*` — see §4) | GitHub `workflow_dispatch` API URL for `build-site.yml` — see §4 |
| `CLIENT_URL` | frontend opened by the admin Preview button: `https://staging.atelierlimoun.fr` on staging CMS, `https://atelierlimoun.fr` on prod CMS |
| `PREVIEW_SECRET` | shared with the site `PREVIEW_SECRET` — signed into preview URLs (`/preview?url=…&secret=…&status=…`). Unset = Preview button disabled |
| `INDEXNOW_KEY` | push-on-publish key (Bing et al, not Google — prod only, staging stays dormant). Doubles as the `<key>.txt` key-file name served at the site root. Verify live: `curl -s -o /dev/null -w '%{http_code}' https://atelierlimoun.fr/<key>.txt` (from `.env.example`, never committed with a value) |
| `SMTP_HOST/PORT/USER/PASS` (+ optional `SMTP_SECURE`) | relay for contact-form notifications (`MAIL_FROM` sender, `MAIL_TO` override; recipient defaults to the global `contactEmail`). Without SMTP the entries are still saved and the failure is only logged — set this before announcing the form live |

Two traps:

- **Uploads are ephemeral** unless a persistent Dokploy volume is mounted on
  `/app/public` — without it, every redeploy loses media. Mount the volume
  at `public/` itself, never at `public/uploads`: Strapi's transfer restore
  *renames* `uploads/` in place, and Linux refuses to rename a mount point
  (`EBUSY` surfaced as "could not be created inside the public folder").
  `npm start`'s `prestart` hook creates `uploads/` at container start since
  the mount shadows the image's own `public/` dir. Include the volume in backups.
- **`STRAPI_TOKEN` deliberately unset**: bootstrap already grants the public
  role read-only API access on an empty DB (and seeds demo content —
  `cms/src/index.ts`, idempotent, nothing to do by hand). Add a read-only
  token later only if a real need appears.

### `site` (Astro 7 static, GHCR image — standalone Node)

| Setting | Value |
|---|---|
| Provider | Docker (pull-only) — image `ghcr.io/pierrewagou/atelier-limoun-site` (built by CI, see `site/Dockerfile`: `astro build` → standalone Node serves `dist/` on 80, static pages + the single SSR `/preview` draft route) |
| Port | `80` |
| Domains | `atelierlimoun.fr` + `www.atelierlimoun.fr`, **HTTPS OFF** |
| Watch paths | `site/**` |

Env — **build-time** (baked into the image by CI; `STRAPI_URL` is a build-arg
in `build-site.yml`, derived from the branch, and is inert at runtime for the
static pages):

| Var | Value |
|---|---|
| `STRAPI_URL` (build-arg) | `https://cms.atelierlimoun.fr` on prod / `https://staging-cms.atelierlimoun.fr` on staging (public origin; dev fallback `http://localhost:1337` in `site/src/lib/strapi.ts` is for local dev only) |

Env — **runtime, server-side only** (Dokploy app env; never baked into the image):

| Var | Value |
|---|---|
| `PREVIEW_SECRET` | shared with the CMS `PREVIEW_SECRET` — authenticates draft preview URLs (`/preview?url=…&secret=…&status=…`). Missing = preview 404s |
| `STRAPI_PREVIEW_TOKEN` | API token allowed to read drafts (Strapi admin → Settings → API tokens, read on home/global/contact/page/prestation/galerie/testimonial). The `/preview` SSR route reads it at request time |
| Contact form | posts to the CMS itself (`POST <STRAPI_URL>/api/contact/submit`, validated + throttled server-side, stored as `contact-message`, owner notified by email). No third-party endpoint. Verify on staging first: submit once, check the entry in Strapi admin and the owner inbox. |
| Staging indexing | off by default: the `staging-noindex` Cloudflare Worker route (see §2 Edge Workers) sends `X-Robots-Tag: noindex, nofollow` for the staging host only — the same thing Vercel/Netlify do for previews. (Astro middleware cannot cover prerendered pages; `site/src/middleware.ts` remains as defense in depth for SSR routes, and the draft `/preview` route always sends its own header.) Prod responses carry no such header, and `robots.txt` stays crawlable on both hosts (a `Disallow` would stop crawlers from fetching pages, hiding the header and leaving URL-only entries in the index). Verify after deploy: `curl -sI https://staging.atelierlimoun.fr/ \| grep -i x-robots-tag` |
| Redirects | relative: behind the tunnel everything is plain HTTP, so absolute redirects would downgrade https clients to `http://` on every hop (breaks CMS preview iframes, adds a round trip for everyone else). Verify: `curl -sI https://staging.atelierlimoun.fr/contact \| grep -i location` must print a path, not an `http://` URL |

### Review flow: staging, not per-PR previews

Dokploy's native per-PR previews are **off** and stay off: their generated
hostnames (`preview-<app>-<id>.preview…`) are nested two levels deep and can
never terminate TLS here (see §2 step 3 — needs paid ACM, consciously
deferred). Instead:

- **Staging site** (`staging.atelierlimoun.fr`, same image + env as prod plus
  this domain, auto-deploy ON): tracks `staging`, builds against the
  **staging** CMS content (nightly prod copy, so it stays representative).
  Stable URL, always reviewable — push to `staging`,
  CI pushes the image, the deploy hook redeploys, check staging, then merge
  to `main` — prod auto-deploys the same way (rollback = previous Dokploy
  deployment).
- **Staging CMS** (`staging-cms.atelierlimoun.fr`): same `cms` image as
  prod, own throwaway DB (sqlite via env override, or a second postgres
  service — never prod's), so CMS code changes can be reviewed without
  touching real content. New image on push to `staging`, same as prod.
  Mail is captured, never delivered: its SMTP env points at the
  `staging-mailpit` Dokploy app (`axllent/mailpit`, same environment,
  UI at `staging-mail.atelierlimoun.fr`, port 8025) — staging test
  submissions must never reach the real `contactEmail` mailbox. Prod
  SMTP env is unchanged and must stay that way.
- The friend never sees staging; both lanes auto-deploy, so merging to `main`
  ships prod (rollback = previous Dokploy deployment).
- **Schema changes ship in two waves, CMS first.** The CI DAG builds the CMS
  image before the site image, but that only orders the *builds* — the site
  bakes the *live* CMS at build time, so the new content types must be live
  before the site rebuilds against them. Procedure: deploy the CMS, verify
  the new endpoints answer (e.g. `curl .../api/<type>?pagination[limit]=1`),
  then rebuild/redeploy the site. A red site build after a schema change
  almost always means this order was skipped, not that the code is broken.

### Staging content refresh (nightly prod → staging-cms)

The staging CMS stays representative on its own via a Dokploy **Scheduled Job**
(Application job on the `staging-cms` app, cron `0 3 * * *` UTC):

- **Command:** `npm run refresh` (inline npm script in `cms/package.json` — runs `strapi transfer --only content,files` in-process, no port bind: refreshes entities, links and media binaries, and leaves the destination's config — roles, tokens, admin users — intact; the live server picks the new content up with no restart). Locally, `mise run cms:refresh` loads `cms/.env` via the task's `env._.file`, so the token below can live there.
- **Env (Dokploy → staging-cms → Environment, never in git):** `CMS_TRANSFER_TOKEN` (long-lived **pull-only** Transfer token created once in *prod* admin → Transfer tokens; set **only on staging, never on prod** — that scoping is the safeguard against mis-targeted runs).
- **Logs:** each execution lands in the job's log tab in Dokploy. A red run almost always means schema drift (staging auto-deploys `staging`, prod merges are deliberate — transfer validates schemas and fails loudly); promote prod, and the next night goes green on its own.
- **DB precondition:** the job shares the staging DB with the live server. Staging currently runs **SQLite** (`/app/.tmp/data.db`, verified on the container 2026-12-18) — the refresh works against it; only prod has a Dokploy Postgres service. A dedicated staging Postgres would be closer to prod parity if ever needed.

One direction only (prod → staging, never back), media included, friend untouched. The staging *site* rebuilds against that same copy on the next image build.

### Disk cleanup (Docker images)

The VPS disk is small (40 GB) and every CI build pushes a new `:<sha>` image;
tagged images are *not* dangling, so plain prune never reclaims them. On
2026-12-21 the disk hit 99.5% and a `:release` pull failed mid-extraction
(`no space left on device` in containerd overlayfs). Cleanup layers now:

- **Dokploy log cleanup:** enabled, daily 00:00 (Settings → Server).
- **Dokploy Docker cleanup:** enabled toggle (Settings → Server) — sweeps
  dangling images/containers/build cache on Dokploy's schedule.
- **Scheduled Job `Docker cleanup (atelier images + prune)`** (dokploy-server,
  cron `30 3 * * *` Europe/Paris): `docker image prune -f`,
  `docker builder prune -f`, `docker container prune -f`, then deletes old
  `:<sha>` tags of both `ghcr.io/pierrewagou/atelier-limoun-{cms,site}`
  images, keeping `latest`, `release`, and the 3 newest sha tags per repo.
  Run it manually from the job's tab after an emergency fill.

Manual one-off equivalents: Dokploy Settings → **Clean Docker Prune** /
**Clean Docker Builder** (the API call times out client-side at 30 s but the
prune continues server-side — check disk in Server Health afterwards).
Never run `docker volume prune` / `system prune --volumes`: the Postgres
volume must survive. If a deploy pull fails with `no space left on device`,
free space first (above), then redeploy — the image in GHCR is fine.

### Pushing local content out (exceptional, human-only)

The normal flow is prod → down, never up. For rare deliberate moves authored
locally — rehearsing against staging, or migrating to prod:
`mise run cms:push:staging` (rehearsal) or `mise run cms:push:prod`
(exceptional) — inline npm scripts in `cms/package.json` (`push:staging` /
`push:prod`: plain `strapi transfer --to … --to-token …`, no `--force`).
Local-only — not referenced by any Dokploy job, CI, or cron.

- **Env (loaded by the mise task from `cms/.env`, never committed):**
  `PROD_PUSH_TOKEN` / `STAGING_PUSH_TOKEN` (full transfer tokens issued by
  each target CMS admin; the target is chosen by the task name, so a staging
  rehearsal can never touch prod).
- **Strapi asks for confirmation before overwriting** (no `--force`): answer
  deliberately. Preconditions unchanged: current code already deployed on the
  target (transfer validates schemas and fails on drift), local DB holding
  exactly what should go live.
- **Afterwards:** remember the site bakes content at build time — trigger a site
  rebuild for the new content to show.

### GitHub auto-deploy

Both lanes auto-deploy. Pushes to `staging` build images in CI
(`build-site.yml`, `build-cms.yml` → public GHCR, tags `<sha>` + `latest`),
then each workflow curls its staging app's Dokploy deploy hook; pushes to
`main` build the same images with prod CMS content baked in (tags `<sha>` +
`release`) and curl the prod app's hook. The branch selects the target via the
job's GitHub environment (`staging` vs `production`): each environment holds
its own `DOKPLOY_SITE_HOOK` / `DOKPLOY_CMS_HOOK` secrets (copy them from each
app's Deployments tab in Dokploy, otherwise that lane's redeploy is skipped
with a log line, not failed).
Dokploy pulls the image, no build on the VPS. The GitHub app integration
webhook (`.../api/webhook/github/<token>`) stays connected but no longer
triggers Nixpacks builds — provider is `docker` on all four apps: staging
flipped 2026-11-30, prod verified on the Docker provider 2026-12-18.

::: tip No setup wizard? Unknown admin row
If `http://localhost:3000` shows a login page instead of registration on a
fresh install, an admin row already exists (`select count(*) from "user"` —
seen once 2026-10-18 with a `lab-orch@localhost.local` account, origin
never determined; entry was only possible via an SSH forward since `:3000`
was never public). Fix: snapshot first
(`pg_dump -U dokploy -d dokploy --data-only`), then
`DELETE FROM session; DELETE FROM account; DELETE FROM member; DELETE FROM "user";`
via `docker exec` on the postgres container — the next load redirects `/`
→ `/register`. Afterwards, review `journalctl -u ssh` Accepted lines for
unrecognized sessions before re-registering.
:::

## 4. Auto-rebuild after CMS publish or CMS redeploy

Two triggers, same dispatch — both originate in Strapi, so the pipeline is
event-driven instead of polled:

- **Content publish** (chosen 2026-10, versioned in git; subscriber since 2026-12): the central `entry.publish`/create/update eventHub subscriber `subscribePublishRebuild` (`cms/src/index.ts` → `cms/src/api/shared/rebuild.ts`)
  POSTs to `SITE_REBUILD_URL` on every publish except `contact-message` (machine-written).
  Saving a **draft** never rebuilds (the subscriber in `cms/src/index.ts`
  skips entries without `publishedAt`) — Publish alone ships.
- **Fresh CMS code deployed** (2026-12, same mechanism): `announceBuild` in
  `cms/src/index.ts` POSTs once per new image — it compares the baked-in
  `BUILD_SHA` (CI passes `github.sha` as a Docker build-arg) against the last
  announced value in `core_store`, so plain restarts stay silent. Local builds
  have no `BUILD_SHA` and never announce.

Since the 2026-11 GHCR switch that URL is the **GitHub `workflow_dispatch` API** for
`build-site.yml` (not the Dokploy hook — Dokploy no longer builds): the
workflow rebuilds the site image, pushes it, then curls the site app's
Dokploy deploy hook (`DOKPLOY_SITE_HOOK`, a `staging`-environment secret) so
Dokploy pulls. Set
on the `cms` app:

- `SITE_REBUILD_URL` = `https://api.github.com/repos/pierreWagou/atelier-limoun/actions/workflows/build-site.yml/dispatches`
  with body `{"ref":"staging"}` on staging
  (`"ref":"main"` on prod — set `SITE_REBUILD_REF` per CMS accordingly)
- **GitHub App auth** (2026-12): `GITHUB_APP_ID`, `GITHUB_APP_INSTALLATION_ID`,
  `GITHUB_APP_PRIVATE_KEY` (PEM as one line, literal `\n`). The App
  (`Atelier Limoun Rebuild`, personal install, this repo only) holds exactly
  Actions:read/write + Metadata:read, no webhook — dispatches show it as the
  run's actor instead of a human PAT owner. `rebuild.ts` signs a short RS256
  JWT (Node `crypto`, no dep) and caches the 1h installation token.
- `SITE_REBUILD_TOKEN` = fine-grained PAT — **legacy fallback**, used only
  when App auth is unconfigured or fails (rollout safety + old-image rollback).
  Delete the env var once both lanes dispatch as the App, then revoke the PAT.

Checkpoint (verify once at first deploy): the hook's accepted
method/auth/body vs `rebuild.ts`'s POST + optional Bearer — adapt
`rebuild.ts` if they mismatch (CMS-contract rule: keep seed/E2E and the
client in the same change).

Cache-bust contract (added 2026-12, after a prod incident): the dispatch
alone did **not** refresh content — `astro build` bakes the live CMS inside a
Docker layer whose cache key only sees `site/**` + build-args, so with no
code change every rebuild restored the stale layer in seconds (`CACHED`,
identical `:release` image). `site/Dockerfile` therefore takes a
`REBUILD_ID` build-arg (CI passes `github.run_id`) on the build step, so
that step always re-runs while `npm ci`/`COPY` layers stay cached. Any new
build path must pass a per-run `REBUILD_ID` or content publishes will
silently no-op again.

Alternative (UI-only, no env): Strapi admin → Settings → Webhooks → create a
`site-rebuild` webhook, same URL/body, events Create & Update for Page + Gallery.

IndexNow (push, no polling): every publish also POSTs the page URL to `https://api.indexnow.org/IndexNow` with `INDEXNOW_KEY` (`cms/src/api/shared/indexnow.ts`, same lifecycle guard as the rebuild). Staging has no key, so it stays silent; prod notifies Bing/Yandex/Naver/Seznam within minutes. No Google — it doesn't participate, Search Console covers that lane.

## 5. Tagged releases (single lockstep version)

One version for the whole repo — site, CMS, and the schema contract between them ship as one release; `docs/` rides along (its deploy builds from the same tagged commit) but never triggers a bump by itself.

- **Bump on merge**: a push to `main` touching `site/**` or `cms/**` triggers `.github/workflows/bump-tag.yml`, which computes the next tag from paths changed since the last `v*` tag, pushes it annotated, and creates the matching GitHub Release (title = tag, `--generate-notes`). It does not build — it runs in parallel with the branch builds (`build-site.yml`/`build-cms.yml` on `main`, images tagged `:<sha>` + `:release`), which remain the sole builders and deploy prod. The tag is a marker on the deployed commit, not a build trigger. Bump policy (inline in the workflow's *Determine next tag* step):
  - `cms/src`, `cms/config`, `cms/database` changed → **minor** (schema/code risk floor)
  - site-only or dependency-only → **patch**
  - docs/CI/ansible-only → no bump (paths filter + no-deployable check)
  - first release ever (no `v*` tag yet): bumps from `v0.0.0` over the whole tree → `v0.1.0`
- The tag and Release are created with `GITHUB_TOKEN`, which GitHub does not let trigger other workflows — harmless here since nothing downstream consumes the tag and the Release is created in the same job, after the push. Runs are serialized (one bump at a time on `main`); rerunning a completed bump is a no-op (HEAD already carries the latest tag, so no second Release either), and *Run workflow* on `main` repairs a missed bump (tag + Release).
- **Manual major / explicit version**: push an annotated `vMAJOR.0.0` tag on the deployed `main` commit — a marker only, no rebuild (the branch builds already shipped that commit); the next auto-bump derives from it. If you want its Release too, create it by hand (`gh release create vMAJOR.0.0 --generate-notes`) — the workflow won't, since that HEAD already carries a tag. If `bump-tag.yml` already tagged that commit, delete its tag first — the one exception to never-retag.
- **package.json `version` fields are not the release version** (private apps, never published; they intentionally drift). The git tag is the only version; images carry `:<sha>` + moving aliases (`:latest` staging, `:release` prod), so rollback is the previous Dokploy deployment or a redeploy of an older `:sha`.
- Never retag or move a published version — a fix ships as the next patch. Legacy lightweight tags `0.0.1`/`0.0.2` (Oct 2026 setup) predate this scheme and are inert.

## 6. CMS security

`cms.atelierlimoun.fr` is reachable only through the tunnel (no public origin
IP, no open web ports) and protected by the Strapi login. Additionally:

- Strong admin password + **Strapi 2FA** if available,
- No Cloudflare Access in v1 — it conflicts with Dokploy's auth on `deploy.`
  and adds a second login to `cms.` for no current threat; reconsider if
  bot traffic becomes a problem,
- The CMS public permissions only allow **reading** published content (no writes).

## 7. Backups

- Weekly Postgres dump: `docker exec <postgres-container> pg_dump -U <user> <db> | gzip > backup-$(date +%F).sql.gz` (user/db from the Dokploy `postgres` service's env)
- Strapi uploads (`cms/public/uploads`) live on the app's volume — include them in the backup.
- See Dokploy → Settings → Backups (S3-compatible if available).

## Handover (your friend)

1. Go to `cms.atelierlimoun.fr`, log in (account created by you).
2. **Home** for the landing page, **Gallery** to add gallery entries (images via the media library), **Painting** for gallery paintings, **Wedding** + **Papeterie** for the wedding stationery pages, **Service** for the Toiles/Papeterie service pages, **Testimonial** for the guestbook quotes, **Page** for static pages, **Global settings** for site-wide text/logo/links, and **Contact form** / **Message de contact** for the contact form definition and its submissions (French step-by-step: [Guide d'édition](/edit)).
3. Work as **Save** (draft, invisible — no rebuild) → **Preview** (renders the draft, published or not) → **Publish**. Only Publish rebuilds the public site (a few minutes).
