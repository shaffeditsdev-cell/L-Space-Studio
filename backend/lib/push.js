// Notifications on phones and computers (Web Push), for admins who tapped "Turn on reminders" on that device.
// The server's keys are made once and kept with the other private data, so nothing has to be set up by hand.
import * as webpush from "web-push";
import { jsonFile } from "./jsonFile.js";
import { findById } from "./users.js";

const store = jsonFile("push.json", () => ({ keys: null, subs: [] }));
const SUBJECT = "https://studio.lspace.in"; // who runs this server, for the push services
// Only the browsers' own push services: the server must not be made to call any other address.
const HOSTS = /^(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|([\w-]+\.)*push\.apple\.com|([\w-]+\.)*notify\.windows\.com)$/;
const MAX_EACH = 10;

export async function publicKey() {
  if (!store.get().keys) await store.set({ ...store.get(), keys: webpush.generateVAPIDKeys() });
  return store.get().keys.publicKey;
}
const okUrl = (s) => { try { const u = new URL(s); return u.protocol === "https:" && !u.port && HOSTS.test(u.hostname); } catch { return false; } };

export async function addSub(u, s) {
  const k = s?.keys || {};
  if (typeof s?.endpoint !== "string" || s.endpoint.length > 1000 || !okUrl(s.endpoint) || ![k.p256dh, k.auth].every((x) => typeof x === "string" && /^[\w+/=-]{10,200}$/.test(x)))
    throw Object.assign(new Error("This browser cannot get reminders"), { status: 400, code: "bad_request" });
  const rest = store.get().subs.filter((x) => x.endpoint !== s.endpoint), mine = rest.filter((x) => x.uid === u.id);
  const old = new Set(mine.slice(0, Math.max(0, mine.length - MAX_EACH + 1)));
  await store.set({ ...store.get(), subs: [...rest.filter((x) => !old.has(x)), { uid: u.id, endpoint: s.endpoint, keys: { p256dh: k.p256dh, auth: k.auth } }] });
}
export const dropSub = (endpoint) => store.set({ ...store.get(), subs: store.get().subs.filter((x) => x.endpoint !== endpoint) });

export async function sendToAdmins(msg) {
  const { keys, subs } = store.get(), to = subs.filter((s) => { const u = findById(s.uid); return u && u.role === "admin" && u.active !== false; });
  if (!keys || !to.length) return;
  await Promise.all(to.map(async (s) => {
    try { await webpush.sendNotification({ endpoint: s.endpoint, keys: s.keys }, JSON.stringify(msg), { vapidDetails: { subject: SUBJECT, ...keys }, TTL: 6 * 3600, urgency: "high", timeout: 10e3 }); }
    catch (e) { if (e.statusCode === 404 || e.statusCode === 410) await dropSub(s.endpoint); else console.error("Push not delivered:", e.statusCode || e.message); }
  }));
}
