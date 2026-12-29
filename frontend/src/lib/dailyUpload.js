// Sends photos and videos of the day's work, one after another, in small pieces (backend/lib/daily.js).
// The queue lives outside the page, so moving around the app does not stop an upload.
import { useSyncExternalStore } from "react";
import { request } from "./auth.js";
import { shrink } from "./fx.js";
import { shrinkVideo } from "./shrinkVideo.js";

const PIECE = 3 * 1024 * 1024, MAX_VIDEO = 300 * 1024 * 1024, MAX_PICKED = 2048 * 1024 * 1024; // a video may be this big before it is made smaller
let queue = [], running = false, n = 0;
const subs = new Set(), doneSubs = new Set();
const emit = () => { queue = [...queue]; subs.forEach((f) => f()); };
export const useUploads = () => useSyncExternalStore((cb) => { subs.add(cb); return () => subs.delete(cb); }, () => queue);
/** f runs after each finished file. Returns how to stop listening. */
export const onUploaded = (f) => { doneSubs.add(f); return () => doneSubs.delete(f); };

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const isVideo = (f) => f.type.startsWith("video/") || /\.(mp4|mov|m4v|webm|3gp)$/i.test(f.name);

/** Small JPEG of a picture or video frame. */
const small = (src, w, h) => new Promise((r) => {
  const k = Math.min(1, 480 / Math.max(w, h)), c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
  c.getContext("2d").drawImage(src, 0, 0, c.width, c.height); c.toBlob(r, "image/jpeg", 0.75);
});
/** A frame and the length of a video. Some phones cannot give one: the video is uploaded all the same. */
async function look(file) {
  const v = document.createElement("video"), url = URL.createObjectURL(file); let secs = 0;
  v.muted = true; v.playsInline = true; v.preload = "auto"; v.src = url;
  const on = (e) => new Promise((ok, no) => { v.addEventListener(e, ok, { once: true }); v.addEventListener("error", no, { once: true }); });
  const frame = async () => {
    await on("loadeddata"); if (Number.isFinite(v.duration)) secs = Math.round(v.duration);
    const at = on("seeked"); v.currentTime = Math.min(0.5, (v.duration || 1) / 2); await at;
    return v.videoWidth ? small(v, v.videoWidth, v.videoHeight) : null;
  };
  let thumb = null;
  try { thumb = await Promise.race([frame(), wait(8000).then(() => null)]); } catch { /* no picture */ }
  v.removeAttribute("src"); v.load(); URL.revokeObjectURL(url);
  return { thumb, secs };
}

/** Tries again when the connection drops; a real refusal is passed on at once. */
async function steady(f) {
  for (let k = 0; ; k++) {
    try { return await f(); }
    catch (e) { if ((e.status && e.status < 500) || k >= 5) throw e; await wait(Math.min(15000, 1000 * 2 ** k)); }
  }
}

async function send(x) {
  let body = x.file, thumb = null, secs = 0;
  if (x.kind == "photo") {
    try { body = await shrink(x.file); const b = await createImageBitmap(body); thumb = await small(b, b.width, b.height); }
    catch { throw new Error("This photo cannot be read on this device. Save it as JPG and try again."); }
  } else {
    x.look ||= await look(x.file); ({ thumb, secs } = x.look);
    if (!x.small) { // kept for "Try again"
      const how = shrinkVideo(x.file, (p) => { x.step = "Making it smaller"; x.pct = Math.min(99, Math.round(p * 100)); emit(); });
      x.halt = how.stop; x.small = (await how.done) || x.file; x.halt = null; x.step = ""; x.pct = 0; emit();
      if (x.stop) throw new Error("Stopped");
    }
    body = x.small;
    if (body.size > MAX_VIDEO) { x.big = true; throw new Error("This video is over 300 MB. Record a shorter one or trim it."); }
  }
  const { id } = await steady(() => request("POST", "/api/daily/uploads", { job: x.job, date: x.date, note: x.note, kind: x.kind, size: body.size, secs }));
  let at = 0;
  while (at < body.size) {
    if (x.stop) { request("DELETE", "/api/daily/uploads/" + id).catch(() => {}); throw new Error("Stopped"); }
    const part = new Blob([body.slice(at, at + PIECE)], { type: "application/octet-stream" });
    at = (await steady(() => request("PUT", `/api/daily/uploads/${id}?at=${at}`, undefined, { raw: part }))).at;
    x.pct = Math.min(99, Math.round((at / body.size) * 100)); emit();
  }
  await steady(() => request("POST", `/api/daily/uploads/${id}/finish`, undefined, { raw: thumb || new Blob([], { type: "image/jpeg" }) }));
}

async function run() {
  if (running) return;
  running = true; addEventListener("beforeunload", stay);
  let awake = null; try { awake = await navigator.wakeLock?.request("screen"); } catch { /* not allowed: fine */ }
  for (let x; (x = queue.find((y) => y.st == "wait"));) {
    x.st = "send"; emit();
    try { await send(x); x.st = "done"; x.pct = 100; x.file = x.small = null; doneSubs.forEach((f) => f(x)); }
    catch (e) { x.st = "bad"; x.err = e.message; x.step = ""; }
    if (x.stop) queue = queue.filter((y) => y != x);
    emit();
  }
  running = false; removeEventListener("beforeunload", stay); awake?.release?.().catch(() => {});
}
const stay = (e) => { e.preventDefault(); e.returnValue = ""; };

/** where: { job, label, date, note } */
export function addFiles(files, where) {
  queue = queue.filter((x) => x.st != "done");
  for (const file of files) {
    const kind = isVideo(file) ? "video" : "photo", x = { id: ++n, file, name: file.name, kind, ...where, pct: 0, st: "wait", err: "" };
    if (kind == "video" && file.size > MAX_PICKED) { x.st = "bad"; x.big = true; x.err = "This video is over 2 GB. Record a shorter one or trim it."; }
    queue.push(x);
  }
  emit(); run();
}
export const retry = (x) => { x.st = "wait"; x.err = ""; x.pct = 0; emit(); run(); };
export const dismiss = (x) => { if (x.st == "send") { x.stop = true; x.halt?.(); } else queue = queue.filter((y) => y != x); emit(); };
