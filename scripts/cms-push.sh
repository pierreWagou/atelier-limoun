#!/bin/sh
set -eu
cd "$(dirname "$0")/.."

if [ -f cms/.env ]; then
  set -a
  # shellcheck disable=SC1091
  . ./cms/.env
  set +a
fi

# PUSH_TO_PROD=true must come from your shell (explicit opt-in per run);
# the script itself then asks for a typed YES. Nothing is automated.
exec npm run push-to-prod --prefix cms
