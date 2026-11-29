#!/bin/sh
# Sync this CMS from production (Dokploy Scheduled Job on staging-cms only).
# Reads config from env (Dokploy env vars). Refuses to run unless
# SYNC_ENABLED=true, so it can never wipe prod even if mis-targeted.
set -eu

if [ "${SYNC_ENABLED:-}" != true ]; then
  echo 'Refusing: set SYNC_ENABLED=true (staging CMS only)' >&2
  exit 1
fi

: "${CMS_PULL_TOKEN:?CMS_PULL_TOKEN is required (long-lived pull-only transfer token from prod)}"
FROM="${CMS_PULL_FROM:-https://cms.atelierlimoun.fr/admin}"

# Never seed demo content into a synced DB.
export SEED_DEMO=false

# shellcheck disable=SC2086
exec strapi transfer --from "$FROM" --from-token "$CMS_PULL_TOKEN" ${CMS_PULL_EXTRA_ARGS:-} --force
