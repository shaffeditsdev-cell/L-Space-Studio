// L-Space Studio API server.
// - /api/auth/*    sign in (separate staff and client endpoints), sign out, current user, password change
// - /api/studio    the studio's business data (admin only)
// - /api/team/*    team workspace: assigned projects and tasks only
// - /api/client/*  client portal: the client's own projects, shared designs, updates, invoices and payments
// - /api/admin/*   team and client logins, design sharing (admin only)
// - /api/ai/*      AI reading of bills and old quotations, and spelling fixes (staff only, key kept server-side)
// - /api/uploads   stores bill photos and serves them from /uploads (staff only)
// - /api/daily     daily work photos and videos from site (every staff login)
// - /api/meetings  minutes of meeting (admin only; clients comment through /api/client)
// - /api/reminders To do List and notifications (admin only)
// In production it also serves the built React app from ../frontend/dist.
import "dotenv/config";
import express from "express";
import cors from "cors";
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import aiRoutes from "./routes/ai.js";
import uploadRoutes from "./routes/uploads.js";
import authRoutes from "./routes/auth.js";
import clientRoutes from "./routes/client.js";
import adminRoutes from "./routes/admin.js";
import docRoutes from "./routes/documents.js";
import dailyRoutes from "./routes/daily.js";
import meetingRoutes from "./routes/meetings.js";
import reminderRoutes from "./routes/reminders.js";
import { startReminders } from "./lib/reminders.js";
import { studio, team } from "./routes/studio.js";
import { notFound, errorHandler } from "./middleware/errorHandler.js";
import { authenticate, requireRole, hideUnless, sameOrigin, localNoLogin } from "./middleware/auth.js";
import crypto from "node:crypto";
import { getImage } from "./controllers/uploadController.js";
import { initStorage, flushWrites, mode as storageMode } from "./lib/storage.js";
import { allUsers, createUser, STAFF } from "./lib/users.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = Number(process.env.PORT) || 5000;
const ORIGINS = (process.env.CORS_ORIGIN || "http://localhost:5173").split(",").map((s) => s.trim()).filter(Boolean);

app.disable("x-powered-by");
// A number ("1") means that many proxy hops; Express would read the string "1" as an IP address instead.
if (process.env.TRUST_PROXY) app.set("trust proxy", /^\d+$/.test(process.env.TRUST_PROXY) ? Number(process.env.TRUST_PROXY) : process.env.TRUST_PROXY); // behind a reverse proxy: real client IPs and https
app.use((req, res, next) => {
  res.set({ "X-Content-Type-Options": "nosniff", "X-Frame-Options": "DENY", "Referrer-Policy": "same-origin" });
  next();
});
// Cookies are never sent cross-origin (no credentials), so CORS cannot be used to act as a signed-in user.
app.use(cors({ origin: ORIGINS }));
app.use(express.json({ limit: "25mb" }));
app.use(authenticate);
app.use("/api", sameOrigin(ORIGINS));

app.get("/api/health", (req, res) => res.json({ ok: true, storage: storageMode }));
app.use("/api/auth", authRoutes);
app.use("/api/studio", studio);
app.use("/api/team", team);
app.use("/api/client", clientRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/docs", docRoutes);
app.use("/api/daily", dailyRoutes);
app.use("/api/meetings", meetingRoutes);
app.use("/api/reminders", reminderRoutes);
app.use("/api/ai", requireRole(...STAFF), aiRoutes);
app.use("/api/uploads", requireRole(...STAFF), uploadRoutes);
app.get("/uploads/:name", hideUnless(...STAFF), getImage);
app.use("/uploads", hideUnless(...STAFF), notFound);

const dist = path.join(here, "..", "frontend", "dist");
if (fs.existsSync(dist)) {
  const indexHtml = path.join(dist, "index.html");
  // sw.js and the manifest must be re-checked on every visit so app updates reach installed copies.
  app.use(express.static(dist, { index: false, setHeaders: (res, file) => { if (/(sw\.js|\.webmanifest)$/.test(file)) res.set("Cache-Control", "no-cache"); } }));
  app.get(/^\/(?!api\/|uploads\/).*/, (req, res) => {
    const role = req.user?.role;
    // A signed-in client gets a real 404 status on the studio login. The page itself also shows "not found".
    if (req.path.startsWith("/studio-login") && role === "client") return res.status(404).sendFile(indexHtml);
    // Staff who open the client portal go to their own workspace.
    if ((req.path === "/client" || req.path.startsWith("/client/")) && STAFF.includes(role)) return res.redirect(302, "/");
    res.set("Cache-Control", "no-cache").sendFile(indexHtml);
  });
}

app.use("/api", notFound);
app.use(errorHandler);

try {
  await initStorage();
} catch (e) {
  console.error(e.message);
  process.exit(1);
}
// Local no-login mode needs an admin to sign requests in as: make one with a random password if there is none.
if (localNoLogin && !allUsers().some((u) => u.role === "admin")) {
  await createUser({ role: "admin", email: "admin@local.test", name: "Local admin", password: crypto.randomBytes(24).toString("base64url") });
  console.log("LOCAL_NO_LOGIN: created admin account admin@local.test (reset its password with: npm run create-admin -- --reset)");
}
if (localNoLogin) console.log("LOCAL_NO_LOGIN is on: requests from localhost are signed in as the admin, no login page.");
const server = app.listen(PORT, () => {
  console.log(`L-Space Studio API on http://localhost:${PORT} (data: ${{ s3: "Amazon S3", supabase: "Supabase" }[storageMode] || "local files in backend/data"})`);
  if (!allUsers().some((u) => u.role === "admin")) console.log("No admin account yet. Create it at /studio-login, or run: npm run create-admin");
});
startReminders();
// Finish pending saves before exiting.
for (const sig of ["SIGINT", "SIGTERM"]) process.on(sig, () => { server.close(); flushWrites().finally(() => process.exit(0)); setTimeout(() => process.exit(0), 5000).unref(); });
