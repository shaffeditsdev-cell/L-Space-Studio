// Admin: the list of sign-in accounts (team and clients), shared by People > Logins and project pages.
import { useEffect, useSyncExternalStore } from "react";
import { request } from "./auth.js";

let state = { users: null, maxTeam: 60, err: "" };
const subs = new Set();
const set = (s) => { state = { ...state, ...s }; subs.forEach((f) => f()); };

export async function loadLogins() {
  try { const r = await request("GET", "/api/admin/users"); set({ users: r.users, maxTeam: r.maxTeam, err: "" }); }
  catch (e) { set({ err: e.message }); }
}
export function useLogins() {
  const s = useSyncExternalStore((cb) => { subs.add(cb); return () => subs.delete(cb); }, () => state);
  useEffect(() => { if (!state.users) loadLogins(); }, []);
  return s;
}

/** Client logins that have this project with one of its switches on (Quotation unless named). */
export const clientsSeeing = (jobId, cat = "quotation") => (state.users || []).filter((u) => u.role === "client" && u.active !== false && u.jobIds.includes(jobId) && u.share?.[jobId]?.[cat]);

export async function saveLogin(id, patch) {
  const r = id ? await request("PATCH", "/api/admin/users/" + encodeURIComponent(id), patch) : await request("POST", "/api/admin/users", patch);
  await loadLogins();
  return r.user;
}
export async function removeLogin(id) { await request("DELETE", "/api/admin/users/" + encodeURIComponent(id)); await loadLogins(); }

/** A random password the admin can pass on; the person can change it after signing in. */
export function suggestPassword() {
  const a = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789", b = crypto.getRandomValues(new Uint8Array(14));
  return [...b].map((x) => a[x % a.length]).join("");
}
