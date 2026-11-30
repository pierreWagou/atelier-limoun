#!/bin/sh
# Push LOCAL content to a CMS (staging rehearsal or exceptional prod migration).
# Human at a terminal only: no --yes flag exists.
# Reads PUSH_TARGET_URL + PUSH_TOKEN from env (set by scripts/cms-push.sh from
# PROD_PUSH_TOKEN / STAGING_PUSH_TOKEN in cms/.env — never committed, never
# baked into images). Refuses anything but the two known CMS hosts, then asks
# for a typed YES.
set -eu

: "${PUSH_TARGET_URL:?PUSH_TARGET_URL is required (set by scripts/cms-push.sh)}"
: "${PUSH_TOKEN:?PUSH_TOKEN is required (full transfer token issued by the target CMS admin)}"

case "$PUSH_TARGET_URL" in
  *localhost*|*127.0.0.1*)
    echo "Refusing: will not push to a local CMS ($PUSH_TARGET_URL)." >&2
    exit 1
    ;;
  https://staging-cms.atelierlimoun.fr/*|https://cms.atelierlimoun.fr/*) ;;
  *)
    echo "Refusing: unexpected target ($PUSH_TARGET_URL) — staging or prod only." >&2
    exit 1
    ;;
esac

echo 'About to OVERWRITE remote content:'
echo "  from: local CMS ($(pwd))"
echo "  to:   $PUSH_TARGET_URL"
echo 'Preconditions: current code deployed on the target (transfer validates schemas'
echo 'and fails on drift), local DB holds exactly what should go live'
echo '(including any demo entries you have not deleted).'
printf 'Type YES (uppercase) to continue: '
read -r answer
if [ "$answer" != YES ]; then
  echo 'Aborted.' >&2
  exit 1
fi

# shellcheck disable=SC2086
exec strapi transfer --to "$PUSH_TARGET_URL" --to-token "$PUSH_TOKEN" ${PUSH_EXTRA_ARGS:-} --force
