# L-Space Studio: React + Node

This is the migrated version of `LSPACE-Studio/index.html`. The original file has not been changed.

The UI, styles, data and features match the original single-file prototype. What changed:

- The frontend is **React 18 + Vite + React Router**.
- Sign-in, the studio data, AI features and photo storage run on a **Node + Express** API.
- Admin, team and clients each have their own sign-in and see only what their role allows.
- The AI key stays on the server.

## Run it

You need Node 18 or newer.

```powershell
cd lspace-studio-react\backend
npm install
copy .env.example .env
npm run dev
```

```powershell
cd lspace-studio-react\frontend
npm install
npm run dev
```

Then open http://localhost:5173/studio-login. On a fresh install it shows **Create admin account**: fill it in once and you are signed in as the admin. After that the option disappears, and team logins are added by the admin in People › Logins. (You can also run `npm run create-admin` in `backend` instead.) On a public server, set `SETUP_TOKEN` in `.env` first, so the form also asks for that code and nobody else can claim the admin account. Vite forwards `/api` and `/uploads` to the API on port 5000.

The first time the admin signs in, any data the old app saved in that browser (`localStorage`) is uploaded to the server. If there is none, the sample data is used. After that the server holds the only copy, so back up `backend/data/`.

If you forget the admin password, run `npm run create-admin -- --reset`.

### Storing data in Supabase (optional)

By default everything is kept on this machine in `backend/data` and `backend/uploads`. To keep it in Supabase instead (Postgres for accounts and studio data, private Storage buckets for shared designs and bill photos):

1. In your Supabase project, open **SQL Editor**, paste `backend/supabase/schema.sql` and click **Run**. This creates one table, `lspace_documents`, with row-level security on and no policies, so the publishable key cannot read it.
2. In `backend/.env`, set `SUPABASE_URL` and `SUPABASE_SECRET_KEY`. Get the secret key from Project Settings › API Keys › Secret keys (it starts with `sb_secret_`). Keep it out of frontend code and git.
3. Restart the backend. It creates the `shared` and `uploads` buckets. On the first start with an empty table, it copies this machine's existing data and files to Supabase, leaving the local copies in place. `GET /api/health` shows `"storage": "supabase"`.

Sign-in, roles and sharing work the same either way. The browser never talks to Supabase; only the backend does. Run one backend instance per Supabase project, because it keeps the data in memory and writes changes through.

### Storing data in Amazon S3 and hosting on AWS (optional)

Set `S3_BUCKET` (plus `AWS_REGION`, default `ap-south-1`, and credentials) in `backend/.env` and the backend keeps accounts, studio data and files in that private bucket: `docs/` for data, `shared/` and `uploads/` for files. `S3_BUCKET` takes priority over the Supabase settings. Turn on bucket versioning for history. Like Supabase mode, run one backend instance per bucket. The full step-by-step setup on AWS Lightsail (server, bucket, HTTPS at studio.lspace.in) is in `deploy/DEPLOY_AWS.md`.

### Sign in with Google for clients (optional)

1. In Google Cloud Console, go to **APIs & Services › Credentials › Create credentials › OAuth client ID**, application type **Web application**.
2. Under **Authorized JavaScript origins** add `http://localhost:5173` (and your real site address later, e.g. `https://studio.example.com`). No redirect URI is needed.
3. Put the client ID in `backend/.env` as `GOOGLE_CLIENT_ID=...apps.googleusercontent.com` and restart the backend. The client ID is not secret.

A **Continue with Google** button then appears on `/client` only. Staff always sign in with a password at `/studio-login`; a staff email is refused through Google. The backend verifies each Google ID token (signature, expiry, issuer, issued for this client ID, verified email). A new Google user gets a client account with nothing shared, the same as **Create account**. A Google account whose verified email matches an existing client account is connected to it. Google-only accounts have no password until the client sets one from the header.

### Turning on the AI features (optional)

AI powers three features: reading bill photos, importing old quotations, and "Fix spelling". To turn them on, give the backend credentials:

```powershell
ant auth login   # or set ANTHROPIC_API_KEY in backend\.env
```

Then restart the backend. Without credentials, everything else still works. Those three features tell the user to type the details instead, which is what the original did when AI was unavailable.

### Production build

```powershell
cd lspace-studio-react\frontend; npm run build
cd ..\backend; $env:NODE_ENV="production"; npm start
```

When `frontend/dist` exists, the API also serves the app on http://localhost:5000. Serve it over HTTPS in production: with `NODE_ENV=production` the sign-in cookie is marked `Secure`. Behind a reverse proxy, also set `TRUST_PROXY=1`.

## Sign-in and roles

