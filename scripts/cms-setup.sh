#!/bin/sh
# One-token local setup (development only): wipe sqlite, pull production
# content, ensure the dev admin exists. Requires a single env variable:
# CMS_PULL_TOKEN (short-lived transfer token from the source admin panel).
set -eu
cd "$(dirname "$0")/.."

# Pick up PORT / DATABASE_FILENAME from the gitignored local env file.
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
