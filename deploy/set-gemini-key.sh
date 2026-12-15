#!/usr/bin/env bash
# Turns on the free AI (Google Gemini) for "Scan a bill", quotation import and spelling.
# Run on the server:  sudo bash /opt/lspace-studio/deploy/set-gemini-key.sh
# It asks for the key (hidden), checks it with Google, saves it in backend/.env and restarts the app.
set -euo pipefail
ENV=/opt/lspace-studio/backend/.env
read -rsp "Paste the Gemini key here (it stays hidden), then press Enter: " KEY; echo
KEY=$(printf %s "$KEY" | tr -d '[:space:]')
[ -n "$KEY" ] || { echo "No key was pasted. Run the line again."; exit 1; }
code=$(curl -s -o /tmp/gk.json -w '%{http_code}' -H "x-goog-api-key: $KEY" "https://generativelanguage.googleapis.com/v1beta/models?pageSize=1" || true)
if [ "$code" != 200 ]; then
  echo "Google did not accept this key (code $code):"; grep -m1 '"message"' /tmp/gk.json || true; rm -f /tmp/gk.json
  echo "Nothing was changed. Copy the key again from aistudio.google.com and run the line again."; exit 1
fi
rm -f /tmp/gk.json
MODEL=$(grep -m1 '^GEMINI_MODEL=' "$ENV" | cut -d= -f2- || true); MODEL=${MODEL:-gemini-2.5-flash}
mcode=$(curl -s -o /dev/null -w '%{http_code}' -H "x-goog-api-key: $KEY" "https://generativelanguage.googleapis.com/v1beta/models/$MODEL" || true)
[ "$mcode" = 200 ] || echo "Note: the key works, but model $MODEL was not found (code $mcode). Tell Claude."
sed -i '/^GEMINI_API_KEY=/d' "$ENV"
[ -z "$(tail -c1 "$ENV")" ] || echo >> "$ENV"
printf 'GEMINI_API_KEY=%s\n' "$KEY" >> "$ENV"
systemctl restart lspace-studio; sleep 3
curl -fsS http://127.0.0.1:5000/api/health > /dev/null && echo "DONE: the key works and is saved. Refresh the studio and try Scan a bill."
