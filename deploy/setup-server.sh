#!/usr/bin/env bash
# One-time setup of a fresh Ubuntu 24.04 server (AWS Lightsail) for L-Space Studio.
# Run as the default user:  curl -fsSL https://raw.githubusercontent.com/shaffeditsdev-cell/L-Space-Studio/main/deploy/setup-server.sh | sudo bash
# Afterwards: fill in /opt/lspace-studio/backend/.env, then run  sudo systemctl restart lspace-studio
set -euo pipefail
REPO="${REPO:-https://github.com/shaffeditsdev-cell/L-Space-Studio.git}"
BRANCH="${BRANCH:-main}"
APP=/opt/lspace-studio

apt-get update -y
apt-get install -y ca-certificates curl gnupg git debian-keyring debian-archive-keyring apt-transport-https

# Node.js 22 LTS
if ! command -v node >/dev/null || [ "$(node -p 'process.versions.node.split(".")[0]')" -lt 20 ]; then
  curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
  apt-get install -y nodejs
fi

# Caddy (HTTPS reverse proxy)
if ! command -v caddy >/dev/null; then
  curl -1sLf https://dl.cloudsmith.io/public/caddy/stable/gpg.key | gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
  curl -1sLf https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt > /etc/apt/sources.list.d/caddy-stable.list
  apt-get update -y && apt-get install -y caddy
fi

# 2 GB swap so the frontend build does not run out of memory on a small server
if ! swapon --show | grep -q /swapfile; then
  fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile
  grep -q /swapfile /etc/fstab || echo "/swapfile none swap sw 0 0" >> /etc/fstab
fi

git config --global --add safe.directory "$APP"
id lspace >/dev/null 2>&1 || useradd --system --home "$APP" --shell /usr/sbin/nologin lspace
if [ -d "$APP/.git" ]; then git -C "$APP" fetch -q origin && git -C "$APP" checkout -q "$BRANCH" && git -C "$APP" reset -q --hard "origin/$BRANCH"
else git clone -q -b "$BRANCH" "$REPO" "$APP"; fi

cd "$APP/frontend" && npm ci --no-audit --no-fund && npm run build
cd "$APP/backend" && npm ci --omit=dev --no-audit --no-fund

if [ ! -f "$APP/backend/.env" ]; then
  TOKEN=$(openssl rand -hex 12)
  cat > "$APP/backend/.env" <<ENV
NODE_ENV=production
PORT=5000
TRUST_PROXY=loopback
CORS_ORIGIN=https://studio.lspace.in
# Code needed to create the admin account on first visit. Keep it private.
SETUP_TOKEN=$TOKEN
S3_BUCKET=
AWS_REGION=ap-south-1
AWS_ACCESS_KEY_ID=
AWS_SECRET_ACCESS_KEY=
ANTHROPIC_API_KEY=
GEMINI_API_KEY=
GOOGLE_CLIENT_ID=
ENV
  echo "Created $APP/backend/.env  (setup code: $TOKEN)"
fi
chown -R lspace:lspace "$APP"
chmod 600 "$APP/backend/.env"

cp "$APP/deploy/lspace-studio.service" /etc/systemd/system/lspace-studio.service
cp "$APP/deploy/Caddyfile" /etc/caddy/Caddyfile
systemctl daemon-reload
systemctl enable lspace-studio caddy
systemctl restart caddy
if grep -q '^S3_BUCKET=.\+' "$APP/backend/.env"; then systemctl restart lspace-studio; else echo "Fill in S3_BUCKET and the AWS keys in $APP/backend/.env, then: sudo systemctl restart lspace-studio"; fi
echo "Done."
