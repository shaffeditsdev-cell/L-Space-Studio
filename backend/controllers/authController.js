// Sign in, sign out, who am I, change password.
// Staff and clients sign in through separate endpoints. Each accepts only its own roles and answers as for an
// unknown account otherwise. Staff need a password; clients only their email.
import crypto from "node:crypto";
import { OAuth2Client } from "google-auth-library";
import { findByEmail, findByGoogleSub, linkGoogle, normEmail, publicUser, updateUser, createUser, allUsers, touchLogin, STAFF } from "../lib/users.js";
import { clientByEmail } from "../lib/clientAccess.js";
import { verifyPassword, burnTime } from "../lib/passwords.js";
import { createSession, destroySession, destroyUserSessions } from "../lib/sessions.js";
import { setSessionCookie, clearSessionCookie, sessionToken, loginLimit, signupAllowed } from "../middleware/auth.js";

const WRONG = { error: "Wrong email or password", code: "bad_credentials" };

export async function staffLogin(req, res, next) {
  try {
    const { email, password } = req.body || {};
    if (typeof email !== "string" || typeof password !== "string" || !email || !password || email.length > 200 || password.length > 200) {
      return res.status(400).json({ error: "Enter your email and password", code: "bad_request" });
    }
    const key = normEmail(email);
    if (loginLimit.blocked(req.ip, key)) return res.status(429).json({ error: "Too many attempts. Try again in 15 minutes.", code: "rate_limited" });
    const u = findByEmail(key);
    const ok = u ? await verifyPassword(password, u.hash) : (await burnTime(password), false);
    if (!ok || !STAFF.includes(u.role) || u.active === false) {
      loginLimit.fail(req.ip, key);
      return res.status(401).json(WRONG);
    }
    signInAs(req, res, u, key);
  } catch (e) { next(e); }
}

function signInAs(req, res, u, key) {
  loginLimit.clear(key); loginLimit.clear("start:" + normEmail(u.email));
  touchLogin(u);
  destroySession(sessionToken(req)); // never reuse a session id from before sign-in
  const { token, maxAge } = createSession(u);
  setSessionCookie(res, token, maxAge);
  res.json({ user: publicUser(u) });
}

/**
 * Clients sign in with their email only (the studio's decision: passwords kept clients out). Whoever knows a client's
 * email can therefore open that client's portal, which is read-only and shows only what is shared with them.
 * Never signs in staff: their emails get the same answer as an unknown one. Wrong emails count towards the rate limit.
 */
export async function clientLogin(req, res, next) {
  try {
    const { email } = req.body || {};
    if (typeof email !== "string" || !email.trim() || email.length > 200) return res.status(400).json({ error: "Enter your email", code: "bad_request" });
    const key = normEmail(email);
    if (loginLimit.blocked(req.ip, "client:" + key)) return res.status(429).json({ error: "Too many attempts. Try again in 15 minutes.", code: "rate_limited" });
    const u = await clientByEmail(key);
    if (!u || u.active === false) {
      loginLimit.fail(req.ip, "client:" + key);
      return res.status(401).json({ error: "This email is not set up for the client portal. Check the spelling, or ask the LSPACE team to add it.", code: "bad_credentials" });
    }
    signInAs(req, res, u, "client:" + key);
  } catch (e) { next(e); }
}

/**
 * The one sign-in page: step 1, the email. A client goes straight in; everyone else, staff or unknown, gets the same
 * answer (ask for the password), so the page never says which emails are staff. Every email that is not a client's
 * counts towards its own limit, kept apart from the password limit so the office is not locked out by signing in.
 */
