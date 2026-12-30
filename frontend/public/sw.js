// L-Space Studio service worker: makes the site installable and opens it fast.
// Data (/api) and private files (/uploads) always come from the server and are never stored here.
// Pages: network first (so every update shows at once), the last copy only when offline.
// /assets files have a hash in their name, so a stored copy never goes out of date.
const CACHE = "ls-shell-v2";
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));
// Reminders from the To do List (backend/lib/push.js). A tap opens the list in the app.
self.addEventListener("push", (e) => {
  let d = {};
  try { d = e.data.json(); } catch { /* show the plain one */ }
  e.waitUntil(self.registration.showNotification(d.title || "LSPACE reminder", { body: d.body || "", tag: d.tag, icon: "/icons/icon-192.png", badge: "/icons/icon-192.png", data: { url: d.url || "/todo" } }));
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = new URL(e.notification.data?.url || "/todo", location.origin).href;
  e.waitUntil((async () => {
    const w = (await self.clients.matchAll({ type: "window", includeUncontrolled: true }))[0];
    if (w) { try { await w.focus(); await w.navigate(url); return; } catch { /* open a new one */ } }
    await self.clients.openWindow(url);
  })());
});
self.addEventListener("fetch", (e) => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== "GET" || u.origin !== location.origin || /^\/(api|uploads)\//.test(u.pathname)) return;
  if (r.mode === "navigate") {
    e.respondWith(fetch(r).then((res) => {
      if (res.ok && !res.redirected) { const c = res.clone(); caches.open(CACHE).then((x) => x.put("/", c)); }
      return res;
    }).catch(async () => (await caches.match("/")) || Response.error()));
    return;
  }
  if (/^\/(assets|icons)\//.test(u.pathname)) {
    e.respondWith(caches.match(r).then((hit) => hit || fetch(r).then((res) => {
      if (res.ok) { const c = res.clone(); caches.open(CACHE).then((x) => x.put(r, c)); }
      return res;
    })));
  }
});
