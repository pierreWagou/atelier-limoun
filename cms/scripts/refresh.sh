#!/bin/sh
# Refresh this CMS from production (Dokploy Scheduled Job on staging-cms only).
# Reads config from env (Dokploy env vars). Refuses to run unless
# REFRESH_ENABLED=true, so it can never wipe prod even if mis-targeted.
set -eu

if [ "${REFRESH_ENABLED:-}" != true ]; then
  echo 'Refusing: set REFRESH_ENABLED=true (staging CMS only)' >&2
  exit 1
fi

: "${CMS_TRANSFER_TOKEN:?CMS_TRANSFER_TOKEN is required (long-lived pull-only transfer token from prod)}"
FROM="${CMS_REFRESH_FROM:-https://cms.atelierlimoun.fr/admin}"

# Never seed demo content into a refreshed DB.
export SEED_DEMO=false

# shellcheck disable=SC2086
exec strapi transfer --from "$FROM" --from-token "$CMS_TRANSFER_TOKEN" --only content,files ${CMS_REFRESH_EXTRA_ARGS:-} --force
