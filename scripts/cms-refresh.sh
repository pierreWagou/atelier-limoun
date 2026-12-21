#!/bin/sh
set -eu
cd "$(dirname "$0")/.."

if [ -f cms/.env ]; then
  set -a
  # shellcheck disable=SC1091
  . ./cms/.env
  set +a
fi

FROM="${CMS_REFRESH_FROM:-https://cms.atelierlimoun.fr/admin}"
if [ -z "${CMS_TRANSFER_TOKEN:-}" ]; then
  echo "CMS_TRANSFER_TOKEN is required: set it in cms/.env (transfer token from the source admin panel)." >&2
  exit 1
fi

# Keep the automatic demo seed out of the way: the transferred copy is the content.
export SEED_DEMO=false
# Content+files only (same scope as the Dokploy refresh in cms/scripts/refresh.sh);
# --force is deliberately omitted here — the local run keeps strapi's interactive
# confirmation while the scheduled Dokploy job passes --force.
# shellcheck disable=SC2086
npm run transfer --prefix cms -- --from "$FROM" --from-token "$CMS_TRANSFER_TOKEN" --only content,files ${CMS_REFRESH_EXTRA_ARGS:-}
