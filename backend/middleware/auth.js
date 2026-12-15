// Authentication (who is this?) and authorization (may they do this?) for every protected route.
// The frontend hides screens by role too, but that is only for comfort: these checks are the real gate.
import { COOKIE, readSession } from "../lib/sessions.js";
import { findById, allUsers } from "../lib/users.js";

const isProd = process.env.NODE_ENV === "production";
// Secure cookies need HTTPS. On by default in production; COOKIE_SECURE=false only for plain-http testing.
const secure = process.env.COOKIE_SECURE ? process.env.COOKIE_SECURE !== "false" : isProd;

export function parseCookies(header) {
  const out = {};
  for (const part of String(header || "").split(";")) {
    const i = part.indexOf("=");
    if (i < 1) continue;
    const k = part.slice(0, i).trim();
    if (k in out) continue;
    try { out[k] = decodeURIComponent(part.slice(i + 1).trim()); } catch { /* ignore bad cookie */ }
  }
  return out;
}

export const sessionToken = (req) => parseCookies(req.headers.cookie)[COOKIE];

export function setSessionCookie(res, token, maxAgeMs) {
  res.append("Set-Cookie", `${COOKIE}=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${Math.floor(maxAgeMs / 1000)}${secure ? "; Secure" : ""}`);
}
export function clearSessionCookie(res) {
  res.append("Set-Cookie", `${COOKIE}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0${secure ? "; Secure" : ""}`);
}

/* ---------- local development: no sign-in on localhost ----------
 * LOCAL_NO_LOGIN=true in .env signs every request from this computer in as the admin.
 * Never active with NODE_ENV=production or TRUST_PROXY (behind a proxy every request looks local),
 * and only for requests whose socket is loopback AND whose Host is localhost/127.0.0.1. */
export const localNoLogin = /^(1|true|yes)$/i.test(process.env.LOCAL_NO_LOGIN || "") && !isProd && !process.env.TRUST_PROXY;
const LOOPBACK = new Set(["127.0.0.1", "::1", "::ffff:127.0.0.1"]);
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]", "::1"]);
const isLocalRequest = (req) => LOOPBACK.has(req.socket?.remoteAddress) && LOCAL_HOSTS.has(String(req.hostname || "").toLowerCase());

/** Reads the session cookie. Sets req.user (fresh from the user store) or null. Never rejects. */
export function authenticate(req, res, next) {
  req.user = null;
  const s = readSession(sessionToken(req));
  if (s) {
    const u = findById(s.uid);
    if (u && u.active !== false && u.role === s.role) req.user = u;
  }
  if (!req.user && localNoLogin && isLocalRequest(req)) {
    req.user = allUsers().find((u) => u.role === "admin" && u.active !== false) || null;
  }
  next();
}

/** Only these roles get through. 401 when signed out, 403 when signed in with another role. */
export function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) return res.status(401).json({ error: "Please sign in", code: "unauthenticated" });
    if (!roles.includes(req.user.role)) return res.status(403).json({ error: "You do not have access to this", code: "forbidden" });
    next();
  };
}

/** Like requireRole, but answers 404 so the route's existence is not revealed (used for the studio's file routes). */
export function hideUnless(...roles) {
  return (req, res, next) => (req.user && roles.includes(req.user.role) ? next() : res.status(404).json({ error: "Not found", code: "not_found" }));
}

/**
 * CSRF defence in depth (the cookie is already SameSite=Strict): state-changing requests must come from our own pages.
 */
export function sameOrigin(allowed) {
  const ok = new Set(allowed);
  return (req, res, next) => {
    if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return next();
    const origin = req.get("origin");
    const self = `${req.protocol}://${req.get("host")}`;
    if (origin ? origin === self || ok.has(origin) : req.get("sec-fetch-site") !== "cross-site") return next();
    res.status(403).json({ error: "Request blocked", code: "forbidden" });
  };
}

/* ---------- login rate limit (in memory) ---------- */
const WINDOW = 15 * 60e3, PER_ACCOUNT = 8, PER_IP = 40;
const fails = new Map();
setInterval(() => { const now = Date.now(); for (const [k, v] of fails) if (v.reset < now) fails.delete(k); }, 60e3).unref();

const bump = (k) => { const now = Date.now(), v = fails.get(k); if (!v || v.reset < now) fails.set(k, { n: 1, reset: now + WINDOW }); else v.n++; };
const over = (k, max) => { const v = fails.get(k); return v && v.reset > Date.now() && v.n >= max; };

/** Client sign-ups: at most 5 new accounts per IP per hour. */
const signups = new Map();
export function signupAllowed(ip) {
  const now = Date.now(), v = signups.get(ip);
  if (!v || v.reset < now) { signups.set(ip, { n: 1, reset: now + 60 * 60e3 }); return true; }
  return ++v.n <= 5;
}

export const loginLimit = {
  blocked: (ip, email) => over("ip:" + ip, PER_IP) || over("acct:" + email, PER_ACCOUNT),
  fail: (ip, email) => { bump("ip:" + ip); bump("acct:" + email); },
  clear: (email) => fails.delete("acct:" + email),
};
