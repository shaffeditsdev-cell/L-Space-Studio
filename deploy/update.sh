#!/usr/bin/env bash
# Pull the latest main and restart. Run on the server:  sudo bash /opt/lspace-studio/deploy/update.sh
set -euo pipefail
APP=/opt/lspace-studio
git config --global --add safe.directory "$APP"
git -C "$APP" fetch -q origin && git -C "$APP" reset -q --hard origin/main
cd "$APP/frontend" && npm ci --no-audit --no-fund && npm run build
cd "$APP/backend" && npm ci --omit=dev --no-audit --no-fund
chown -R lspace:lspace "$APP"
systemctl daemon-reload && systemctl restart lspace-studio
sleep 2 && curl -fsS http://127.0.0.1:5000/api/health && echo
