#!/bin/sh
# Ensure runtime-writable dirs exist at container start. The persistent volume
# mounted at /app/public shadows the image's public/ dir (a build-time mkdir
# would be hidden by the mount), so uploads/ must be created here — otherwise
# Strapi refuses to boot and transfers cannot back up assets.
set -eu
mkdir -p /app/public/uploads /app/.tmp
exec "$@"
