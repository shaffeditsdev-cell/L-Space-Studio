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
npm run create-admin   # once: creates the admin account (asks for email, name and password)
npm run dev
```

```powershell
cd lspace-studio-react\frontend
npm install
npm run dev
```

Then open http://localhost:5173/studio-login and sign in as the admin. Vite forwards `/api` and `/uploads` to the API on port 5000.

The first time the admin signs in, any data the old app saved in that browser (`localStorage`) is uploaded to the server. If there is none, the sample data is used. After that the server holds the only copy, so back up `backend/data/`.

If you forget the admin password, run `npm run create-admin -- --reset`.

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
| Client | `/client` (or **Create account** there) | `/client/dashboard`, with their own projects only: progress, work schedule, shared designs, updates the studio chose to share, the invoice, the payment schedule and payment details |

- `/studio-login` is not linked from anywhere. A signed-in client who opens it gets a plain 404. Staff who open `/client` are sent to their workspace. Signed-out visitors to studio pages are sent to the client sign-in.
- Clients can create their own account on `/client`. It can sign in straight away, but the dashboard stays empty until the admin links a project in People › Logins. There, self sign-ups are tagged **Signed up** and listed first, with a **Link project** button. Sign-up always creates a client account. Staff accounts can only be made by the admin, and sign-ups are limited to 5 per IP address per hour.
- The admin creates team logins (picked from People › Team, which is how tasks are matched to them) and client logins (linked to one or more projects), and gives each person a starting password privately. Anyone can change their own password from the header.
- Site diary: an update added on a project page can be shown to the client with **Share** / **Client sees**. Conversation notes from the lead page, and diary notes written before this change, stay internal until shared.
- Designs: **Share with client** on a presentation uploads its PDF to that project's client portal. **Stop sharing** removes it.

### Security

- Every `/api` route checks the session and the role on the server (`backend/middleware/auth.js`). Hiding screens in the frontend is only for convenience.
- Passwords are hashed with scrypt and a per-password salt, minimum 10 characters. A wrong email and a wrong password get the same answer in the same time, and repeated failures are rate limited.
- Sessions use a random 256-bit token in an `HttpOnly`, `SameSite=Strict` cookie (`Secure` in production). The server stores only its SHA-256 hash. Sessions last 12 hours for staff and 7 days for clients, and end at once when the password changes or the account is disabled or removed.
- There are separate sign-in endpoints: `/api/auth/staff/login` accepts only admin and team accounts, and `/api/auth/client/login` accepts only client accounts.
- Data isolation: the team and client APIs return views the server builds from that account's own projects. Clients never receive internal fields such as costs, vendor bills, measurements, quotation history, private notes or other clients' data. Shared design PDFs are stored outside any public folder and served only after an ownership check. Bill photos (`/uploads`) are staff only.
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
    pages/client/          client portal
backend/
  server.js                Express app
  routes/, controllers/    auth, studio, team, client, admin, ai, uploads
  middleware/auth.js       sessions, role checks, CSRF check, login rate limit
  middleware/              also input checks and JSON errors
  lib/                     users, passwords (scrypt), sessions, studio data and per-role views, shared designs
  scripts/create-admin.js  creates the admin or resets its password
  data/                    accounts, sessions, studio data, shared PDFs (git-ignored; back it up)
  uploads/                 stored bill photos (git-ignored)
```

## Routes

| URL | Screen |
|---|---|
| `/studio-login` | Staff sign-in (admin, team) |
| `/client`, `/client/dashboard` | Client sign-in and client portal |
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
| POST | `/api/auth/client/register` | anyone | `{name, email, password}`. Creates a client account with no projects and signs it in |
| POST, GET, POST | `/api/auth/logout`, `/api/auth/me`, `/api/auth/password` | signed in | Sign out, current user, change password |
| GET, PUT | `/api/studio` | admin | The studio data, as a whole document with a revision number |
| GET | `/api/studio/changes?since=` | admin | Team changes since a revision |
| GET | `/api/team/overview` | team | Assigned projects and tasks |
| POST | `/api/team/jobs/:id/tasks/:k`, `/api/team/jobs/:id/diary` | team | Tick own task, add a site diary note |
| GET | `/api/client/overview`, `/api/client/designs/:id` | client | Own projects; a shared design PDF |
| GET, POST, PATCH, DELETE | `/api/admin/users`, `/api/admin/shares` | admin | Team and client logins; shared designs |
| GET | `/api/ai/status` | staff | `{enabled}`: whether AI credentials work |
| POST | `/api/ai/json` | staff | `{prompt, images?: dataURL[]}` returns `{data}`. Used for bill reading and quotation import. |
| POST | `/api/ai/text` | staff | `{prompt}` returns `{text}`. Used for spelling fixes. |
| POST | `/api/uploads` | staff | Raw JPEG/PNG/WebP body returns `{url}`. Used for bill photos. |
