// The free bill reader's first half: reads the text off a bill photo in the browser with Tesseract OCR.
// Its files are served by the app itself (public/ocr, see scripts/copy-ocr.mjs): no key, no cost,
// and the photo never leaves the device. The English data (~3 MB) is downloaded once, then cached.
import { parseBill } from "./billText.js";

const BASE = (import.meta.env.BASE_URL || "/") + "ocr";
let worker = null;

function getWorker() {
  if (!worker) worker = import("tesseract.js").then(async ({ createWorker, PSM }) => {
    const w = await createWorker("eng", 1, { workerPath: BASE + "/worker.min.js", corePath: BASE + "/core", langPath: BASE + "/lang", gzip: true });
    await w.setParameters({ tessedit_pageseg_mode: PSM.AUTO, preserve_interword_spaces: "1" });
    return w;
  }).catch((e) => { worker = null; throw e; });
  return worker;
}

/** Grey, and big enough for small print (Tesseract reads text best at roughly 30 px letter height). */
async function prepare(file) {
  const img = await createImageBitmap(file);
  const long = Math.max(img.width, img.height), k = long < 1800 ? Math.min(2, 1800 / long) : Math.min(1, 2600 / long);
  const c = document.createElement("canvas");
  c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
  const x = c.getContext("2d");
  x.filter = "grayscale(1) contrast(1.25)";
  x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height);
  x.drawImage(img, 0, 0, c.width, c.height);
  return c;
}

/** Bill photo -> bill fields (same shape the AI returns), plus `confidence` (0-100) of the text reading. */
export async function readBillFree(file) {
  const w = await getWorker();
  const { data } = await w.recognize(await prepare(file));
  const r = parseBill(data.text);
  r.confidence = Math.round(data.confidence || 0);
  r.text = data.text;
  return r;
}
