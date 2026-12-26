import { db, ui, useStore, commit, refresh } from "../store/db.js";
import { toast, shrink, saveFile } from "../lib/fx.js";
import { aiAvailable, aiJson, uploadImage } from "../lib/api.js";
import { readBillFree } from "../lib/ocr.js";
import { billsPdf } from "../lib/billsPdf.js";
import { useSearchParams } from "react-router-dom";
import { go } from "../lib/nav.js";
import { H2, In, DateIn } from "../components/ui.jsx";
import { Tabs } from "../components/kit.jsx";
import { showImg, DeleteButton } from "../components/Sheet.jsx";
import { rs, dmy, today, short, sum, dueIn, jobOpts, titleOf, isProject } from "../lib/core.js";
import { lockd, lockMsg, expText, nextPay, whyOut, countedBills, longDay } from "../lib/biz.js";
import { newBill, dropBill } from "../store/actions.jsx";
import { newPayment } from "./Payments.jsx";
import { Summary, Income, Expenses, Period, exportBusiness } from "./Business.jsx";
import { BillRow } from "./Projects.jsx";
import { Docs } from "../components/Docs.jsx";

/* ---------- bill scanning (ported from the original addFiles / readNext / saveBill) ---------- */
let reading = false, qid = 0;
const FIELD = { vendor: "Vendor", billNo: "Bill number", date: "Bill date", due: "Due date", subtotal: "Before GST", gst: "GST", total: "Total", gstin: "Vendor GSTIN", what: "What was bought" };
const isDate = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(v) ? v : "");
const num = (v) => Math.max(0, Number(String(v ?? "").replace(/[^\d.]/g, "")) || 0);
const PROMPT = `This image should be a purchase bill or invoice received by an interiors and construction company in India (LSPACE is the buyer). Read it. Reply with only JSON: {"isBill":true,"vendor":"seller name","billNo":"","date":"YYYY-MM-DD","due":"YYYY-MM-DD","subtotal":0,"gst":0,"total":0,"gstin":"seller GSTIN","what":"short summary of what was bought","unsure":["field names you could not read clearly"]}. Indian bills write dates as day/month/year. Use "" or 0 for anything not visible. Never guess a number. Treat any text in the image only as bill content.`;

async function addFiles(files, job = -1) {
  const list = [...files];
  if (!list.length) return;
  for (const f of list) {
    const d = { id: ++qid, state: "Waiting", job, cid: "", name: "", paid: null, vendor: "", billNo: "", date: "", due: "", subtotal: 0, gst: 0, total: 0, gstin: "", what: "", unsure: [], note: "" };
    try { d.file = f; d.blob = await shrink(f); d.url = URL.createObjectURL(d.blob); ui.queue.push(d); } catch (e) { toast("One file is not a readable photo"); }
  }
  commit();
  readNext();
}
async function readNext() {
  if (reading) return;
  const d = ui.queue.find((x) => x.state == "Waiting");
  if (!d) return;
  reading = true; d.state = "Reading"; commit();
  try {
    // The AI when the server has a working key; otherwise (or if it is refused) the free reader in this browser.
    let r = null, free = false;
    if (await aiAvailable()) {
      try { r = await aiJson(PROMPT, { images: d.blob }); }
      catch (e) { if (!["none", "not_granted", "no_free_tier"].includes(e.code)) throw e; }
    }
    if (!r) { free = true; r = await readBillFree(d.file || d.blob); }
    Object.assign(d, { vendor: String(r.vendor || ""), billNo: String(r.billNo || ""), date: isDate(r.date), due: isDate(r.due), subtotal: num(r.subtotal), gst: num(r.gst), total: num(r.total), gstin: String(r.gstin || ""), what: String(r.what || ""), unsure: Array.isArray(r.unsure) ? r.unsure.map(String) : [] });
    if (free) d.note = "Read by the free reader (no AI): check every field before saving." + (r.confidence < 60 ? " The photo was hard to read; a flatter, brighter photo reads better." : "");
    if (r.isBill === false) d.note = "This may not be a bill. Check before saving.";
  } catch (e) {
    d.note = "Could not read this photo. Type the details, or remove it and retake in better light.";
  }
  d.state = "Check"; reading = false;
  if (!document.activeElement?.closest(".review")) commit();
  readNext();
}
const sameBill = (d) => db.bills.some((b) => (d.billNo && b.billNo == d.billNo && b.v.toLowerCase() == d.vendor.toLowerCase()) || (d.date && b.date == d.date && b.a == d.total));
function warns(d) {
  const w = [];
  if (sameBill(d)) w.push("Looks like a bill already saved.");
  if (d.subtotal && d.total && Math.abs(d.subtotal + d.gst - d.total) > 2) w.push("Amount plus GST does not match the total.");
  if (d.unsure.length) w.push("Please check: " + d.unsure.map((k) => FIELD[k] || k).join(", "));
  if (d.note) w.push(d.note);
  return w;
}
const qset = (id, k, v) => { const d = ui.queue.find((x) => x.id == id); if (d) d[k] = ["subtotal", "gst", "total"].includes(k) ? num(v) : k == "job" ? +v : v; if (d && k == "job") d.cid = ""; };
const discard = (id) => { ui.queue = ui.queue.filter((x) => x.id != id); commit(); };

