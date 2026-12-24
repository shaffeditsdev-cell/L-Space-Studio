// Who is signed in. The session itself is an HTTP-only cookie the page cannot read;
// this only mirrors what the server says in /api/auth/me. Hiding screens here is for comfort:
// the backend checks the role on every request.
import { useSyncExternalStore } from "react";

let state = { status: "loading", user: null };
const subs = new Set();
const set = (s) => { state = s; subs.forEach((f) => f()); };
export const useAuth = () => useSyncExternalStore((cb) => { subs.add(cb); return () => subs.delete(cb); }, () => state);
export const currentUser = () => state.user;
export const isStaff = (u) => u?.role === "admin" || u?.role === "team";

/** JSON request to our API. Throws an Error with .status and .code on failure. */
export async function request(method, url, body, { raw } = {}) {
  const opts = { method, credentials: "same-origin", headers: {} };
  if (raw) { opts.body = raw; opts.headers["Content-Type"] = raw.type || "application/octet-stream"; }
  else if (body !== undefined) { opts.body = JSON.stringify(body); opts.headers["Content-Type"] = "application/json"; }
  let r;
  try { r = await fetch(url, opts); }
  catch { const e = new Error("Could not reach the server. Check your connection."); e.status = 0; e.code = "offline"; throw e; }
  const data = await r.json().catch(() => ({}));
  if (!r.ok) {
    const e = new Error(data.error || "Request failed"); e.status = r.status; e.code = data.code; e.data = data;
    if (r.status === 403 && state.user && !url.startsWith("/api/auth/")) await checkSwitched();
    if (r.status === 401 && state.user && !url.startsWith("/api/auth/")) expired();
    throw e;
  }
  return data;
}

/** Refused although this page thinks it may: has another sign-in in this browser (they share one cookie) replaced ours?
 *  Staff get a sign-in box over the page (SwitchedLogin.jsx), so unsaved work survives. A client's page just reloads. */
let checking = null;
function checkSwitched() {
  return (checking ||= (async () => {
    try {
      const { user } = await request("GET", "/api/auth/me");
      const was = state.user;
      if (!was || (user.id === was.id && user.role === was.role)) return;
      if (isStaff(was)) set({ ...state, switched: user });
      else location.reload();
    } catch (e) { if (e.status === 401 && state.user) expired(); }
    finally { checking = null; }
  })());
}
/** Signing in again over the page. Only a login of the same kind may carry on with what is open here. */
export async function signInAgain(email, password) {
  const { user } = await request("POST", "/api/auth/staff/login", { email, password });
  if (user.role === state.user?.role) { set({ status: "ready", user }); return; }
  set({ ...state, switched: user });
  throw new Error(state.user?.role === "admin" ? "That is a team login. Sign in with an admin login to carry on." : "That is an admin login. Sign in with your team login to carry on.");
}
export const isSwitched = () => !!state.switched;
/** Runs f after the staff member has signed in again. */
export const onSwitchedBack = (f) => { let was = false; subs.add(() => { const now = isSwitched(); if (was && !now) f(); was = now; }); };

export async function loadMe() {
  try { set({ status: "ready", user: (await request("GET", "/api/auth/me")).user }); }
  catch { set({ status: "ready", user: null }); }
}

/** kind: "staff" or "client". Each posts to its own endpoint, which only accepts its own roles. */
export async function signIn(kind, email, password) {
  const { user } = await request("POST", `/api/auth/${kind}/login`, { email, password });
  set({ status: "ready", user });
  return user;
}

/** Client self sign-up. The server always creates a client account with no projects, and signs it in. */
export async function registerClient(name, email, password) {
  const { user } = await request("POST", "/api/auth/client/register", { name, email, password });
  set({ status: "ready", user });
  return user;
}

/** Sign in with Google (clients only): the server verifies Google's ID token. */
export async function googleSignIn(credential) {
  const { user } = await request("POST", "/api/auth/client/google", { credential });
  set({ status: "ready", user });
  return user;
}

/** First run: { needed, tokenRequired }. needed is false for good once the admin account exists. */
export const setupStatus = () => request("GET", "/api/auth/setup").catch(() => ({ needed: false }));

/** First run only: creates the admin account and signs it in. */
export async function setupAdmin(fields) {
  const { user } = await request("POST", "/api/auth/setup", fields);
  set({ status: "ready", user });
  return user;
}

/** Signs out and reloads, so nothing from the session stays in memory. */
export async function signOut() {
  const was = state.user;
  try { await request("POST", "/api/auth/logout"); } catch { /* the cookie is cleared server-side when reachable */ }
  location.replace(isStaff(was) ? "/studio-login" : "/client");
}

/** The session ended (expired, password changed, account disabled). Back to the right sign-in page. */
function expired() {
  const was = state.user;
  set({ status: "ready", user: null });
  location.replace(isStaff(was) ? "/studio-login?expired=1" : "/client?expired=1");
}
