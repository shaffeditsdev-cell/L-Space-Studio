// PDF documents on a record (lead, project, design, schedule, billing, money, person).
// Upload PDF (several at once, or drop files on the box), then each file shows its name, date and size with
// Preview, Download and Delete. Files are stored on the server (backend/lib/documents.js), so they are there
// after a refresh and on every device. Admin only; a project's document can be shown to its clients.
import { useEffect, useRef, useState } from "react";
import { request } from "../lib/auth.js";
import { toast, pdfCanvases } from "../lib/fx.js";
import { H2 } from "./ui.jsx";
import { ui, commit } from "../store/db.js";
import { go } from "../lib/nav.js";
import "../styles/docs.css";

const MAX = 50 * 1024 * 1024;
const SECTION_NAME = { leads: "Lead", projects: "Project", designs: "Design", schedule: "Schedule", billing: "Billing", money: "Money", people: "People" };
export const fmtSize = (n) => (n >= 1048576 ? (n / 1048576).toFixed(1) + " MB" : Math.max(1, Math.round(n / 1024)) + " KB");
const fmtDate = (iso) => new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
const fileUrl = (d, download) => `/api/docs/${encodeURIComponent(d.id)}/file${download ? "?download=1" : ""}`;
const isPdfFile = (f) => f.type == "application/pdf" || /\.pdf$/i.test(f.name);

/** After sharing something with a project's clients: who sees it now, or why nobody does. */
export function ShareNote({ clients, what = "it" }) {
  if (!clients) return null;
  if (clients.length) return <p className="m share-note" role="status">✓ {clients.map((c) => c.name || c.email).join(", ")} can see {what} on their client portal now.</p>;
  return <p className="warn share-note" role="status">No client can see {what} yet: this project is not shared with any client login.{" "}
    <button className="linkish" onClick={() => { ui.seg.people = "sharing"; commit(); go("/people"); }}>Open People › Sharing</button> to share the project with the client's login,
    or add the client's email to their profile in People › Clients.</p>;
}

const UploadIcon = () => <svg className="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V4M7.5 8.5 12 4l4.5 4.5M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3" /></svg>;

/** Pages drawn with pdf.js (already used for presentations), so it works on phones where PDFs do not open in a frame. */
function Preview({ d }) {
  const box = useRef();
  const [state, setState] = useState("Loading preview…");
  useEffect(() => {
    let gone = false;
    (async () => {
      try {
        const r = await fetch(fileUrl(d), { credentials: "same-origin" });
        if (!r.ok) throw new Error();
        const width = Math.min(1600, Math.round((box.current?.clientWidth || 600) * (devicePixelRatio || 1)));
        const pages = await pdfCanvases(await r.arrayBuffer(), 20, width);
        if (gone) return;
        box.current.replaceChildren(...pages.map((c, n) => { c.className = "docs-page"; c.setAttribute("role", "img"); c.setAttribute("aria-label", `Page ${n + 1}`); return c; }));
        setState(pages.length >= 20 ? "Showing the first 20 pages." : "");
      } catch { if (!gone) setState("Preview is not available for this file. Use Open or Download."); }
    })();
    return () => { gone = true; };
  }, [d.id]);
  return <div className="docs-preview">
    <div className="docs-pages" ref={box} />
    <p className="m" role="status">{state} <a href={fileUrl(d)} target="_blank" rel="noopener">Open full PDF</a></p>
  </div>;
}

/**
 * section   leads | projects | designs | schedule | billing | money | people
 * jobId     the project (or lead) the documents belong to
 * refId     a sub-record: a design presentation or a person
 * all       list every section's documents for jobId (the project's Documents section)
 * cats      document types to pick from, e.g. ["Invoice", "Quotation", "Receipt"]
 * jobs      [[jobId, label], ...] to link a document to a project (Money)
 */