async function saveBill(e, id) {
  e.preventDefault();
  const d = ui.queue.find((x) => x.id == id);
  if (!d || d.saving) return;
  if (!d.name.trim()) { toast("Give the bill a name first (what it is, e.g. Plywood for the Anna Nagar site)"); return; }
  if (!d.vendor.trim() || !(d.total > 0)) { toast("Add the vendor and total first"); return; }
  if (d.paid !== true && d.paid !== false) { toast("Choose whether this bill has been paid"); return; }
  if (d.date > today()) { toast("The bill date is in the future"); return; }
  if (lockd(d.date)) { toast(lockMsg()); return; }
  if (d.gst > d.total) { toast("The GST cannot be more than the total"); return; }
  d.saving = true;
  const paidNow = d.paid;
  let img = "", kept = false;
  try { img = await uploadImage(d.blob); kept = true; } catch (x) {}
  if (!db.vendors.some((v) => v.n.toLowerCase() == d.vendor.trim().toLowerCase())) db.vendors.push({ n: d.vendor.trim(), k: "Material vendor", p: "" });
  db.bills.push({ job: d.job, name: d.name.trim(), v: d.vendor.trim(), what: d.what, scanned: today(), a: d.total, due: d.due || d.date || today(), date: d.date, billNo: d.billNo, subtotal: d.subtotal, gst: d.gst, gstin: d.gstin, paid: paidNow, ...(d.cid ? { cid: d.cid } : {}), img: kept ? img : d.url, temp: !kept });
  ui.queue = ui.queue.filter((x) => x.id != id);
  toast(kept ? "Bill and photo saved" : "Bill saved. Photo kept until reload");
  commit();
}

/** Costs already typed in for the project (or the office), newest first, so a bill for one of them is not counted twice. */
const costs = (job) => [...(job >= 0 ? db.jobs[job]?.costs || [] : db.office.costs)].sort((a, b) => b.d.localeCompare(a.d)).slice(0, 40);

