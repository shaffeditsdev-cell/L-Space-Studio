// Design images. Each file of a presentation is { id, name, url }: the picture is stored on the server
// (POST /api/uploads, served from /uploads/…, staff only) so every device and every admin sees it.
// IndexedDB ("lspace" / "img") stays as a local cache, and holds pictures added before they were uploaded.
import { uploadImage } from "./api.js";

export const IMG = new Map();

const idb = new Promise((r) => {
  try {
    const q = indexedDB.open("lspace", 1);
    q.onupgradeneeded = () => q.result.createObjectStore("img");
    q.onsuccess = () => r(q.result);
    q.onerror = () => r(null);
  } catch (e) { r(null); }
});

async function cache(id, blob) {
  const db = await idb;
  try { db && db.transaction("img", "readwrite").objectStore("img").put(blob, id); } catch (e) {}
}

export async function putImg(id, blob) {
  IMG.set(id, { blob, url: URL.createObjectURL(blob) });
  await cache(id, blob);
}

export const allFiles = (d) => [...d.floor, ...d.rooms.flatMap((r) => [...r.views, ...r.plans, ...r.finishes])];
export const listOf = (d, r, k) => (r < 0 ? d.floor : d.rooms[r][k]);
/** What an <img> shows: the picture in memory, else the server copy. "" when this device has neither. */
export const imgSrc = (f) => IMG.get(f.id)?.url || f.url || "";

const fromIdb = async (id) => {
  const db = await idb;
  if (!db) return null;
  return new Promise((r) => {
    try { const q = db.transaction("img").objectStore("img").get(id); q.onsuccess = () => r(q.result || null); q.onerror = () => r(null); }
    catch (e) { r(null); }
  });
};

/** Loads any images of this deck that are not in memory yet (local cache first, then the server). True when something new was loaded. */
export async function loadImgs(d) {
  let got = false;
  await Promise.all(allFiles(d).map(async (f) => {
    if (IMG.has(f.id)) return;
    let blob = await fromIdb(f.id);
    if (!blob && f.url) {
      try {
        const r = await fetch(f.url, { credentials: "same-origin" });
        if (r.ok) { blob = await r.blob(); cache(f.id, blob); }
      } catch (e) {}
    }
    if (blob && !IMG.has(f.id)) { IMG.set(f.id, { blob, url: URL.createObjectURL(blob) }); got = true; }
  }));
  return got;
}

/** Uploads a picture and returns its server URL. */
export const sendImg = (blob) => uploadImage(blob.type ? blob : new Blob([blob], { type: "image/jpeg" }));

/**
 * Pictures added before design images were stored on the server live only in the browser that added them.
 * When that browser opens the presentation, upload them so other devices can see them. Returns how many were sent.
 */
const sending = new Map(); // id → upload in progress, so a picture is never sent twice at once
export async function uploadMissing(d) {
  let sent = 0;
  for (const f of allFiles(d)) {
    if (f.url || !IMG.has(f.id)) continue;
    if (!sending.has(f.id)) sending.set(f.id, sendImg(IMG.get(f.id).blob).finally(() => setTimeout(() => sending.delete(f.id), 60000)));
    try { const url = await sending.get(f.id); if (!f.url) { f.url = url; sent++; } } catch (e) { break; }
  }
  return sent;
}
