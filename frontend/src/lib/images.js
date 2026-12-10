// Design images live in IndexedDB ("lspace" / "img"), exactly as in the original.
export const IMG = new Map();

const idb = new Promise((r) => {
  try {
    const q = indexedDB.open("lspace", 1);
    q.onupgradeneeded = () => q.result.createObjectStore("img");
    q.onsuccess = () => r(q.result);
    q.onerror = () => r(null);
  } catch (e) { r(null); }
});

export async function putImg(id, blob) {
  IMG.set(id, { blob, url: URL.createObjectURL(blob) });
  const db = await idb;
  try { db && db.transaction("img", "readwrite").objectStore("img").put(blob, id); } catch (e) {}
}

export const allFiles = (d) => [...d.floor, ...d.rooms.flatMap((r) => [...r.views, ...r.plans, ...r.finishes])];
export const listOf = (d, r, k) => (r < 0 ? d.floor : d.rooms[r][k]);

/** Loads any images of this deck that are not in memory yet. Returns true when something new was loaded. */
export async function loadImgs(d) {
  const db = await idb;
  if (!db) return false;
  let got = false;
  for (const f of allFiles(d)) {
    if (IMG.has(f.id)) continue;
    await new Promise((r) => {
      try {
        const q = db.transaction("img").objectStore("img").get(f.id);
        q.onsuccess = () => { if (q.result) { IMG.set(f.id, { blob: q.result, url: URL.createObjectURL(q.result) }); got = true; } r(); };
        q.onerror = r;
      } catch (e) { r(); }
    });
  }
  return got;
}