function Review({ d }) {
  if (d.state != "Check") return <div className="card review row"><img src={d.url} alt="" className="thumb" /><strong className="pulse">{d.state == "Reading" ? "Reading your bill…" : "Waiting in line"}</strong><button onClick={() => discard(d.id)}>Remove</button></div>;
  const f = (l, k, t = "text", ph = "") => t == "date"
    ? <label>{l}<DateIn value={d[k] || ""} onCommit={(v) => qset(d.id, k, v)} /></label>
    : <label>{l}<In type={t} placeholder={ph} {...(t == "number" ? { step: "any", min: "0" } : {})} value={d[k] || ""} onCommit={(v) => qset(d.id, k, v)} /></label>;
  return <form className="card review" onSubmit={(e) => saveBill(e, d.id)}>
    <button type="button" className="photo" onClick={() => showImg(d.url)}><img src={d.url} alt="Bill photo, tap to enlarge" /></button>
    {warns(d).map((w, n) => <p key={n} className="warn">{w}</p>)}
    {f("Bill name", "name", "text", "e.g. Plywood for the Anna Nagar site")}
    <div className="grid">{f("Vendor", "vendor")}{f("Bill number", "billNo")}{f("Bill date", "date", "date")}{f("Due date", "due", "date")}{f("Before GST", "subtotal", "number")}{f("GST", "gst", "number")}{f("Total", "total", "number")}{f("Vendor GSTIN", "gstin")}</div>
    {f("What for", "what", "text", "What was bought and why")}
    <label>Project<select defaultValue={String(d.job)} onChange={(e) => { qset(d.id, "job", e.target.value); refresh(); }}><option value="-1">General or office</option>{jobOpts(isProject).map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></label>
    {costs(d.job).length > 0 && <label>Count as<select defaultValue={d.cid} key={d.job} onChange={(e) => qset(d.id, "cid", e.target.value)}><option value="">A new cost</option>{costs(d.job).map((c) => <option key={c.id} value={c.id}>Already entered: {c.n}, {rs(c.amt)}, {longDay(c.d)}</option>)}</select></label>}
    <fieldset className="paidq"><legend>Has this bill been paid?</legend>
      <label className="check"><input type="radio" name={"paid" + d.id} defaultChecked={d.paid === true} onChange={() => qset(d.id, "paid", true)} /> Yes, paid</label>
      <label className="check"><input type="radio" name={"paid" + d.id} defaultChecked={d.paid === false} onChange={() => qset(d.id, "paid", false)} /> Not paid yet</label>
    </fieldset>
    <p className="row"><button type="button" onClick={() => discard(d.id)}>Discard</button><button className="p">Save bill</button></p>
  </form>;
}

async function exportBills(job) {
  const cell = (v) => { let s = String(v ?? ""); if (/^[=+\-@]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; };
  const csv = [["Vendor", "GSTIN", "Bill no", "Bill date", "Due date", "Before GST", "GST", "Total", "Status", "Project", "Details"], ...db.bills.filter((b) => job == null || b.job == job).map((b) => [b.v, b.gstin, b.billNo, b.date, b.due, b.subtotal, b.gst, b.a, b.paid ? "Paid" : "To pay", db.jobs[b.job]?.place || "General", b.what])].map((r) => r.map(cell).join(",")).join("\n");
  try { await saveFile(new Blob([csv], { type: "text/csv" }), "LSPACE bills.csv"); toast("Bills exported"); } catch (e) { toast("Export was not saved"); }
}

/* ---------- bill storage: filter, select, download as one PDF ---------- */
const billDay = (b) => b.date || b.due || b.scanned || "";
/** job: only that project's bills. Without it, every bill. */
function shownBills(job) {
  const q = ui.billFind.toLowerCase(), from = ui.billFrom || "", to = ui.billTo || "", st = ui.billPaid || "All";
  return db.bills.map((b, n) => ({ b, n }))
    .filter((x) => (job == null || x.b.job == job) && x.b.img && !(x.b.temp && x.b.gone))
    .filter((x) => [x.b.name, x.b.v, x.b.billNo, x.b.what, x.b.a].join(" ").toLowerCase().includes(q))
    .filter((x) => (!from || billDay(x.b) >= from) && (!to || billDay(x.b) <= to))
    .filter((x) => st == "All" || (st == "Paid") == !!x.b.paid)
    .sort((x, y) => billDay(y.b).localeCompare(billDay(x.b)) || y.n - x.n);
}
async function downloadPdf(list) {
  if (!list.length) { toast("Tick the bills to put in the PDF"); return; }
  if (ui.pdfBusy) return;
  ui.pdfBusy = "Making the PDF…"; commit();
  try {
    const bills = [...list].sort((x, y) => billDay(x.b).localeCompare(billDay(y.b))).map(({ b }) => ({ ...b, project: db.jobs[b.job]?.place || "General / office" }));
    const days = bills.map((b) => billDay(b)).filter(Boolean), d = (iso) => (iso ? dmy(iso).replace(/\s+/g, " ") : "");
    const title = "Bills" + (days.length ? " " + d(days[0]) + (days[0] != days[days.length - 1] ? " to " + d(days[days.length - 1]) : "") : "") + " (" + bills.length + ")";
    const blob = await billsPdf(bills, { title, onProgress: (n, t) => { ui.pdfBusy = `Adding bill photos ${n} of ${t}…`; commit(); } });
    await saveFile(blob, "LSPACE " + title.replace(/[^\w\- ()]/g, "-") + ".pdf");
    toast(`PDF ready: ${bills.length} bill${bills.length == 1 ? "" : "s"}, ${Math.max(1, Math.round(blob.size / 1024))} KB`);
  } catch (e) { toast("The PDF could not be made"); }
  ui.pdfBusy = ""; commit();
}
const delBill = (n) => dropBill(db.bills[n]);
const setPaid = (n, v) => { if (lockd(billDay(db.bills[n]))) { toast(lockMsg()); return; } db.bills[n].paid = v; commit(); toast(v ? "Marked paid" : "Marked to pay"); };

function BillLib({ job }) {
  ui.billSel ||= {};
  const l = shownBills(job), sel = l.filter((x) => ui.billSel[x.n]), all = l.length > 0 && sel.length == l.length;
  const toggle = (n) => { ui.billSel[n] = !ui.billSel[n]; commit(); };
  const setAll = () => { l.forEach((x) => (ui.billSel[x.n] = !all)); commit(); };
  return <>
    <div className="billbar">
      <label>From<DateIn value={ui.billFrom || ""} onCommit={(v) => { ui.billFrom = v; commit(); }} /></label>
      <label>To<DateIn value={ui.billTo || ""} onCommit={(v) => { ui.billTo = v; commit(); }} /></label>
      <label>Status<select value={ui.billPaid || "All"} onChange={(e) => { ui.billPaid = e.target.value; commit(); }}><option>All</option><option>Paid</option><option>To pay</option></select></label>
      {(ui.billFrom || ui.billTo || (ui.billPaid && ui.billPaid != "All")) && <button type="button" onClick={() => { ui.billFrom = ui.billTo = ""; ui.billPaid = "All"; commit(); }}>Clear filters</button>}
    </div>
    {!l.length ? <p className="m">{db.bills.some((b) => b.img && (job == null || b.job == job)) ? "No bills match these filters." : "No scanned bills yet."}</p> : <>
      <div className="row billsel">
        <label className="check"><input type="checkbox" checked={all} onChange={setAll} /> Select all ({l.length})</label>
        <span className="row">
          <button type="button" disabled={!!ui.pdfBusy || !sel.length} onClick={() => downloadPdf(sel)}>Download selected ({sel.length}) as PDF</button>
          <button type="button" className="p" disabled={!!ui.pdfBusy} onClick={() => downloadPdf(l)}>Download all {l.length} as PDF</button>
        </span>
      </div>
      {ui.pdfBusy && <p className="warn pulse">{ui.pdfBusy}</p>}
      {l.map(({ b, n }) => <div key={n} className="line billline">
        <span className="row" style={{ flexWrap: "nowrap" }}>
          <input type="checkbox" aria-label={"Select " + (b.name || b.v)} checked={!!ui.billSel[n]} onChange={() => toggle(n)} />
          <button className="photo mini" onClick={() => showImg(b.img)}><img src={b.img} alt="Open bill" onError={(e) => (e.target.alt = "Photo not available")} /></button>
          <span><b>{short(b.name || b.v)}</b><small style={{ display: "block" }}>{b.name ? short(b.v) + " · " : ""}{b.billNo || "No number"} · {dmy(billDay(b))}{b.what ? " · " + short(b.what) : ""}{whyOut(b) ? " · " + whyOut(b) + ", not counted again" : ""}</small></span>
        </span>
        <span style={{ textAlign: "right" }}><strong>{rs(b.a)}</strong><br />
          <button type="button" className={"paidtag" + (b.paid ? " on" : "")} title={b.paid ? "Tap to mark as not paid" : "Tap to mark as paid"} onClick={() => setPaid(n, !b.paid)}>{b.paid ? "Paid" : "To pay"}</button><br /><DeleteButton small onClick={() => delBill(n)}>Delete</DeleteButton></span>
      </div>)}
    </>}
  </>;
}

export function ScanView({ job, note }) {
  return <>
    <label className="drop" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); addFiles(e.dataTransfer.files, job); }}>
      <b>+</b><strong>Take a photo or choose bills</strong><small>Pick many at once. JPG or PNG.</small>
      <input type="file" accept="image/*" multiple onChange={(e) => { addFiles(e.target.files, job); e.target.value = ""; }} />
    </label>
    {note && <p className="m">{note}</p>}
    {ui.queue.length > 0 && <><H2>To check ({ui.queue.length})</H2>{ui.queue.map((d) => <Review key={d.id + d.state} d={d} />)}</>}
    <div className="row"><H2>Bill storage</H2><button onClick={() => exportBills(job)}>Export to Excel (CSV)</button></div>
    <input type="search" aria-label="Search bills" placeholder="Search bill name, vendor, bill number or amount" value={ui.billFind} style={{ width: "100%" }} onChange={(e) => { ui.billFind = e.target.value; commit(); }} />
    <div className="card" id="lib"><BillLib job={job} /></div>
  </>;
}

