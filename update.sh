#!/usr/bin/env bash
# GTG Workforce: get the latest version. Your data is kept (it lives in ./data, outside the app).
set -euo pipefail
cd "$(dirname "$0")"
git pull --ff-only
docker compose up -d --build
docker image prune -f >/dev/null
echo "Updated to $(git log -1 --format='%h %s')"
