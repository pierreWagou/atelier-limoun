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

: "${CMS_TRANSFER_TOKEN:?CMS_TRANSFER_TOKEN is required (transfer token from the PROD admin with push rights — same variable the refresh flows use)}"
TO="${CMS_REFRESH_FROM:-https://cms.atelierlimoun.fr/admin}"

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
echo 'The transfer token must have push rights on prod.'
printf 'Type YES (uppercase) to continue: '
read -r answer
if [ "$answer" != YES ]; then
  echo 'Aborted.' >&2
  exit 1
fi

# shellcheck disable=SC2086
exec strapi transfer --to "$TO" --to-token "$CMS_TRANSFER_TOKEN" ${CMS_REFRESH_EXTRA_ARGS:-} --force
