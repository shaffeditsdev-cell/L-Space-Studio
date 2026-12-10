# L-Space Studio: HTML to React + Node migration plan

Source: `../LSPACE-Studio/index.html` (single file, ~250 KB: ~22 KB CSS, ~150 KB JavaScript, an embedded PNG logo).
The original file is not modified. This folder holds the migrated project.

## 1. What the original app contains

One page that swaps views with a `render()` function writing HTML strings into `#view`.
State lives in module variables and is saved to `localStorage` (`ls3`, `ls-decks`) plus IndexedDB (`lspace`, design images).

| Screen (tab) | Sub-views | Main features |
|---|---|---|
| Home | | Greeting, tile-laying mosaic easter egg, quick actions, money tiles, "Needs attention" alerts, sites in progress, lead funnel |
| Leads | list, detail | Search, status/space filters, win rate, call/WhatsApp links, status chips, follow-up dates, details, conversation notes |
| Projects | list, detail | Stage filter, next action, payments (record 50/40/10), tasks with progress ring, vendor bills, site diary, hand-over |
| Designs | list, detail | Rooms, image/PDF upload to IndexedDB, captions, reorder, floor plans, brief/materials, presentation PDF build + preview (pdf-lib + pdf.js) |
| Schedule | list, detail | Auto-planned trades, phases, phase payments, copy works from another client, drag-to-reorder, canvas Gantt chart, PNG/PDF export |
| Billing: Quotations | list, editor, preview | Sections/items, measurements to qty, GST (CGST/SGST or IGST), discount, revisions/restore, item library picker + ready sets, import old quotations (AI), PDF, WhatsApp message |
| Billing: Invoices | list, editor, preview | Convert from quotation, received/balance, bank details, reload items, PDF |
| Money | collect, pay, scan, profit | Bill scanning queue with AI reading, duplicate/total warnings, bill photo storage, CSV export |
| People | clients, vendors, team | Add vendor / team member, dues and open tasks |

Cross-cutting: bottom sheet modal (forms, item library, image viewer), toast, confetti, animated grand total,
auto icons on headings/chips, iPhone-style wheel date picker for every date field, voice typing + AI spelling fix bar.

Integrations: `window.claude` capabilities (`sample` = AI, `assets` = photo upload, `downloads`, `dictation`) that only work
when the page runs inside Claude; browser fallbacks for downloads and speech; CDN pdf-lib and pdf.js; Google Fonts.

## 2. Target architecture

```
lspace-studio-react/
  frontend/   Vite + React 18 + React Router 6
    src/
      main.jsx, App.jsx           router + layout
      styles/app.css              original CSS, unchanged
      assets/logo.png             logo extracted from the base64 data
      store/                      shared data store (same data model and localStorage keys as before)
      lib/                        pure logic ported from the original (quote maths, PDFs, schedule chart, icons, catalog, AI client)
      components/                 Layout, Nav, Sheet, Toast, Icon, form fields, DatePicker, VoiceBar, Ring, Seg...
      pages/                      Home, Leads, Projects, Designs, Schedule, Quotations, Invoices, Money, People
  backend/    Node + Express
    server.js
    routes/  controllers/  middleware/
    .env.example                  ANTHROPIC_API_KEY, PORT, ...
```

Routes: `/`, `/leads(/:id)`, `/projects(/:id)`, `/designs(/:id)`, `/schedule(/:id)`, `/quotations(/:id)`, `/invoices(/:id)`, `/money/:seg`, `/people/:seg`.

## 3. Moving logic to the server

| Original | New |
|---|---|
| `claude.use("sample")` AI (bill reading, quotation import, spelling fix) | `POST /api/ai/json`, `POST /api/ai/text` on Express, Anthropic SDK, key from `ANTHROPIC_API_KEY` on the server only |
| `claude.use("assets")` photo upload | `POST /api/uploads` saves bill photos to `backend/uploads`, served at `/uploads/...` |
| `claude.use("downloads")` | browser download (the original's own fallback) |
| `claude.use("dictation")` | browser speech recognition (the original's own fallback) |

Data stays in the browser (`localStorage` / IndexedDB) with the same keys, so nothing about saving changes and existing browser data still loads.

## 4. Steps

1. Scaffold `frontend` (Vite, React, React Router, pdf-lib, pdfjs-dist) and `backend` (Express, Anthropic SDK, dotenv, cors).
2. Copy the CSS as-is; extract the logo to a file.
3. Port pure logic into `src/lib` with the same behaviour.
4. Build the store and shared components (sheet, toast, fields, date picker, voice bar, icons).
5. Convert each screen into page components.
6. Build the Express API and wire the frontend AI/upload calls to it.
7. Install, run both, fix errors, click through every screen and compare with the original.
