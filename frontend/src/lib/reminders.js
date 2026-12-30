// The To do List as this page knows it, and reminders on this device.
// One request also brings the minutes with new client comments, so the menu, Overview and the project tab stay up to date.
import { useSyncExternalStore } from "react";
import { request } from "./auth.js";
import { toast } from "./fx.js";

let state = { items: null, waiting: [], err: "" };
const subs = new Set();
const set = (s) => { state = { ...state, ...s }; subs.forEach((f) => f()); };
export const useReminders = () => useSyncExternalStore((cb) => { subs.add(cb); return () => subs.delete(cb); }, () => state);

/** India time, as the server counts it. */
export const dueAt = (r) => Date.parse(`${r.date}T${r.time}:00+05:30`);
export const clock = (t) => { if (!t) return ""; const h = +t.slice(0, 2); return `${h % 12 || 12}:${t.slice(3)} ${h < 12 ? "am" : "pm"}`; };
export const byTime = (a, b) => dueAt(a) - dueAt(b);

const told = new Set();
/** While the app is open, what has just become due also shows on the page. */
function tell() {
  const now = Date.now();
  for (const r of state.items || []) { const k = r.id + r.date + r.time, d = dueAt(r); if (!r.done && d <= now && now - d < 90e3 && !told.has(k)) { told.add(k); toast(`Reminder: ${r.title}`); } }
}
export async function loadReminders() {
  try { set({ ...(await request("GET", "/api/reminders")), err: "" }); tell(); }
  catch (e) { if (e.status !== 401) set({ err: e.message }); }
}
/** Keeps the list fresh while the studio is open. Returns how to stop. */
export function watchReminders() {
  loadReminders();
  const a = setInterval(loadReminders, 30e3), b = setInterval(tell, 10e3);
  addEventListener("focus", loadReminders);
  return () => { clearInterval(a); clearInterval(b); removeEventListener("focus", loadReminders); };
}
/** Saves a change and shows the new list. Throws when it could not be saved. */
export async function saveReminder(method, path, body) { set({ ...(await request(method, "/api/reminders" + path, body)), err: "" }); }

/* ---------- notifications on this device ---------- */
const can = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
const iPhone = () => /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform == "MacIntel" && navigator.maxTouchPoints > 1);
const installed = () => matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
const bytes = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
const reg = async () => (await navigator.serviceWorker.getRegistration()) || null;

/** "on", "off", "blocked", "install" (an iPhone needs the app on its Home Screen first) or "none". */
export async function pushState() {
  if (!can()) return iPhone() && !installed() ? "install" : "none";
  if (Notification.permission == "denied") return "blocked";
  const r = await reg(), s = r && (await r.pushManager.getSubscription());
  if (!r) return "none";
  return s && Notification.permission == "granted" ? "on" : "off";
}
export async function pushOn() {
  if ((await Notification.requestPermission()) != "granted") throw new Error("Notifications were not allowed on this device");
  const r = await reg(), { key } = await request("GET", "/api/reminders/push"), want = bytes(key);
  let s = await r.pushManager.getSubscription();
  const has = s?.options?.applicationServerKey && new Uint8Array(s.options.applicationServerKey);
  if (s && !(has && has.length == want.length && has.every((x, i) => x == want[i]))) { await s.unsubscribe(); s = null; }
  s ||= await Promise.race([r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: want }), new Promise((_, no) => setTimeout(() => no(new Error("This device did not answer. Check the internet and try again.")), 25e3))]);
  await request("POST", "/api/reminders/push", s.toJSON());
}
/** Also run at sign-out, so a signed-out device gets nothing. */
export async function pushOff() {
  const s = can() && (await (await reg())?.pushManager.getSubscription());
  if (!s) return;
  await request("POST", "/api/reminders/push/off", { endpoint: s.endpoint }).catch(() => {});
  await s.unsubscribe();
}
/** The browser may renew its address by itself, and another admin may have signed in here: tell the server again. */
export async function pushRenew() { try { if ((await pushState()) == "on") await pushOn(); } catch { /* the button on the page still works */ } }
