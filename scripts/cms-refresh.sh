#!/bin/sh
# Refresh local content in place (development only): transfer from the source
# CMS without wiping first. Token and source come from cms/.env (gitignored).
set -eu
cd "$(dirname "$0")/.."

# Pick up CMS_PULL_TOKEN / CMS_PULL_FROM from the gitignored local env file.
if [ -f cms/.env ]; then
  set -a
  # shellcheck disable=SC1091
  . ./cms/.env
  set +a
fi

FROM="${CMS_PULL_FROM:-https://cms.atelierlimoun.fr/admin}"
if [ -z "${CMS_PULL_TOKEN:-}" ]; then
  echo "CMS_PULL_TOKEN is required: set it in cms/.env (transfer token from the source admin panel)." >&2
  exit 1
fi

# Keep the automatic demo seed out of the way: the transferred copy is the content.
export SEED_DEMO=false
# shellcheck disable=SC2086
npm run transfer --prefix cms -- --from "$FROM" --from-token "$CMS_PULL_TOKEN" ${CMS_PULL_EXTRA_ARGS:-}
