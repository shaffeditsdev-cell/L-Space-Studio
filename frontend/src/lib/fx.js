// Toast, confetti, downloads and image/PDF helpers shared by the screens.
import logoUrl from "../assets/logo.png";

// pdf.js is loaded only when a PDF is read or previewed, as in the original.
let pdfjs = null;
async function loadPdfjs() {
  if (!pdfjs) {
    const [lib, worker] = await Promise.all([import("pdfjs-dist"), import("pdfjs-dist/build/pdf.worker.min.js?url")]);
    lib.GlobalWorkerOptions.workerSrc = worker.default;
    pdfjs = lib;
  }
  return pdfjs;
}

/* ---------- toast ---------- */
const toastSubs = new Set();
let toastText = "", tm;
export function toast(t) {
  toastText = t;
  toastSubs.forEach((f) => f(toastText));
  clearTimeout(tm);
  tm = setTimeout(() => { toastText = ""; toastSubs.forEach((f) => f("")); }, 1800);
}
export const onToast = (f) => { toastSubs.add(f); return () => toastSubs.delete(f); };

/* ---------- confetti ---------- */
export function party() {
  if (matchMedia("(prefers-reduced-motion:reduce)").matches) return;
  for (let i = 0; i < 36; i++) {
    const e = document.createElement("i");
    e.className = "confetti";
    e.style.cssText = `left:${Math.random() * 100}%;background:${["#ee3482", "#1e2424", "#f8a9cb"][i % 3]};animation-delay:${Math.random() * 0.25}s;--x:${Math.random() * 120 - 60}px`;
    document.body.appendChild(e);
    setTimeout(() => e.remove(), 1600);
  }
}

/* ---------- downloads ---------- */
/** Saves a file. Uses Claude's download capability when the app runs inside Claude, otherwise a normal browser download. */
export async function saveFile(blob, filename) {
  let dl = null;
  try { dl = window.claude ? await window.claude.use("downloads") : null; } catch (e) {}
  if (dl) { await dl.save({ filename, data: blob }); return "saved"; }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  return "downloaded";
}

/* ---------- logo ---------- */
export { logoUrl };
let logoBytes = null;
export async function getLogoBytes() {
  if (!logoBytes) logoBytes = await (await fetch(logoUrl)).arrayBuffer();
  return logoBytes;
}
export const logoImg = new Image();
logoImg.src = logoUrl;

/* ---------- images and PDFs ---------- */
export async function shrink(file) {
  const img = await createImageBitmap(file), k = Math.min(1, 1600 / Math.max(img.width, img.height)), c = document.createElement("canvas");
  c.width = img.width * k; c.height = img.height * k;
  c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
  return new Promise((r) => c.toBlob(r, "image/jpeg", 0.85));
}
export async function toJpeg(src, w, h) {
  const k = Math.min(1, 2000 / Math.max(w, h)), c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
  const x = c.getContext("2d");
  x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.drawImage(src, 0, 0, c.width, c.height);
  return new Promise((r) => c.toBlob(r, "image/jpeg", 0.88));
}
export async function pdfCanvases(data, max, width) {
  const doc = await (await loadPdfjs()).getDocument({ data }).promise, out = [];
  for (let n = 1; n <= Math.min(doc.numPages, max); n++) {
    const p = await doc.getPage(n), v = p.getViewport({ scale: width / p.getViewport({ scale: 1 }).width }), c = document.createElement("canvas");
    c.width = v.width; c.height = v.height;
    await p.render({ canvasContext: c.getContext("2d"), viewport: v }).promise;
    out.push(c);
  }
  return out;
}
/**
 * Turns a PDF into JPEG pages one at a time (each canvas is freed before the next page), so large drawings
 * also work on phones and iPads, which run out of canvas memory when every page is kept.
 * Calls onPage(jpegBlob, pageNumber, pagesToRead) for each page; returns { pages: total pages in the file, read }.
 */
export async function pdfToJpegs(data, max, width, onPage) {
  const doc = await (await loadPdfjs()).getDocument({ data }).promise, n = Math.min(doc.numPages, max);
  try {
    for (let i = 1; i <= n; i++) {
      const p = await doc.getPage(i), v = p.getViewport({ scale: width / p.getViewport({ scale: 1 }).width }), c = document.createElement("canvas");
      c.width = Math.round(v.width); c.height = Math.round(v.height);
      const x = c.getContext("2d");
      x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height);
      await p.render({ canvasContext: x, viewport: v }).promise;
      const blob = await toJpeg(c, c.width, c.height);
      c.width = c.height = 0; p.cleanup();
      if (!blob) throw new Error("page " + i);
      await onPage(blob, i, n);
    }
  } finally { doc.destroy(); }
  return { pages: doc.numPages, read: n };
}
export const blobToDataUrl = (blob) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(blob); });