export function Docs({ section, jobId = "", refId = "", all = false, title = "Documents", hint, cats, jobs, heading = true }) {
  const [list, setList] = useState(null);
  const [busy, setBusy] = useState("");
  const [cat, setCat] = useState(cats?.[0] || "");
  const [pick, setPick] = useState("");
  const [open, setOpen] = useState("");
  const [drag, setDrag] = useState(false);
  const [shared, setShared] = useState(null); // { id, clients } after ticking "Client can see this"
  const input = useRef();
  const q = new URLSearchParams({ ...(all ? { all: "1" } : { section }), ...(jobId ? { job: jobId } : {}), ...(refId ? { ref: refId } : {}) }).toString();

  const load = () => request("GET", "/api/docs?" + q).then((r) => setList(r.docs), (e) => { setList([]); toast(e.message); });
  useEffect(() => { load(); }, [q]);
  useEffect(() => { if (cats?.length && !cats.includes(cat)) setCat(cats[0]); }, [cats?.join("|")]);

  async function upload(files) {
    const pdfs = [...files].filter(isPdfFile), big = pdfs.filter((f) => f.size > MAX), ok = pdfs.filter((f) => f.size <= MAX && f.size > 0);
    if (pdfs.length < files.length) toast("Only PDF files can be uploaded here");
    if (big.length) toast(`${big.map((f) => f.name).join(", ")}: PDFs can be up to 50 MB`);
    let done = 0;
    for (const [n, f] of ok.entries()) {
      setBusy(`Uploading ${ok.length > 1 ? `${n + 1} of ${ok.length}` : f.name}…`);
      const p = new URLSearchParams({ section, ...(jobId || pick ? { job: jobId || pick } : {}), ...(refId ? { ref: refId } : {}), ...(cat ? { cat } : {}), name: f.name });
      try { await request("POST", "/api/docs?" + p, undefined, { raw: new Blob([f], { type: "application/pdf" }) }); done++; }
      catch (e) { toast(`${f.name}: ${e.message}`); }
    }
    setBusy("");
    if (input.current) input.current.value = "";
    if (done) { toast(done == 1 ? "PDF uploaded" : `${done} PDFs uploaded`); load(); }
  }

  async function remove(d) {
    if (!confirm(`Delete "${d.name}"? This cannot be undone.`)) return;
    try { await request("DELETE", "/api/docs/" + encodeURIComponent(d.id)); toast("Document deleted"); if (open == d.id) setOpen(""); load(); }
    catch (e) { toast(e.message); }
  }

  async function setClient(d, client) {
    try {
      const r = await request("PATCH", "/api/docs/" + encodeURIComponent(d.id), { client });
      setShared(client ? { id: d.id, clients: r.clients || [] } : null);
      toast(client ? (r.clients?.length ? "Shared with the client" : "Not visible yet: no client login has this project") : "Hidden from the client");
      load();
    }
    catch (e) { toast(e.message); }
  }

  const drop = (e) => { e.preventDefault(); setDrag(false); if (!busy && e.dataTransfer.files.length) upload(e.dataTransfer.files); };
  return <section className="docs" aria-label={title}>
    {heading && <div className="row docs-head"><H2 text="Documents">{title}</H2></div>}
    <div className={"card docs-box" + (drag ? " drag" : "")} onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)} onDrop={drop}>
      <div className="docs-bar">
        {cats?.length > 0 && <label>Type<select value={cat} onChange={(e) => setCat(e.target.value)}>{cats.map((c) => <option key={c}>{c}</option>)}</select></label>}
        {jobs && !jobId && <label>Project<select value={pick} onChange={(e) => setPick(e.target.value)}><option value="">General or office</option>{jobs.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></label>}
        <button className="p docs-up" onClick={() => input.current.click()} disabled={!!busy}><UploadIcon />Upload PDF</button>
        <input ref={input} type="file" accept="application/pdf,.pdf" multiple hidden onChange={(e) => e.target.files.length && upload(e.target.files)} />
      </div>
      <p className="m docs-hint" role="status">{busy || hint || "Choose one or more PDFs, or drop them here. Up to 50 MB each."}</p>
      {list == null ? <p className="m">Loading documents…</p> : !list.length ? <p className="m docs-empty">No documents yet.</p> : <ul className="docs-list">
        {list.map((d) => <li key={d.id}>
          <div className="docs-row">
            <span className="docs-type" aria-hidden="true">PDF</span>
            <span className="docs-info">
              <strong title={d.name}>{d.name}</strong>
              <small>{[d.cat, all && d.section != "projects" ? SECTION_NAME[d.section] : "", fmtDate(d.createdAt), fmtSize(d.size)].filter(Boolean).join(" · ")}</small>
            </span>
            <span className="docs-acts">
              <button aria-expanded={open == d.id} onClick={() => setOpen(open == d.id ? "" : d.id)}>{open == d.id ? "Close" : "Preview"}</button>
              <a className="btn" href={fileUrl(d, true)} download>Download</a>
              <button className="docs-del" onClick={() => remove(d)} aria-label={`Delete ${d.name}`}>Delete</button>
            </span>
          </div>
          {d.jobId && d.section != "people" && <label className="line check docs-client"><input type="checkbox" checked={!!d.client} onChange={(e) => setClient(d, e.target.checked)} /><span>Client can see this <small>(when the project's {d.section == "schedule" ? "Work schedule" : d.section == "money" ? "Payment information" : d.section == "billing" ? (/quot/i.test(d.cat) ? "Quotation" : /receipt|payment/i.test(d.cat) ? "Payment information" : "Invoice") : "Designs and files"} switch is on in People › Sharing)</small></span></label>}
          {shared?.id == d.id && d.client && <ShareNote clients={shared.clients} what="this PDF" />}
          {open == d.id && <Preview d={d} />}
        </li>)}
      </ul>}
    </div>
  </section>;
}
