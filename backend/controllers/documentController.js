// Admin only (checked in routes/documents.js): PDF documents attached to studio records.
import { SECTIONS, MAX_BYTES, isPdf, cleanRef, listDocs, findDoc, addDoc, updateDoc, removeDoc, readDoc, pdfHeaders, clientSwitch } from "../lib/documents.js";
import { jobExists } from "../lib/studio.js";
import { openToClients } from "../lib/clientAccess.js";

const bad = (res, error) => res.status(400).json({ error, code: "bad_request" });
const notFound = (res) => res.status(404).json({ error: "Not found", code: "not_found" });

/** GET /api/docs?section=&job=&ref=&all=1 */
export function list(req, res) {
  const { section, job, ref, all } = req.query;
  if (section && !SECTIONS.includes(section)) return bad(res, "Unknown section");
  const jobId = cleanRef(job), r = cleanRef(ref);
  if (jobId === null || r === null) return bad(res, "Bad record id");
  res.set("Cache-Control", "no-store").json({ docs: listDocs({ section, jobId, ref: r, all: all === "1" }) });
}

/** POST /api/docs?section=&job=&ref=&cat=&name=   body: the raw PDF (application/pdf) */
export async function upload(req, res, next) {
  try {
    const { section, job, ref, cat, name } = req.query;
    if (!SECTIONS.includes(section)) return bad(res, "Unknown section");
    const jobId = cleanRef(job), r = cleanRef(ref);
    if (jobId === null || r === null) return bad(res, "Bad record id");
    if (jobId && !jobExists(jobId)) return bad(res, "That project no longer exists. Refresh and try again.");
    if (!Buffer.isBuffer(req.body) || !req.body.length) return bad(res, "Choose a PDF file");
    if (req.body.length > MAX_BYTES) return res.status(413).json({ error: "PDFs can be up to 50 MB", code: "too_large" });
    if (!isPdf(req.body)) return bad(res, "That file is not a PDF");
    res.status(201).json({ doc: await addDoc({ section, jobId, ref: r, cat, name, bytes: req.body }) });
  } catch (e) { next(e); }
}

/** PATCH /api/docs/:id  { name?, cat?, client? }
 *  Ticking "Client can see this" also opens the matching sharing switch for the project's clients;
 *  the reply lists them in `clients` ([] when no client login has the project). */
export async function edit(req, res, next) {
  try {
    const { name, cat, client } = req.body || {};
    if ([name, cat].some((v) => v != null && typeof v !== "string") || (client != null && typeof client !== "boolean")) return bad(res, "Bad document details");
    const d = updateDoc(req.params.id, { name, cat, client });
    if (!d) return notFound(res);
    const k = d.client && d.jobId ? clientSwitch(d) : null;
    return res.json({ doc: d, ...(k ? { clients: await openToClients(d.jobId, k) } : {}) });
  } catch (e) { next(e); }
}

/** DELETE /api/docs/:id */
export async function remove(req, res, next) {
  try { return (await removeDoc(req.params.id)) ? res.json({ ok: true }) : notFound(res); }
  catch (e) { next(e); }
}

/** GET /api/docs/:id/file[?download=1] */
export async function file(req, res, next) {
  try {
    const d = findDoc(req.params.id);
    if (!d) return notFound(res);
    const buf = await readDoc(d);
    if (!buf) return notFound(res);
    res.set(pdfHeaders(d, !!req.query.download)).send(buf);
  } catch (e) { next(e); }
}
