// Server-side sessions. The browser holds only a random 256-bit id in an HTTP-only cookie;
// the server stores the SHA-256 of that id, so a leaked sessions file cannot be replayed.
import crypto from "node:crypto";
import { jsonFile } from "./jsonFile.js";

export const COOKIE = "ls_sid";
const HOURS = 36e5;
export const TTL = { admin: 12 * HOURS, team: 12 * HOURS, client: 7 * 24 * HOURS };

const store = jsonFile("sessions.json", () => ({ sessions: {} }));
const sha = (s) => crypto.createHash("sha256").update(s).digest("hex");

function prune() {
  const all = store.get().sessions, now = Date.now();
  let changed = false;
  for (const k in all) if (all[k].exp < now) { delete all[k]; changed = true; }
  if (changed) store.save();
}
setInterval(prune, 10 * 60e3).unref();

export function createSession(user) {
  const token = crypto.randomBytes(32).toString("base64url");
  const ttl = TTL[user.role];
  store.get().sessions[sha(token)] = { uid: user.id, role: user.role, exp: Date.now() + ttl, at: Date.now() };
  store.save();
  return { token, maxAge: ttl };
}

export function readSession(token) {
  if (typeof token !== "string" || token.length < 20 || token.length > 100) return null;
  const s = store.get().sessions[sha(token)];
  if (!s || s.exp < Date.now()) return null;
  return s;
}

export function destroySession(token) {
  if (typeof token !== "string") return;
  const all = store.get().sessions, k = sha(token);
  if (all[k]) { delete all[k]; store.save(); }
}

/** Logs a user out everywhere (after a password change, disabling, or deleting the account). */
export function destroyUserSessions(uid, exceptToken) {
  const all = store.get().sessions, keep = exceptToken ? sha(exceptToken) : null;
  let changed = false;
  for (const k in all) if (all[k].uid === uid && k !== keep) { delete all[k]; changed = true; }
  if (changed) store.save();
}
