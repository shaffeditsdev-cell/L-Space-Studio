// L-Space Studio service worker: makes the site installable and opens it fast.
// Data (/api) and private files (/uploads) always come from the server and are never stored here.
// Pages: network first (so every update shows at once), the last copy only when offline.
// /assets files have a hash in their name, so a stored copy never goes out of date.
const CACHE = "ls-shell-v1";
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));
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