| Who | Signs in at | Sees |
|---|---|---|
| Admin (one) | `/studio-login` | The full studio app, plus **People › Logins** to manage team and client logins |
| Team (up to 3) | `/studio-login` | Only the projects they are assigned to (Project › Access) or have a task on: tasks, work schedule and site diary. No money, leads or billing. They can tick their own tasks and add diary notes |
| Client | `/client` (or **Create account** there) | A client version of the studio dashboard (same look, dock and cards) at `/client/dashboard`: Home, Projects, Designs, Billing, Updates, Schedule. It starts empty and shows only what the admin shares with that account |

- `/studio-login` is not linked from anywhere. A signed-in client who opens it gets a plain 404. Staff who open `/client` are sent to their workspace. Signed-out visitors to studio pages are sent to the client sign-in.
- Clients can create their own account on `/client` and sign in straight away. Their dashboard shows empty states ("No projects shared yet", "No invoices available"...) until the admin shares something.
- **People › Sharing** (admin): pick a client, share projects, and switch each category on or off per project: project progress, designs and files, quotation, invoice, payment information, updates and announcements, tasks, work schedule. A newly shared project starts with every category hidden. Changes are saved on the server and appear on the client's devices within about 20 seconds. Unsharing removes the item from their dashboard. You can also attach PDFs and images to a project and post announcements to one client, either general or about one project (shown when that project's Updates are on). Clients can only read; they cannot change anything.
- The admin creates team logins (picked from People › Team, which is how tasks are matched to them) and client logins (linked to one or more projects), and gives each person a starting password privately. Anyone can change their own password from the header.
- Site diary: an update added on a project page can be marked **Client sees**. It appears on the dashboard of clients who have that project's Updates switched on. Conversation notes from the lead page, and diary notes written before this change, stay internal until shared.
- Designs: **Share with client** on a presentation uploads its PDF to that project. Clients see it when Designs and files is on for them. **Stop sharing** removes it.

### PDF documents

Each section has a **Documents** box with an **Upload PDF** button. You can pick several PDFs at once or drop them on the box, up to 50 MB each. Every file shows its name, type, upload date and size, with **Preview** (pages drawn in the app, which also works on phones), **Download** and **Delete**.

| Section | Where | Filed under |
|---|---|---|
| Leads | Lead page, "Client brief and enquiry documents" | the lead |
| Projects | Project page, "Documents": every PDF of the project, from all sections | the project |
| Designs | Designs list (general) and each presentation | the presentation and its project |
| Schedule | Schedule page: pick "Meeting" or one of the works | the project |
| Billing | Quotation and invoice editor: invoice, quotation, receipt | the project |
| Money | Money page; can be linked to a project | the project, or "General or office" |
| People | Team and Vendors: **Documents** on each person | the person |

- Documents are admin only. A document linked to a project can be marked **Client can see this**. The client then sees it under "Designs and files", but only while the matching switch is on for them in People › Sharing: Designs and files (lead, project and design PDFs), Work schedule, Quotation, Invoice, or Payment information (receipts and Money). People documents are never shown to clients.
- The PDFs are kept in the same storage as everything else: `backend/data/documents/` with the list in `backend/data/documents.json`, or the `documents/` prefix in S3, or a private `documents` bucket in Supabase. They are there after a refresh and on any device. Only real PDFs are accepted: the file's first bytes are checked.

### Security

- Every `/api` route checks the session and the role on the server (`backend/middleware/auth.js`). Hiding screens in the frontend is only for convenience.
- Passwords are hashed with scrypt and a per-password salt, minimum 8 characters. A wrong email and a wrong password get the same answer in the same time, and repeated failures are rate limited.
- Sessions use a random 256-bit token in an `HttpOnly`, `SameSite=Strict` cookie (`Secure` in production). The server stores only its SHA-256 hash. Sessions last 12 hours for staff and 7 days for clients, and end at once when the password changes or the account is disabled or removed.
- There are separate sign-in endpoints: `/api/auth/staff/login` accepts only admin and team accounts, and `/api/auth/client/login` accepts only client accounts.
- Data isolation: the team and client APIs return views the server builds from that account's own projects. For clients, each category is added only when its switch is on for that client and project; anything hidden is never sent. Clients never receive internal fields such as costs, vendor bills, measurements, quotation history, private notes or other clients' data. Shared files are stored outside any public folder and served only to clients whose project and Designs switch allow it. Bill photos (`/uploads`) are staff only.
- Writes must come from the app's own origin (a CSRF check on top of `SameSite`).

## Structure

