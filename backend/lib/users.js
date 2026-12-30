// User accounts: admins (full access; the first is made at set-up, more only by scripts/set-accounts.js),
// up to MAX_TEAM team members, and any number of clients.
// Roles: "admin" | "team" | "client". Staff = admin + team.
import crypto from "node:crypto";
import { jsonFile } from "./jsonFile.js";
import { hashPassword, passwordProblem } from "./passwords.js";

export const ROLES = ["admin", "team", "client"];
export const STAFF = ["admin", "team"];
export const MAX_TEAM = Math.max(0, Number(process.env.MAX_TEAM ?? 60));

const store = jsonFile("users.json", () => ({ users: [] }));

export const normEmail = (e) => String(e || "").trim().toLowerCase();
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const allUsers = () => store.get().users;
export const findById = (id) => allUsers().find((u) => u.id === id) || null;
export const findByEmail = (email) => allUsers().find((u) => u.email === normEmail(email)) || null;
export const findByGoogleSub = (sub) => (sub ? allUsers().find((u) => u.googleSub === sub) || null : null);

/** Connects a Google account (its stable "sub" id) to an existing client account. */
export function linkGoogle(id, sub) { const u = findById(id); if (u) { u.googleSub = sub; store.save(); } return u; }

/** Remembers the day of the last sign-in (one save a day at most). */
export function touchLogin(u) { const d = new Date().toLocaleDateString("en-CA"); if (u.lastLogin !== d) { u.lastLogin = d; store.save(); } }

/** What may leave the server about a user. Never the hash. */
export function publicUser(u) {
  if (!u) return null;
  const out = { id: u.id, role: u.role, email: u.email, name: u.name, active: u.active !== false, createdAt: u.createdAt, google: !!u.googleSub, hasPassword: !!u.hash, mustChange: u.role !== "client" && !!u.mustChange, lastLogin: u.lastLogin || "" };
  if (u.role === "team") out.member = u.member || u.name;
  if (u.role === "client") { out.jobIds = [...(u.jobIds || [])]; out.selfSignup = !!u.selfSignup; out.share = cleanShare(u.share, u.jobIds || []); }
  return out;
}

function fail(message, status = 400, code = "bad_request") { const e = new Error(message); e.status = status; e.code = code; return e; }

/** extraAdmin: allow an admin when one already exists (only scripts/set-accounts.js passes it). */
export async function createUser({ role, email, name, password, member, jobIds, selfSignup, googleSub, extraAdmin = false }) {
  // Clients sign in with their email only: no password is made for them.
  const noPassword = role === "client";
  if (!ROLES.includes(role)) throw fail("Unknown role");
  email = normEmail(email);
  if (!EMAIL.test(email)) throw fail("Enter a valid email address");
  if (!String(name || "").trim()) throw fail("Name is required");
  const pp = noPassword ? null : passwordProblem(password);
  if (pp) throw fail(pp);
  // Hash first (slow, async), then check and save in one synchronous step, so two requests arriving
  // together cannot both pass the checks or overwrite each other's new account.
  const hash = noPassword ? null : await hashPassword(password);
  const users = allUsers();
  if (findByEmail(email)) throw fail("An account with this email already exists", 409, "conflict");
  if (role === "admin" && !extraAdmin && users.some((u) => u.role === "admin")) throw fail("There is already an admin account", 409, "conflict");
  if (role === "team" && users.filter((u) => u.role === "team").length >= MAX_TEAM) throw fail(`Only ${MAX_TEAM} team logins are allowed`, 409, "conflict");
  const u = {
    id: "u_" + crypto.randomBytes(9).toString("base64url"),
    role, email, name: String(name).trim().slice(0, 80),
    hash, active: true, createdAt: new Date().toISOString(),
  };
  if (role === "team") u.member = String(member || name).trim().slice(0, 80);
  if (role === "client") { u.jobIds = cleanIds(jobIds); u.share = cleanShare(null, u.jobIds); if (selfSignup) u.selfSignup = true; if (googleSub) u.googleSub = googleSub; }
  store.set({ users: [...users, u] });
  return u;
}

/** What a client can be shown for each shared project. Everything starts hidden; the admin turns each one on. */
export const SHARE_KEYS = ["progress", "designs", "quotation", "invoice", "payments", "updates", "tasks", "schedule", "photos", "meetings"];
function cleanShare(map, jobIds) {
  const out = {};
  for (const id of jobIds) {
    const m = map && typeof map === "object" ? map[id] : null;
    out[id] = Object.fromEntries(SHARE_KEYS.map((k) => [k, !!(m && m[k] === true)]));
  }
  return out;
}

const cleanIds = (l) => [...new Set((Array.isArray(l) ? l : []).filter((x) => typeof x === "string" && /^[\w-]{1,40}$/.test(x)))];

/** Admin edits. Role and email are fixed after creation. */
export async function updateUser(id, patch) {
  const u = findById(id);
  if (!u) throw fail("Account not found", 404, "not_found");
  if (patch.name != null) { if (!String(patch.name).trim()) throw fail("Name is required"); u.name = String(patch.name).trim().slice(0, 80); }
  if (patch.active != null) {
    if (u.role === "admin" && patch.active === false) throw fail("The admin account cannot be disabled");
    u.active = !!patch.active;
  }
  if (patch.password != null) {
    const pp = passwordProblem(patch.password);
    if (pp) throw fail(pp);
    u.hash = await hashPassword(patch.password);
    u.pwChangedAt = new Date().toISOString();
  }
  // Set when someone else chose the password (an admin reset, or scripts/set-accounts.js): the app then asks
  // the person to pick their own. Cleared when they change it themselves.
  if (patch.mustChange != null) u.mustChange = !!patch.mustChange;
  if (u.role === "team" && patch.member != null) u.member = String(patch.member).trim().slice(0, 80);
  if (u.role === "client" && (patch.jobIds != null || patch.share != null)) {
    if (patch.jobIds != null) {
      // Projects taken away by hand stay away: lib/clientAccess.js does not link them again by itself.
      const next = cleanIds(patch.jobIds), gone = (u.jobIds || []).filter((x) => !next.includes(x));
      u.unlinked = [...new Set([...(u.unlinked || []), ...gone])].filter((x) => !next.includes(x));
      u.jobIds = next;
    }
    // Unsharing a project also drops its category settings; a project shared again starts hidden.
    u.share = cleanShare(patch.share != null ? { ...(u.share || {}), ...patch.share } : u.share, u.jobIds || []);
  }
  store.save();
  return u;
}

/** A client's sign-in email changed on their profile. The account keeps its projects and sharing. */
export function renameClient(id, email) {
  const u = findById(id); email = normEmail(email);
  if (!u || u.role !== "client") throw fail("Account not found", 404, "not_found");
  if (!EMAIL.test(email)) throw fail("Enter a valid email address");
  if (findByEmail(email)) throw fail("An account with this email already exists", 409, "conflict");
  u.email = email; delete u.googleSub;
  store.save();
  return u;
}

export function deleteUser(id) {
  const u = findById(id);
  if (!u) throw fail("Account not found", 404, "not_found");
  if (u.role === "admin") throw fail("The admin account cannot be deleted");
  store.set({ users: allUsers().filter((x) => x.id !== id) });
}
