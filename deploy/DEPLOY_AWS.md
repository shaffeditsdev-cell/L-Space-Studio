# Putting L-Space Studio online on AWS (studio.lspace.in)

Everything runs in **AWS Lightsail**, region **Mumbai (ap-south-1)**:

| Piece | What it is | Cost (approx.) |
|---|---|---|
| Server | One Lightsail instance, Ubuntu 24.04, 1 GB RAM. It runs the whole app. | $7 / month |
| Storage | One private Lightsail bucket (Amazon S3) for accounts, studio data, shared designs and bill photos, with version history on. | $1 / month (5 GB) |
| Address | `studio.lspace.in` pointed at the server's static IP. HTTPS certificate is automatic (Caddy). | free |

Keep it to **one** server: the app keeps its data in memory and writes every change to the bucket.
Two servers on the same bucket would overwrite each other.

## 1. AWS account
1. Sign up at aws.amazon.com (needs a card). Turn on MFA for the root user.
2. Billing › Budgets: create a monthly budget alert of $20.

## 2. Storage bucket
1. Lightsail console › **Storage** › Create bucket. Region **Mumbai**, plan **5 GB**, name e.g. `lspace-studio-data`.
2. In the bucket: **Permissions** › Bucket access = **All objects are private**.
3. **Versioning** tab › turn **on** (every save is kept, so a mistake can be rolled back).
4. **Permissions** › **Access keys** › Create access key. Copy the key ID and secret now; they are shown once.

## 3. Server
1. Lightsail › **Instances** › Create instance. Region **Mumbai**, platform **Linux**, blueprint **OS only › Ubuntu 24.04 LTS**, plan **$7 (1 GB)**. Name it `lspace-studio`.
2. **Networking** tab: create and attach a **static IP**. Under IPv4 firewall, add **HTTPS (443)** (HTTP 80 and SSH 22 are there already).
3. Open **Connect using SSH** (browser terminal) and run:
   ```bash
   curl -fsSL https://raw.githubusercontent.com/shaffeditsdev-cell/L-Space-Studio/main/deploy/setup-server.sh | sudo bash
   ```
   It installs Node and Caddy, builds the app and prints a **setup code**. Save the code.
4. Fill in the settings:
   ```bash
   sudo nano /opt/lspace-studio/backend/.env
   ```
   Set `S3_BUCKET` (bucket name), `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` (from step 2.4). Optional: `ANTHROPIC_API_KEY` (AI features), `GOOGLE_CLIENT_ID`. Save with Ctrl+O, Enter, Ctrl+X, then:
   ```bash
   sudo systemctl restart lspace-studio
   curl -s http://127.0.0.1:5000/api/health      # should say "storage":"s3"
   ```

## 4. Address
At the company that manages `lspace.in`'s DNS, add an **A record**: name `studio`, value = the static IP. Within a few minutes
https://studio.lspace.in opens with a valid certificate.

## 5. First sign-in
Open https://studio.lspace.in/studio-login › **Create admin account**, with the setup code from step 3.3.
After that the option disappears. Add team and client logins from People › Logins.

If Google sign-in is used: Google Cloud Console › the OAuth client › Authorized JavaScript origins › add `https://studio.lspace.in`.

## Storage use
Versioning keeps a copy of the data on every save (the app saves a moment after each edit), so the bucket grows over time.
Check the bucket's **Metrics** tab every few months; if it nears 5 GB, delete old versions or move to the next plan.

## Updating later
After changes are pushed to `main`, in the server's SSH terminal:
```bash
sudo bash /opt/lspace-studio/deploy/update.sh
```

## Useful commands
```bash
sudo systemctl status lspace-studio          # is it running
sudo journalctl -u lspace-studio -n 100      # recent log
sudo systemctl restart lspace-studio         # restart
```
