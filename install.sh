#!/usr/bin/env bash
# GTG Workforce: first install on a fresh Ubuntu VPS. Run from the repo folder: sudo bash install.sh
set -euo pipefail
cd "$(dirname "$0")"
if ! command -v docker >/dev/null 2>&1; then echo "Installing Docker…"; curl -fsSL https://get.docker.com | sh; fi
if [ ! -f .env ]; then
  read -rp "Domain for the app (for example app.gtglobaleng.com): " DOMAIN
  CODE=$(tr -dc 'A-Za-z0-9' </dev/urandom | head -c 16 || true)
  printf 'DOMAIN=%s\nGTG_SETUP_CODE=%s\nADMIN_IPS=127.0.0.1/32\n' "$DOMAIN" "$CODE" > .env
  chmod 600 .env
fi
set -a; . ./.env; set +a
mkdir -p data
if command -v ufw >/dev/null 2>&1 && ufw status | grep -q active; then ufw allow 80/tcp; ufw allow 443/tcp; fi
docker compose up -d --build
echo
echo "Done. Open https://$DOMAIN"
echo "Create the owner account there with this setup code: $GTG_SETUP_CODE"
