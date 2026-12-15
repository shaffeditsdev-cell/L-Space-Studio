// Copies the free bill reader's files (Tesseract OCR: worker, engine, English data) into public/ocr,
// so the app serves them itself: no outside download, and bill photos never leave the browser.
// Runs before every dev start and build (package.json). public/ocr is not committed.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const nm = (p) => path.join(root, "node_modules", p);
const out = path.join(root, "public", "ocr");
const copy = (from, to) => { fs.mkdirSync(path.dirname(to), { recursive: true }); fs.copyFileSync(from, to); };

copy(nm("tesseract.js/dist/worker.min.js"), path.join(out, "worker.min.js"));
for (const f of fs.readdirSync(nm("tesseract.js-core")))
  if (/^tesseract-core(-simd|-relaxedsimd)?-lstm\.wasm\.js$/.test(f)) copy(nm("tesseract.js-core/" + f), path.join(out, "core", f));
copy(nm("@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz"), path.join(out, "lang", "eng.traineddata.gz"));
console.log("free bill reader files ready in public/ocr");
