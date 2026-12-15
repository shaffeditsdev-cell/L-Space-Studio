#!/usr/bin/env bash
# Turns on the free AI (Google Gemini) for "Scan a bill", quotation import and spelling.
# Run on the server:  sudo bash /opt/lspace-studio/deploy/set-gemini-key.sh
# It asks for the key (hidden), checks it with Google, saves it in backend/.env and restarts the app.
set -euo pipefail
ENV=/opt/lspace-studio/backend/.env
read -rsp "Paste the Gemini key here (it stays hidden), then press Enter: " KEY; echo
KEY=$(printf %s "$KEY" | tr -d '[:space:]')
[ -n "$KEY" ] || { echo "No key was pasted. Run the line again."; exit 1; }
MODEL=$(grep -m1 '^GEMINI_MODEL=' "$ENV" | cut -d= -f2- || true); MODEL=${MODEL:-gemini-2.5-flash}
# A real (tiny) request: some keys can list models but are refused the free tier when they ask for an answer.
code=$(curl -s -o /tmp/gk.json -w '%{http_code}' -H "x-goog-api-key: $KEY" -H 'content-type: application/json' \
  -d '{"contents":[{"parts":[{"text":"Reply with: ok"}]}],"generationConfig":{"maxOutputTokens":200}}' \
  "https://generativelanguage.googleapis.com/v1beta/models/$MODEL:generateContent" || true)
if [ "$code" != 200 ]; then
  echo "Google did not accept this key (code $code):"; grep -m1 '"message"' /tmp/gk.json || true; rm -f /tmp/gk.json
  echo "Nothing was changed. If it mentions billing or the free tier: turn on billing in AI Studio, or make the key with another Google account."; exit 1
fi
rm -f /tmp/gk.json
sed -i '/^GEMINI_API_KEY=/d' "$ENV"
[ -z "$(tail -c1 "$ENV")" ] || echo >> "$ENV"
printf 'GEMINI_API_KEY=%s\n' "$KEY" >> "$ENV"
systemctl restart lspace-studio; sleep 3
curl -fsS http://127.0.0.1:5000/api/health > /dev/null && echo "DONE: the key works and is saved. Refresh the studio and try Scan a bill."
