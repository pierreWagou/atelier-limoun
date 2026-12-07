#!/bin/sh
# Push local CMS content to staging (rehearsal) or prod (exceptional).
# Usage: ./scripts/cms-push.sh staging|prod
# Sources cms/.env (gitignored) for the per-target token. Human at a
# terminal only: the cms script asks for a typed YES. Nothing is automated.
set -eu
cd "$(dirname "$0")/.."

TARGET="${1:-${PUSH_TO:-}}"
case "$TARGET" in
  staging|prod) ;;
  *)
    echo "Usage: $0 staging|prod" >&2
    exit 1
    ;;
esac

if [ -f cms/.env ]; then
  set -a
  # shellcheck disable=SC1091
  . ./cms/.env
  set +a
fi

if [ "$TARGET" = staging ]; then
  VAR=STAGING_PUSH_TOKEN
  PUSH_TOKEN="${STAGING_PUSH_TOKEN:-}"
  PUSH_TARGET_URL='https://staging-cms.atelierlimoun.fr/admin'
else
  VAR=PROD_PUSH_TOKEN
  PUSH_TOKEN="${PROD_PUSH_TOKEN:-}"
  PUSH_TARGET_URL='https://cms.atelierlimoun.fr/admin'
fi
if [ -z "${PUSH_TOKEN:-}" ]; then
  echo "$VAR is required: set it in cms/.env (full transfer token issued by the $TARGET CMS admin)." >&2
  exit 1
fi
export PUSH_TOKEN PUSH_TARGET_URL

exec npm run push --prefix cms
