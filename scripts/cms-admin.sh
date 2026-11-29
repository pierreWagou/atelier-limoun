#!/bin/sh
# Ensure the local dev admin + MCP token exist (development only).
# Boots Strapi once so bootstrap creates them, verifies, shuts down.
# Touches no content — safe to run any time.
set -eu
cd "$(dirname "$0")/.."

# Pick up PORT / DATABASE_FILENAME / SEED_* from the gitignored local env file.
if [ -f cms/.env ]; then
  set -a
  # shellcheck disable=SC1091
  . ./cms/.env
  set +a
fi

PORT="${PORT:-1337}"
if curl -sf -m 2 "http://localhost:${PORT}/api/global" >/dev/null 2>&1; then
  echo "A CMS is already running on :${PORT} — stop it first, then re-run." >&2
  exit 1
fi

npm run develop --prefix cms &
ADMIN_PID=$!
cleanup() {
  kill "$ADMIN_PID" 2>/dev/null || true
}
trap cleanup EXIT INT TERM
npx --yes wait-on "http://localhost:${PORT}/admin/init" -t 240000
if curl -sf -m 10 "http://localhost:${PORT}/admin/init" | grep -q '"hasAdmin":true'; then
  echo "Admin ready on :${PORT}"
else
  echo "Admin setup failed: no admin user after boot." >&2
  exit 1
fi
