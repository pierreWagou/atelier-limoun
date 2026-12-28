#!/bin/sh

set -eu
mkdir -p /app/public/uploads /app/.tmp
exec "$@"