```
frontend/
  index.html               fonts, favicon, #root
  vite.config.js           dev proxy to the API
  src/
    main.jsx, App.jsx      start-up and routing by role (each area is loaded separately)
    AdminApp.jsx           the full studio app for the admin
    styles/app.css         the original CSS, unchanged
    styles/portal.css      sign-in pages, team and client dashboards (same tokens and theme)
    assets/logo.png        the original embedded logo
    store/db.js            data store (same shape as the original "ls3" + "ls-decks")
    store/sync.js          saves the admin's data to the server and merges team changes
    store/actions.jsx      shared actions and "add" forms
    lib/auth.js            current user, sign in and out, API requests
    lib/                   logic ported from the original: quotes, catalogue, icons, schedule maths,
                           quotation/deck PDF builders, design images (IndexedDB "lspace")
    components/            layout, dock, bottom sheet, toast, account controls, fields, date wheel picker, voice bar
    pages/                 Home, Leads, Projects, Designs, Schedule, Billing (+ item library), Money, People,
                           Logins, Login (sign-in pages), NotFound
    pages/team/            team workspace
    pages/client/          client dashboard
backend/
  server.js                Express app
  routes/, controllers/    auth, studio, team, client, admin, ai, uploads
  middleware/auth.js       sessions, role checks, CSRF check, login rate limit
  middleware/              also input checks and JSON errors
  lib/                     users, passwords (scrypt), sessions, studio data and per-role views, shared designs
  scripts/create-admin.js  creates the admin or resets its password
  lib/storage.js           Supabase (Postgres + Storage) or local files, chosen by .env
  supabase/schema.sql      one-time table setup for Supabase
  data/                    local mode: accounts, sessions, studio data, shared files (git-ignored; back it up)
  uploads/                 stored bill photos (git-ignored)
```

## Routes

| URL | Screen |
|---|---|
| `/studio-login` | Staff sign-in (admin, team) |
| `/client`, `/client/dashboard`, `/client/projects(/:id)`, `/client/designs`, `/client/billing`, `/client/updates`, `/client/schedule` | Client sign-in and client dashboard |
| `/` | Home (admin) or My work (team) |
| `/leads`, `/leads/:id` | Leads list and lead detail |
| `/projects`, `/projects/:id` | Projects list and project detail |
| `/designs`, `/designs/:id` | Design presentations |
| `/schedule`, `/schedule/:id` | Work schedules |
| `/quotations`, `/quotations/:id` | Quotations and the quotation editor (the Billing tab) |
| `/invoices`, `/invoices/:id` | Invoices and the invoice editor |
| `/money` | To collect, To pay, Scan bills, Profit |
| `/people` | Clients, Vendors, Team, Logins |
| `/work`, `/work/:id` | Team: assigned projects and project detail |

## API

| Method | Path | Who | Purpose |
|---|---|---|---|
| POST | `/api/auth/staff/login`, `/api/auth/client/login` | anyone | `{email, password}`. Sets the session cookie |
| GET, POST | `/api/auth/google/config`, `/api/auth/client/google` | anyone | Google client ID (or null); `{credential}` signs a client in with Google |
| POST | `/api/auth/client/register` | anyone | `{name, email, password}`. Creates a client account with no projects and signs it in |
| POST, GET, POST | `/api/auth/logout`, `/api/auth/me`, `/api/auth/password` | signed in | Sign out, current user, change password |
| GET, PUT | `/api/studio` | admin | The studio data, as a whole document with a revision number |
| GET | `/api/studio/changes?since=` | admin | Team changes since a revision |
| GET | `/api/team/overview` | team | Assigned projects and tasks |
| POST | `/api/team/jobs/:id/tasks/:k`, `/api/team/jobs/:id/diary` | team | Tick own task, add a site diary note |
| GET | `/api/client/overview`, `/api/client/files/:id` | client | Shared projects, filtered by the categories switched on; a shared file |
| GET, POST, PATCH, DELETE | `/api/admin/users` (incl. `jobIds` and per-project `share` switches), `/api/admin/shares`, `/api/admin/announcements` | admin | Logins and client sharing; shared files; announcements |
| GET, POST | `/api/docs?section=&job=&ref=&all=1` | admin | List PDF documents; upload one (raw `application/pdf` body, plus `cat` and `name`) |
| PATCH, DELETE | `/api/docs/:id` | admin | `{name?, cat?, client?}`; delete the document and its file |
| GET | `/api/docs/:id/file[?download=1]` | admin | The PDF, inline for preview or as a download |
| GET | `/api/ai/status` | staff | `{enabled}`: whether AI credentials work |
| POST | `/api/ai/json` | staff | `{prompt, images?: dataURL[]}` returns `{data}`. Used for bill reading and quotation import. |
| POST | `/api/ai/text` | staff | `{prompt}` returns `{text}`. Used for spelling fixes. |
| POST | `/api/uploads` | staff | Raw JPEG/PNG/WebP body returns `{url}`. Used for bill photos. |
