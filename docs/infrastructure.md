# Infrastructure

One VPS, no open web ports, everything else managed. Procedures live in the [ops runbook](/deploy); this page is the map: what exists, why, and how it fits together.

## Topology

```mermaid
graph TD
    V[visitor] --> CF[Cloudflare edge]
    CF --> CD[cloudflared on VPS]
    CD --> T[Traefik]
    T --> S[site static + node /preview]
    T --> C[cms Strapi]
    T --> D[Dokploy panel]
    C --> P[Postgres internal]
```

The VPS origin IP never appears in DNS (all records orange/proxied); mail stays at OVH (MX untouched, grey-cloud). There is no Let's Encrypt anywhere and no open 80/443 — UFW is SSH-only and Cloudflare terminates TLS.

## The VM

OVH VPS, Ubuntu 26.04, ~3.8 GB RAM. Two scars shaped the baseline:

- **Swap (4 GB, swappiness 10).** An OOM-killed on-server build once spiked load, starved the tunnel's QUIC connections (edge 530s), and flapped the swarm service. Swap turns build spikes into slowness instead of kills — if the edge ever 530s again, check `dmesg | grep -i oom` and `free -m` first.
- **Pinned Docker 29.x.** Dokploy's installer pins a Docker CE that doesn't exist for Ubuntu 26.04; the workaround (unhold, install 29.x from the official repo, re-run installer) is in the runbook. Re-check upstream before the next fresh install.

## Ansible baseline

The VPS is code in `ansible/` — re-runnable, reviewable, agentless (SSH + Python only). Two commands cover everything:

```bash
mise run ops:check      # dry-run: shows what WOULD change, changes nothing
mise run ops:converge    # apply (keep the SSH session open, verify a new login works)
```

First converge on a fresh image user needs the `:first` variants (see runbook). Galaxy collections install automatically when missing. The `tunnel` and `autoupdates` roles pin the Cloudflare apt suite to `noble` deliberately (no Cloudflare repo for the host's Ubuntu 26.04 "resolute" yet — revisit on OS upgrade).

| Role (applied in order) | Purpose |
|---|---|
| `base` | Hostname, timezone (`Europe/Paris`), full system upgrade |
| `swap` | 4 GB swapfile, swappiness 10 |
| `users` | Sudo users + SSH keys from `vps_users` (validates key format); `chloe` exists locked until keys arrive |
| `ssh` | Hardening drop-in (`PasswordAuthentication no`, `PermitRootLogin no`), safe restart |
| `tunnel` | Installs `cloudflared`, deploys the token, starts the connector |
| `traefik` | Asserts Dokploy's `dokploy.yml` route for the panel (`deploy.atelierlimoun.fr`); Server Domain stays empty in the UI so Dokploy never rewrites it |
| `firewall` | UFW deny-incoming / allow-outgoing; SSH-only (emergency escape hatch: `firewall_extra_open_ports`) |
| `fail2ban` | sshd jail |
| `autoupdates` | Unattended upgrades, never an automatic reboot (a mid-build reboot is worse than a pending kernel — reboot by hand, check the site after) |

Re-running converge is idempotent: the second run reports zero changes.

## DNS + tunnel

Managed in the Cloudflare dashboard (manual), each route pointing at `http://localhost:80`:

| Hostname | Purpose |
|---|---|
| `atelierlimoun.fr` + `www` | site (apex flattened by Cloudflare) |
| `cms.atelierlimoun.fr` | Strapi admin (prod) |
| `staging-cms.atelierlimoun.fr` | Strapi admin (staging, own throwaway DB) |
| `staging.atelierlimoun.fr` | staging site |
| `staging-mail.atelierlimoun.fr` | Mailpit UI (staging mail capture; Cloudflare Access-protected, allowlist only) |
| `deploy.atelierlimoun.fr` | Dokploy dashboard |

Three edge **Workers** run on this zone (details in the [runbook](/deploy) §2): `www-apex-redirect` (301 www → apex), `staging-noindex` (`X-Robots-Tag` on staging), and `lang-redirect` (cookie/`Accept-Language`-driven `/en/` redirects).

Per-PR preview hostnames (`*.preview.*`) are deliberately absent: nested two levels deep, they can never terminate TLS here (Universal cert covers one wildcard level; Total TLS excludes tunnel-routed hostnames). `staging.*` is the review lane instead.

Security posture notes (dashboard, manual): Bot Fight Mode is **OFF** (it 403'd CMS API builds); a WAF custom ruleset skips managed rules/rate limiting for `(cms|staging-cms).…` + `/api/*` (public-read APIs only).

## Access: SSH, not passwords

- Dedicated ed25519 keypairs (`atelier-limoun` for `wagou`, `atelier-limoun-ubuntu` for break-glass `ubuntu`), pinned per-host in `~/.ssh/config` (also avoids the multi-key `MaxAuthTries` trap). Backed up in Bitwarden.
- Users: `wagou` (daily), `ubuntu` (break-glass image user, kept managed), `chloe` (own keypair, break-glass sudo only). All sudo; day-to-day work on the CMS never needs SSH.
- Rollout is two converges (add key → converge → verify → remove old) so a bad key can never lock anyone out. Worst case: OVH rescue mode.

## Secrets model

| Secret class | Lives in | Notes |
|---|---|---|
| Host-level (tunnel token; later: backup passphrase, SMTP relay, CF API token) | `ansible/group_vars/all/secrets.sops.yml`, encrypted with **sops + age** | Recipients in `.sops.yaml`; agent key at `~/.config/sops/age/keys.txt`, backed up in Bitwarden. Converge decrypts on the laptop, deploys with `0600`. `no_log` everywhere. |
| App runtime (Strapi keys, `DATABASE_*`, `SITE_REBUILD_*`, SMTP) | Dokploy app env UI | Never in git; `.env.example` files hold placeholders only. |
| Local dev | gitignored `.env` per app + root `.env` via mise | `gitleaks` blocks secret-like strings at commit; no allowlist entries for real secrets. |

Adding a contributor = their age public key into `.sops.yaml`, re-encrypt, converge; revoking an SSH user = removing the key line + converge.

## Data and backups

- Postgres is Dokploy-managed, internal-network only, never Traefik-routed. Include it in backups.
- Strapi uploads are **ephemeral** unless a persistent volume is mounted on `/app/public` (mounted at `public/` itself, never `public/uploads` — transfer restore renames `uploads/` in place and Linux refuses to rename a mount point). Include the volume in backups.
- Weekly `pg_dump` + Dokploy S3 destination when one exists.

## Monitoring and logs

No dedicated monitoring stack: Dokploy app/job logs, CMS `announceBuild`/rebuild trigger lines in Strapi logs, GitHub Actions run history per lane, and the nightly staging-refresh job log. Known failure signatures (OOM → edge 530s, schema drift → red refresh job, skipped rebuild order → red site build) are documented in the [runbook](/deploy).
