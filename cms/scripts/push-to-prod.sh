#!/bin/sh
# Push LOCAL content to PRODUCTION (exceptional operation — normal flow is
# prod → down, never up). Human at a terminal only: no --yes flag exists.
# Reads config from env (cms/.env, never committed). Refuses to run unless
# PUSH_TO_PROD=true, and aborts unless the target is production.
set -eu

if [ "${PUSH_TO_PROD:-}" != true ]; then
  echo 'Refusing: set PUSH_TO_PROD=true to push local content to production.' >&2
  exit 1
fi

: "${PROD_PUSH_TOKEN:?PROD_PUSH_TOKEN is required (full transfer token from PROD admin — create for the push, revoke right after)}"
TO="${PROD_PUSH_TO:-https://cms.atelierlimoun.fr/admin}"

case "$TO" in
  *localhost*|*127.0.0.1*|*staging-cms*)
    echo "Refusing: target looks like a non-prod CMS ($TO) — push is prod-only." >&2
    exit 1
    ;;
  *cms.atelierlimoun.fr*) ;;
  *)
    echo "Refusing: unexpected target ($TO) — push is prod-only." >&2
    exit 1
    ;;
esac

echo 'About to OVERWRITE PRODUCTION content:'
echo "  from: local CMS ($(pwd))"
echo "  to:   $TO"
echo 'Preconditions: current code deployed to prod (transfer validates schemas'
echo 'and fails on drift), local DB holds exactly what should go live'
echo '(including any demo entries you have not deleted).'
echo 'The prod transfer token must have push rights (NOT the pull-only one).'
printf 'Type YES (uppercase) to continue: '
read -r answer
if [ "$answer" != YES ]; then
  echo 'Aborted.' >&2
  exit 1
fi

# shellcheck disable=SC2086
exec strapi transfer --to "$TO" --to-token "$PROD_PUSH_TOKEN" ${PROD_PUSH_EXTRA_ARGS:-} --force
