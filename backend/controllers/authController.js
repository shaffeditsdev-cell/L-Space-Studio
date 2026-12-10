// Sign in, sign out, who am I, change password.
// Staff and clients sign in through separate endpoints. Each endpoint accepts only its own roles and gives
// the same "wrong email or password" answer otherwise, so neither login reveals that the other kind of account exists.
import crypto from "node:crypto";
import { findByEmail, normEmail, publicUser, updateUser, createUser, allUsers, STAFF } from "../lib/users.js";
import { verifyPassword, burnTime } from "../lib/passwords.js";
import { createSession, destroySession, destroyUserSessions } from "../lib/sessions.js";
import { setSessionCookie, clearSessionCookie, sessionToken, loginLimit, signupAllowed } from "../middleware/auth.js";

const WRONG = { error: "Wrong email or password", code: "bad_credentials" };

function login(roles) {
  return async (req, res, next) => {
    try {
      const { email, password } = req.body || {};
      if (typeof email !== "string" || typeof password !== "string" || !email || !password || email.length > 200 || password.length > 200) {
        return res.status(400).json({ error: "Enter your email and password", code: "bad_request" });
      }
      const key = normEmail(email);
      if (loginLimit.blocked(req.ip, key)) return res.status(429).json({ error: "Too many attempts. Try again in 15 minutes.", code: "rate_limited" });
      const u = findByEmail(key);
      const ok = u ? await verifyPassword(password, u.hash) : (await burnTime(password), false);
      if (!ok || !roles.includes(u.role) || u.active === false) {
        loginLimit.fail(req.ip, key);
        return res.status(401).json(WRONG);
      }
      loginLimit.clear(key);
      destroySession(sessionToken(req)); // never reuse a session id from before sign-in
      const { token, maxAge } = createSession(u);
      setSessionCookie(res, token, maxAge);
      res.json({ user: publicUser(u) });
    } catch (e) { next(e); }
  };
}

export const staffLogin = login(STAFF);
export const clientLogin = login(["client"]);

/**
 * Client self sign-up. Always creates a *client* account (the role is never taken from the request)
 * with no projects linked: it sees nothing until the admin links a project in People › Logins.
 * Staff accounts can only be created by the admin.
 */
export async function clientRegister(req, res, next) {
  try {
    const { name, email, password } = req.body || {};
    if ([name, email, password].some((v) => typeof v !== "string" || v.length > 200)) return res.status(400).json({ error: "Fill in your name, email and password", code: "bad_request" });
    if (!signupAllowed(req.ip)) return res.status(429).json({ error: "Too many new accounts from here. Try again later.", code: "rate_limited" });
    let u;
    try { u = await createUser({ role: "client", email, name, password, jobIds: [], selfSignup: true }); }
    catch (e) {
      // Same answer whatever kind of account already uses this email.
      if (e.code === "conflict") return res.status(409).json({ error: "This email cannot be used. If you already have an account, sign in instead.", code: "conflict" });
      throw e;
    }
    destroySession(sessionToken(req));
    const { token, maxAge } = createSession(u);
    setSessionCookie(res, token, maxAge);
    res.status(201).json({ user: publicUser(u) });
  } catch (e) { next(e); }
}

/* ---------- first-run setup: create the one admin account from the studio sign-in page ----------
 * Only possible while no admin exists. After that these routes answer 404, so the studio sign-in
 * offers no account creation and team logins can only be made by the admin.
 * If SETUP_TOKEN is set in .env, the setup form must also be given that token (use this on a public server). */
const adminExists = () => allUsers().some((u) => u.role === "admin");
const SETUP_TOKEN = process.env.SETUP_TOKEN || "";

export function setupStatus(req, res) {
  res.set("Cache-Control", "no-store").json({ needed: !adminExists(), tokenRequired: !adminExists() && !!SETUP_TOKEN });
}

export async function setupAdmin(req, res, next) {
  try {
    if (adminExists()) return res.status(404).json({ error: "Not found", code: "not_found" });
    const { name, email, password, token } = req.body || {};
    if ([name, email, password].some((v) => typeof v !== "string" || v.length > 200)) return res.status(400).json({ error: "Fill in your name, email and password", code: "bad_request" });
    if (SETUP_TOKEN && !(typeof token === "string" && token.length === SETUP_TOKEN.length && crypto.timingSafeEqual(Buffer.from(token), Buffer.from(SETUP_TOKEN)))) {
      return res.status(403).json({ error: "The setup code is not right", code: "forbidden" });
    }
    let u;
    try { u = await createUser({ role: "admin", email, name, password }); }
    catch (e) { if (e.code === "conflict") return res.status(404).json({ error: "Not found", code: "not_found" }); throw e; } // someone finished setup first
    destroySession(sessionToken(req));
    const { token: sid, maxAge } = createSession(u);
    setSessionCookie(res, sid, maxAge);
    res.status(201).json({ user: publicUser(u) });
  } catch (e) { next(e); }
}

export function logout(req, res) {
  destroySession(sessionToken(req));
  clearSessionCookie(res);
  res.json({ ok: true });
}

export function me(req, res) {
  if (!req.user) return res.status(401).json({ error: "Please sign in", code: "unauthenticated" });
  res.json({ user: publicUser(req.user) });
}

export async function changePassword(req, res, next) {
  try {
    const { current, next: pw } = req.body || {};
    if (!(await verifyPassword(String(current || ""), req.user.hash))) return res.status(400).json({ error: "Your current password is not right", code: "bad_credentials" });
    await updateUser(req.user.id, { password: pw });
    destroyUserSessions(req.user.id, sessionToken(req)); // sign out other devices
    res.json({ ok: true });
  } catch (e) { next(e); }
}
