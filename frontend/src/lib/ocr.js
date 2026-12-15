// The free bill reader's first half: reads the text off a bill photo in the browser with Tesseract OCR.
// Its files are served by the app itself (public/ocr, see scripts/copy-ocr.mjs): no key, no cost,
// and the photo never leaves the device. The English data (~3 MB) is downloaded once, then cached.
import { parseBill, mergeBills } from "./billText.js";
import { flatten } from "./imgClean.js";

const BASE = (import.meta.env.BASE_URL || "/") + "ocr";
let worker = null;

function getWorker() {
  if (!worker) worker = import("tesseract.js").then(({ createWorker }) =>
    createWorker("eng", 1, { workerPath: BASE + "/worker.min.js", corePath: BASE + "/core", langPath: BASE + "/lang", gzip: true }),
  ).catch((e) => { worker = null; throw e; });
  return worker;
}

/** Big enough for small print, grey, with shadows and paper colour evened out (lib/imgClean.js). */
async function prepare(file) {
  const img = await createImageBitmap(file);
  const long = Math.max(img.width, img.height), k = long < 1800 ? Math.min(2, 1800 / long) : Math.min(1, 2600 / long);
  const c = document.createElement("canvas");
  const w = (c.width = Math.round(img.width * k)), h = (c.height = Math.round(img.height * k));
  const x = c.getContext("2d", { willReadFrequently: true });
  x.imageSmoothingEnabled = true; x.imageSmoothingQuality = "high";
  x.fillStyle = "#fff"; x.fillRect(0, 0, w, h);
  x.drawImage(img, 0, 0, w, h);
  const px = x.getImageData(0, 0, w, h), d = px.data, g = new Uint8Array(w * h);
  for (let i = 0; i < g.length; i++) g[i] = (d[i * 4] * 299 + d[i * 4 + 1] * 587 + d[i * 4 + 2] * 114) / 1000;
  const f = flatten(g, w, h);
  for (let i = 0; i < g.length; i++) d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = f[i];
  x.putImageData(px, 0, 0);
  return c;
}

/** Bill photo -> bill fields (same shape the AI returns), plus `confidence` (0-100) of the text reading.
 *  Reads twice (automatic layout, then one block of text) and keeps the best of both. */
export async function readBillFree(file) {
  const w = await getWorker(), page = await prepare(file);
  await w.setParameters({ tessedit_pageseg_mode: "3", preserve_interword_spaces: "1" });
  const a = (await w.recognize(page)).data;
  await w.setParameters({ tessedit_pageseg_mode: "6" });
  const b = (await w.recognize(page)).data;
  const r = mergeBills(parseBill(a.text), parseBill(b.text));
  r.confidence = Math.round(Math.max(a.confidence || 0, b.confidence || 0));
  return r;
}