export async function startLogin(req, res, next) {
  try {
    const { email } = req.body || {};
    if (typeof email !== "string" || !email.trim() || email.length > 200) return res.status(400).json({ error: "Enter your email", code: "bad_request" });
    const key = normEmail(email), step = "start:" + key, from = "start:" + req.ip;
    if (loginLimit.blocked(from, step)) return res.status(429).json({ error: "Too many attempts. Try again in 15 minutes.", code: "rate_limited" });
    const u = await clientByEmail(key);
    if (u && u.active !== false) return signInAs(req, res, u, step);
    loginLimit.fail(from, step);
    res.json({ next: "password" });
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
    catch (e) {
      if (e.code === "conflict" && adminExists()) return res.status(404).json({ error: "Not found", code: "not_found" }); // someone finished setup first
      if (e.code === "conflict") return res.status(409).json({ error: "This email is already used by a client account. Use a different email for the admin.", code: "conflict" });
      throw e;
    }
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
    // Accounts made with Google have no password yet: they may set one without a current password.
    if (req.user.hash && !(await verifyPassword(String(current || ""), req.user.hash))) return res.status(400).json({ error: "Your current password is not right", code: "bad_credentials" });
    await updateUser(req.user.id, { password: pw, mustChange: false });
    destroyUserSessions(req.user.id, sessionToken(req)); // sign out other devices
    res.json({ ok: true });
  } catch (e) { next(e); }
}

/* ---------- Sign in with Google (clients only) ----------
 * The browser gets an ID token from Google and posts it here. Google's library checks its signature, expiry,
 * issuer and that it was issued for OUR client id. Only verified emails are accepted. Staff accounts can never
 * sign in this way, so a Google account can never become admin or team.
 * Turned on by GOOGLE_CLIENT_ID in backend/.env. */
const GOOGLE_CLIENT_ID = (process.env.GOOGLE_CLIENT_ID || "").trim();
const google = GOOGLE_CLIENT_ID ? new OAuth2Client(GOOGLE_CLIENT_ID) : null;
const GOOGLE_NO = { error: "This Google account cannot be used to sign in here.", code: "bad_credentials" };

export function googleConfig(req, res) {
  res.set("Cache-Control", "no-store").json({ clientId: GOOGLE_CLIENT_ID || null });
}

export async function clientGoogle(req, res, next) {
  try {
    if (!google) return res.status(404).json({ error: "Not found", code: "not_found" });
    const { credential } = req.body || {};
    if (typeof credential !== "string" || !credential || credential.length > 4096) return res.status(400).json({ error: "Missing Google sign-in", code: "bad_request" });
    if (loginLimit.blocked(req.ip, "google")) return res.status(429).json({ error: "Too many attempts. Try again in 15 minutes.", code: "rate_limited" });
    let p;
    try { p = (await google.verifyIdToken({ idToken: credential, audience: GOOGLE_CLIENT_ID })).getPayload(); }
    catch { loginLimit.fail(req.ip, "google"); return res.status(401).json({ error: "Google sign-in could not be verified. Please try again.", code: "bad_credentials" }); }
    if (!p?.sub || !p.email || p.email_verified !== true) return res.status(401).json(GOOGLE_NO);

    let u = findByGoogleSub(p.sub) || findByEmail(p.email);
    if (u && (u.role !== "client" || u.active === false)) return res.status(401).json(GOOGLE_NO); // staff or disabled: same answer
    if (u && u.googleSub && u.googleSub !== p.sub) return res.status(401).json(GOOGLE_NO);         // email now on a different Google account
    if (!u) {
      if (!signupAllowed(req.ip)) return res.status(429).json({ error: "Too many new accounts from here. Try again later.", code: "rate_limited" });
      try { u = await createUser({ role: "client", email: p.email, name: p.name || p.email.split("@")[0], googleSub: p.sub, selfSignup: true, jobIds: [] }); }
      catch (e) { if (e.code === "conflict") return res.status(401).json(GOOGLE_NO); throw e; }
    } else if (!u.googleSub) {
      linkGoogle(u.id, p.sub); // existing client account with the same verified email
    }
    destroySession(sessionToken(req));
    const { token, maxAge } = createSession(u);
    setSessionCookie(res, token, maxAge);
    res.json({ user: publicUser(u) });
  } catch (e) { next(e); }
}
