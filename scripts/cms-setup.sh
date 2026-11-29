#!/bin/sh
set -eu
cd "$(dirname "$0")/.."

if [ -f cms/.env ]; then
  set -a
  # shellcheck disable=SC1091
  . ./cms/.env
  set +a
fi

PORT="${PORT:-1337}"
DB="${DATABASE_FILENAME:-.tmp/data.db}"
case "$DB" in /*) ;; *) DB="cms/$DB";; esac
if curl -sf -m 2 "http://localhost:${PORT}/api/global" >/dev/null 2>&1; then
  echo "A CMS is already running on :${PORT} — stop it first, then re-run." >&2
  exit 1
fi

rm -f "$DB"
./scripts/cms-refresh.sh
./scripts/cms-admin.sh
echo "Setup complete in ${DB}"
