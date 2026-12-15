// PDF documents the admin attaches to records: lead briefs, project documents, design proposals, schedule
// attachments, invoices / quotations / receipts, financial statements and people's agreements.
//
// The list (names, dates, sizes, links) is one JSON document saved through lib/storage.js; the PDFs themselves
// go in the private "documents" bucket (backend/data/documents, S3 documents/ or a Supabase Storage bucket).
// Every document is admin-only. A document linked to a project can also be shown to that project's clients
// (client: true), and then only while the matching category is switched on for them in People › Sharing.
import { jsonFile } from "./jsonFile.js";
import { blobPut, blobGet, blobRemove } from "./storage.js";
import { newId } from "./studio.js";
import { sniff } from "./shares.js";

const store = jsonFile("documents.json", () => ({ docs: [] }));

export const SECTIONS = ["leads", "projects", "designs", "schedule", "billing", "money", "people"];
export const MAX_BYTES = 50 * 1024 * 1024;
export const isPdf = (bytes) => sniff("application/pdf", bytes);

const clean = (v, max) => String(v ?? "").replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, max);
/** Record ids come from the studio data (project ids, deck ids, person ids): short and plain. */
export const cleanRef = (v) => { const s = String(v ?? "").trim(); return /^[\w:-]{0,60}$/.test(s) ? s : null; };

export const allDocs = () => store.get().docs;
export const findDoc = (id) => allDocs().find((d) => d.id === id) || null;
const fileName = (d) => d.id + ".pdf";
export const readDoc = (d) => blobGet("documents", fileName(d));

/** Filters: section, jobId, ref. A projects listing with all=true returns every section's documents for that project. */
export function listDocs({ section, jobId, ref, all } = {}) {
  return allDocs()
    .filter((d) => (all && jobId ? d.jobId === jobId : (!section || d.section === section) && (!jobId || d.jobId === jobId) && (ref == null || ref === "" || d.ref === ref)))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function addDoc({ section, jobId, ref, cat, name, bytes }) {
  const d = {
    id: newId("pd_"),
    section,
    jobId: jobId || "",
    ref: ref || "",
    cat: clean(cat, 40),
    name: clean(name, 120).replace(/\.pdf$/i, "") || "Document",
    size: bytes.length,
    client: false,
    createdAt: new Date().toISOString(),
  };
  await blobPut("documents", fileName(d), bytes, "application/pdf"); // store the file first, then list it
  store.set({ docs: [...allDocs(), d] });
  return d;
}

export function updateDoc(id, { name, cat, client }) {
  const d = findDoc(id);
  if (!d) return null;
  if (name != null) d.name = clean(name, 120).replace(/\.pdf$/i, "") || d.name;
  if (cat != null) d.cat = clean(cat, 40);
  if (client != null) d.client = !!client && !!d.jobId && d.section !== "people"; // people's documents never go to clients
  store.save();
  return d;
}

export async function removeDoc(id) {
  const d = findDoc(id);
  if (!d) return false;
  store.set({ docs: allDocs().filter((x) => x.id !== id) });
  await blobRemove("documents", fileName(d));
  return true;
}

/* ---------- clients ---------- */
/** Which People › Sharing switch decides whether a client may see this document. null: never. */
export function clientSwitch(d) {
  if (d.section === "people") return null;
  if (d.section === "schedule") return "schedule";
  if (d.section === "money") return "payments";
  if (d.section === "billing") return /quot/i.test(d.cat) ? "quotation" : /receipt|payment/i.test(d.cat) ? "payments" : "invoice";
  return "designs"; // leads, projects, designs: "Designs and files"
}

/** May this client open this document? Starts from the client's own account, never from the request. */
export function clientMayOpenDoc(u, d) {
  if (!d || !d.client || !d.jobId || !(u.jobIds || []).includes(d.jobId)) return false;
  const k = clientSwitch(d);
  return !!k && u.share?.[d.jobId]?.[k] === true;
}

/** The documents a client may see on one project, in the same shape as shared design files. */
export const clientDocs = (u, jobId) => allDocs()
  .filter((d) => d.jobId === jobId && clientMayOpenDoc(u, d))
  .map((d) => ({ id: d.id, title: d.name, mime: "application/pdf", size: d.size, createdAt: d.createdAt }));

/** Headers for sending a PDF: inline to preview, attachment to download. Safe file name in both forms. */
export function pdfHeaders(d, download) {
  const base = d.name.replace(/[^\w .()-]/g, "").trim() || "Document";
  return {
    "Content-Type": "application/pdf",
    "Content-Disposition": `${download ? "attachment" : "inline"}; filename="${base}.pdf"; filename*=UTF-8''${encodeURIComponent(d.name)}.pdf`,
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
  };
}
