#!/usr/bin/env bash
# Print the next lockstep release version (single version for site+cms+docs).
#
# Policy (docs/deploy.md §5): cms code/schema changes bump minor, site-only
# (or dependency-only) changes bump patch, breaking changes are a manual
# major. deployable = files that end up in an image or the docs deploy.
#
# Usage:
#   scripts/release-next.sh              # derive from paths changed since the last v* tag
#   scripts/release-next.sh major        # manual override (breaking/schema removal, launch)
#   scripts/release-next.sh minor|patch  # manual override of the derived bump
#   scripts/release-next.sh v2.0.0       # explicit version (must be newer than the last tag)
#
# Roots: cms/src|cms/config|cms/database -> minor floor. cms deps-only,
# site/** -> patch. Everything else (docs, CI, ansible) -> no release.
set -euo pipefail
cd "$(dirname "$0")/.."

last="$(git tag --list 'v*.*.*' --sort=-v:refname | grep -E '^v[0-9]+\.[0-9]+\.[0-9]+$' | head -n1 || true)"
last="${last:-v0.0.0}"
base="${last#v}"
IFS='.' read -r major minor patch <<<"$base"

bump_next() {
  case "$1" in
    major) echo "v$((major + 1)).0.0" ;;
    minor) echo "v${major}.$((minor + 1)).0" ;;
    patch) echo "v${major}.${minor}.$((patch + 1))" ;;
  esac
}

override="${1:-}"
case "$override" in
  major | minor | patch)
    bump_next "$override"
    exit 0
    ;;
  v*)
    if ! printf '%s' "$override" | grep -Eq '^v(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)$'; then
      echo "error: '$override' is not vMAJOR.MINOR.PATCH" >&2
      exit 1
    fi
    if [ "$(printf '%s\n%s\n' "$last" "$override" | sort -V | tail -n1)" != "$override" ] || [ "$override" = "$last" ]; then
      echo "error: '$override' must be newer than last tag '$last'" >&2
      exit 1
    fi
    echo "$override"
    exit 0
    ;;
  "")
    ;;
  *)
    echo "error: usage: release-next.sh [major|minor|patch|vX.Y.Z]" >&2
    exit 1
    ;;
esac

if [ "$last" = "v0.0.0" ]; then
  changed="$(git ls-files)"
else
  changed="$(git diff --name-only "$last..HEAD")"
fi

cms_code=0
deployable=0
while IFS= read -r file; do
  case "$file" in
    cms/src/* | cms/config/* | cms/database/*) cms_code=1 ;;
  esac
  case "$file" in
    site/* | cms/*) deployable=1 ;;
  esac
done <<<"$changed"

if [ "$deployable" -eq 0 ]; then
  echo "no deployable changes since $last — nothing to release" >&2
  exit 2
fi

if [ "$cms_code" -eq 1 ]; then
  bump_next minor
else
  bump_next patch
fi