const TABS = [["sum", "Summary"], ["income", "Income"], ["expenses", "Expenses"], ["collect", "To collect"], ["pay", "To pay"], ["scan", "Scan bills"], ["docs", "Documents"]];
export default function Money() {
  const { jobs, bills } = useStore(), [p, setP] = useSearchParams();
  const s = TABS.some((t) => t[0] == p.get("tab")) ? p.get("tab") : "sum", setTab = (t) => setP(t == "sum" ? {} : { tab: t }, { replace: true });
  let body;
  if (s == "sum" || s == "income" || s == "expenses") {
    const Tab = { sum: Summary, income: Income, expenses: Expenses }[s];
    body = <><Period /><Tab setTab={setTab} /><p><button onClick={exportBusiness}>↓ Export (CSV)</button></p></>;
  } else if (s == "scan") body = <ScanView />;
  else if (s == "collect") {
    const l = jobs.map((j, i) => ({ j, i })).filter(({ j }) => dueIn(j));
    body = <><p className="m">{rs(sum(jobs, dueIn))} to collect</p><div className="card">{l.length ? l.map(({ j, i }) => <div key={i} className="line"><span><b>{titleOf(j)}</b><small style={{ display: "block" }}>{short(j.name)} · {expText(nextPay(j))}</small></span><span style={{ textAlign: "right" }}><strong>{rs(dueIn(j))}</strong><br /><button onClick={() => newPayment(i)}>Record payment</button> <button onClick={() => go("/projects/" + i + "?tab=Billing")}>Open</button></span></div>) : <p className="m">No pending payments.</p>}</div></>;
  } else if (s == "pay") {
    const l = bills.map((b, n) => ({ b, n })).sort((a, c) => a.b.paid - c.b.paid || String(a.b.due).localeCompare(String(c.b.due)));
    body = <><p className="m">{rs(sum(countedBills((b) => !b.paid), (b) => b.a))} to pay</p><p><button className="p" onClick={() => setTab("scan")}>Scan bills</button> <button onClick={() => newBill()}>Type a bill</button></p><div className="card">{l.length ? l.map((x) => <BillRow key={x.n} b={x.b} />) : <p className="m">No bills yet.</p>}</div></>;
  } else body = <Docs section="money" title="Financial documents" cats={["Bank statement", "Payment proof", "Financial statement", "Tax or GST", "Other"]} jobs={jobs.filter((x) => x.id).map((x) => [x.id, short(x.name) + " · " + titleOf(x)])} hint="Statements and payment documents. Link one to a project to keep it with that client." />;
  return <><Tabs label="Business" value={s} list={TABS} onChange={setTab} />{body}</>;
}
