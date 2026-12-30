// The client portal's screens. Used by the client app and by the owner's "View as client", so both always look the same.
// start: the project to open first. d: what the server sent. root: address of these screens. preview: opened by the owner (nothing is marked as seen).
import { useEffect, useMemo, useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { signOut } from "../../lib/auth.js";
import { useDark, flipTheme } from "../../lib/theme.jsx";
import { logoUrl, toast, saveFile, logoImg } from "../../lib/fx.js";
import { rs, dmy, today, calc, sumRows, sectionTotal, m, TIERS, tierName } from "../../lib/core.js";
import { overall } from "../../lib/schedule.js";
import { drawSch, schPdfDoc } from "../../lib/chart.js";
import { openViewer, PdfThumb } from "../../components/Viewer.jsx";
import { gap, shortDay, longDay } from "../../lib/biz.js";
import { clock as clockOf } from "../../lib/reminders.js";
import { Comments } from "../../components/Comments.jsx";

const Svg = ({ d }) => <svg className="ic" viewBox="0 0 24 24" aria-hidden="true"><path d={d} /></svg>;
const NAV = [["Home", "home", "M3 11.5L12 4l9 7.5M5.5 9.5V20h13V9.5M10 20v-5h4v5"], ["Quotations", "quotations", "M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6"], ["Invoices", "invoices", "M5 3.5h14v17l-2.3-2-2.4 2-2.3-2-2.3 2-2.4-2-2.3 2zM9 8.500h6M9 12.500h6"], ["Schedule", "schedule", "M4 5h16v16H4zM4 10h16M8.5 3v4M15.5 3v4M8 14h4M12 17.5h4"], ["Designs", "designs", "M4 20l1-5L15.5 3.5l5 4L10 19zM13 6.5l5 4M5 15l5 4"], ["Minutes", "minutes", "M4 5h16v11H10l-4 4v-4H4zM8 9h8M8 12h5"]];
const KIND = { quotations: "quotation", invoices: "invoice", schedule: "schedule" };
const day = (s) => String(s || "").slice(0, 10);
const isImg = (f) => f.mime.startsWith("image/");
const None = ({ t, children }) => <div className="card"><b>{t}</b><p className="m" style={{ marginBottom: 0 }}>{children}</p></div>;
const Track = ({ p }) => <span className="k-track"><i style={{ width: Math.max(0, Math.min(100, p || 0)) + "%" }} /></span>;
const Shared = ({ on }) => <p className="m">Shared by LSPACE on {longDay(on)}</p>;
/** When a payment is expected: [text, worth marking]. */
function when(d) {
  if (!d) return ["Payment date not set", false];
  const n = gap(today(), d);
  return [n < 0 ? `${-n} day${n == -1 ? "" : "s"} late, was due ${shortDay(d)}` : n == 0 ? "Due today" : n == 1 ? `Due tomorrow, ${shortDay(d)}` : `Due in ${n} days, ${shortDay(d)}`, n <= 7];
}

/* ---------- PDF downloads ---------- */
async function save(make, name) {
  try { const D = await make(); await saveFile(new Blob([await D.save()], { type: "application/pdf" }), name.replace(/[^\w .-]/g, "") + ".pdf"); }
  catch { toast("The PDF could not be made. Try again."); }
}
/** A PDF to make: [what it shows, how to make it]. */
const docPdf = (doc, inv, got = 0, less = 0) => [`${inv ? "Invoice" : "Quotation"} ${doc.no || ""}`, async () => (await import("../../lib/pdfQuote.js")).makeDoc(doc, inv, got, less)];
function PdfButton({ pdf: [name, make] }) { const [busy, setBusy] = useState(false); return <p className="row k-btns"><button onClick={() => openViewer({ title: name, name: name + ".pdf", load: make })}>Preview</button><button className="p" disabled={busy} onClick={async () => { setBusy(true); await save(make, name); setBusy(false); }}>{busy ? "Preparing…" : "↓ Download PDF"}</button></p>; }

/** The document on screen: items and totals as in the PDF. */
const Doc = ({ q }) => { const T = calc(q); return <>
  {q.subject && <p>{q.subject}</p>}
  {q.sections.filter((s) => s.items.length).map((s, k) => <div key={k} className="card"><div className="row"><b>{s.name}</b><b>{rs(sectionTotal(s))}</b></div>
    {s.items.map((x, n) => <details key={n} className="line cl-item"><summary><span className="row"><span>{x.title}<small style={{ display: "block" }}>{m(+x.qty || 0)} {x.unit} × {m(+x.rate || 0)}</small></span><span>{rs(x.qty * x.rate)}</span></span></summary>{x.desc && <p className="m" style={{ whiteSpace: "pre-line" }}>{x.desc}</p>}</details>)}</div>)}
  <div className="card">{sumRows(q, T).map(([a, b]) => <div key={a} className="line"><span>{a}</span><b>{b}</b></div>)}</div>
  {q.notes && <p className="m">{q.notes}</p>}
  {q.terms && <details className="card"><summary><b>Terms and conditions</b></summary><p style={{ whiteSpace: "pre-line" }}>{q.terms}</p></details>}
</>; };

/* ---------- screens ---------- */
const clock = (s) => Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
/** Photos and videos of the work that the studio shared, newest first. */
function Photos({ l, fileUrl, tag }) {
  const [all, setAll] = useState(false), show = all ? l : l.slice(0, 6);
  const open = (x) => openViewer({ title: x.note || "Work on " + longDay(x.date), name: `LSPACE ${x.date}${x.kind == "video" ? "" : ".jpg"}`, ...(x.kind == "video" ? { video: fileUrl(x) } : { load: () => fileUrl(x) }) });
  return <section className="k-box"><div className="k-head"><h2>Photos and videos of the work</h2></div>
    <div className="cl-shots">{show.map((x) => <button key={x.id} type="button" className="cl-shot" onClick={() => open(x)} aria-label={`Open ${x.kind}, ${longDay(x.date)}${x.note ? ": " + x.note : ""}`}>
      <span className="cl-pic">{x.thumb && <img src={fileUrl(x) + "?thumb=1"} alt="" loading="lazy" />}{x.kind == "video" && <><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l11-6.500z" /></svg>{x.secs > 0 && <em>{clock(x.secs)}</em>}</>}</span>
      {x.note && <b>{x.note}</b>}<small>{shortDay(x.date)}{tag("photo:" + x.id, { ver: 1 })}</small></button>)}</div>
    {l.length > 6 && <button type="button" className="cl-all" onClick={() => setAll(!all)}>{all ? "Show fewer" : `Show all ${l.length}`}</button>}
  </section>;
}

function Home({ d, j, setPid, open, tag, updates, fileUrl, hasNew }) {
  const bills = billsOf(j), v = allBills(bills), s = j?.schedule, pc = s ? overall(s) : j?.progress, h = new Date().getHours();
  const now = s ? s.tasks.filter((t) => t.done < 100 && t.from <= today() && t.to >= today()).map((t) => t.name) : [];
  const fresh = !j ? [] : [
    j.quotation && { k: "quotation", t: j.quotation.title, s: "Quotation", on: j.quotation.on, ver: j.quotation.ver, go: "quotations" },
    ...(j.more || []).map((q) => ({ k: q.key, t: q.title, s: "Quotation", on: q.on, ver: q.ver, go: "quotations" })),
    ...bills.map((b) => ({ k: b.key, t: `${b.title}, ${b.no}`, s: "Invoice", on: b.on, ver: b.ver, go: "invoices" })),
    s && { k: "schedule", t: "Project schedule", s: "Schedule", on: s.on, ver: s.ver, go: "schedule" },
    ...(j.meetings || []).map((m) => ({ k: "minutes:" + m.id, t: m.title, s: "Minutes of meeting", on: m.on, ver: m.ver, go: "minutes" })),
    ...j.files.map((f) => ({ k: "file:" + f.id, t: f.title, s: "Design or file", on: day(f.createdAt), ver: 1, go: "designs" })),
  ].filter(Boolean).sort((a, b) => b.on.localeCompare(a.on)).slice(0, 4);
  return <>
    <h1 className="hi">Good {h < 12 ? "morning" : h < 17 ? "afternoon" : "evening"}, {d.name.split(" ")[0]}</h1>
    <p className="sub">{new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" }).replace(/^(\w+) /, "$1, ")}{j?.place ? " · " + j.place : ""}</p>
    {d.jobs.length > 1 && <div className="cl-pick" role="group" aria-label="Your projects">{d.jobs.map((x) => <button key={x.id} aria-pressed={x == j} onClick={() => setPid(x.id)}>{x.title}{x != j && hasNew(x) && <span className="cl-new">New</span>}</button>)}</div>}
    {!j ? <None t="Nothing shared yet">Your quotation, invoice, schedule and designs show here once LSPACE shares them.</None> : <>
      {j.photos?.length > 0 && <Photos l={j.photos} fileUrl={fileUrl} tag={tag} />}
      {v ? <>
        <section className="k-box"><div className="k-head"><h2>Payments</h2></div>
          <button className="cl-due" onClick={() => open("invoices")}><span>Left to pay</span><b className="fig">{rs(v.left)}</b><span className={v.left > 0.5 && when(v.next)[1] ? "bad" : ""}>{v.left > 0.5 ? when(v.next)[0] : "Nothing to pay right now"}</span></button>
          <Track p={v.due ? (v.paid / v.due) * 100 : 0} />
          <div className="k-grid two"><button className="k-stat on" onClick={() => open("invoices")}><span>Paid</span><b>{rs(v.paid)}</b></button><button className="k-stat" onClick={() => open("invoices")}><span>Project total</span><b>{rs(v.due)}</b></button></div></section>
        <section className="k-box"><div className="k-head"><h2>Payment reminders</h2></div>{v.left > 0.5 ? <div className="k-rail">{bills.filter((b) => b.left > 0.5).map((b) => <button key={b.key} className="k-line" onClick={() => open("invoices")}><span><b>{b.title}</b><small className={when(b.next)[1] ? "bad" : ""}>{when(b.next)[0]}</small></span><em>{rs(b.left)}</em></button>)}</div> : <p className="k-none">All payments are complete. Thank you.</p>}</section>
      </> : <None t="No payments yet">Your paid and due amounts show here once LSPACE shares an invoice.</None>}
      {pc != null && <section className="k-box"><div className="k-head"><h2>Work on site</h2>{s && <span className="k-side">Handover {shortDay(s.end)}</span>}</div>
        <button className="cl-due" onClick={() => s && open("schedule")}><b className="fig">{pc}%</b><span>completed</span><Track p={pc} />{now.length > 0 && <span>Happening now: {now.join(", ")}</span>}</button></section>}
      {fresh.length > 0 && <section className="k-box"><div className="k-head"><h2>Latest from LSPACE</h2></div>{fresh.map((x) => <button key={x.k} className="k-line" onClick={() => open(x.go)}><span><b>{x.t}{tag(x.k, x)}</b><small>{x.s}, shared {shortDay(x.on)}</small></span><em>›</em></button>)}</section>}
    </>}
    {updates.length > 0 && <section className="k-box"><div className="k-head"><h2>Updates</h2></div>{updates.slice(0, 5).map((x) => <div key={x.key} className="k-line"><span><b>{x.title || x.text}</b>{x.title && <small>{x.text}</small>}</span><em>{shortDay(x.d)}</em></div>)}
      {updates.length > 5 && <details className="k-more"><summary>Show {updates.length - 5} more</summary>{updates.slice(5).map((x) => <div key={x.key} className="k-line"><span><b>{x.title || x.text}</b>{x.title && <small>{x.text}</small>}</span><em>{shortDay(x.d)}</em></div>)}</details>}</section>}
  </>;
}

/** One quotation opens at once. With more, the client picks from a list first. */
function Quotations({ l, tag }) {
  const [k, setK] = useState(l.length == 1 ? l[0].key : ""), x = l.find((q) => q.key == k);
  useEffect(() => { scrollTo(0, 0); }, [k]);
  if (x) return <>{l.length > 1 && <button className="k-back" onClick={() => setK("")}>← All quotations</button>}<Quotation key={k} x={x} tag={tag} /></>;
  return <><h1>Quotations</h1><p className="sub">{l.length} shared with you</p>{l.map((q) => <button key={q.key} className="cl-open cl-quo" onClick={() => setK(q.key)}><span><b>{rs(q.opts[q.okTier || q.tier]?.total ?? Object.values(q.opts)[0].total)}</b><small style={{ display: "block" }}>{q.title}{tag(q.key, q)}</small><small>{q.no} · {q.status == "Approved" ? "Approved" : "To review"}</small></span><span>Open →</span></button>)}</>;
}
function Quotation({ x, tag }) {
  const [t, setT] = useState(x.okTier || x.tier), l = TIERS.filter((k) => x.opts[k]), pick = l.includes(t) ? t : l[0], o = x.opts[pick], ok = o.status == "Approved", doc = { ...x, ...o, tier: pick, opt: x.opt || l.length > 1 ? pick : "" };
  return <>
    <h1>{x.title}{tag(x.key, x)}</h1><p className="sub">{o.no}, {ok ? "approved" : "valid till " + longDay(o.expiry)}</p>
    {l.length > 1 && <div className="k-opts" role="group" aria-label="Price options" style={{ gridTemplateColumns: `repeat(${l.length},1fr)` }}>{l.map((k) => <button key={k} aria-pressed={k == pick} onClick={() => setT(k)}>{tierName(k)}{x.okTier == k ? " ✓" : ""}<small>{rs(x.opts[k].total)}</small></button>)}</div>}
    <b className="k-big" style={{ display: "block" }}>{rs(o.total)}</b><p className="m">{ok ? "Approved" : "To review"}</p><Shared on={o.on} />
    <PdfButton pdf={docPdf(doc, false)} /><Doc q={doc} />
  </>;
}
/** Every invoice shared on this project, the first one first. */
const billsOf = (j) => (!j ? [] : [...(j.invoice ? [{ key: "invoice", ...j.invoice }] : []), ...(j.moreInv || [])]);
/** What is left to pay over all of them. */
const allBills = (l) => { if (l.length < 2) return l[0]; const add = (k) => l.reduce((a, b) => a + b[k], 0); return { left: add("left"), paid: add("paid"), due: add("due"), next: l.filter((b) => b.left > 0.5).map((b) => b.next).filter(Boolean).sort()[0] || "" }; };
/** One invoice opens at once. With more, the client picks from a list first. */
function Invoices({ l, tag }) {
  const [k, setK] = useState(l.length == 1 ? l[0].key : ""), x = l.find((v) => v.key == k);
  useEffect(() => { scrollTo(0, 0); }, [k]);
  if (x) return <>{l.length > 1 && <button className="k-back" onClick={() => setK("")}>← All invoices</button>}<Invoice key={k} v={x} tag={tag} /></>;
  return <><h1>Invoices</h1><p className="sub">{l.length} shared with you</p>{l.map((v) => <button key={v.key} className="cl-open cl-quo" onClick={() => setK(v.key)}><span><b>{rs(v.due)}</b><small style={{ display: "block" }}>{v.title}{tag(v.key, v)}</small><small>{v.no} · {v.left > 0.5 ? `${rs(v.left)} left to pay` : "Paid"}</small></span><span>Open →</span></button>)}</>;
}
function Invoice({ v, tag }) {
  return <>
    <h1>{v.title}{tag(v.key, v)}</h1><p className="sub">{v.no}, {longDay(v.date)}</p>
    <div className="cl-bill"><div className="line"><span>Invoice total</span><b>{rs(v.total)}</b></div>{v.less > 0 && <div className="line"><span>Reduced by</span><b>{rs(v.less)}</b></div>}<div className="line"><span>Paid</span><b>{rs(v.paid)}</b></div><div className="line"><b>Left to pay</b><b>{rs(v.left)}</b></div>
      <Track p={v.due ? (v.paid / v.due) * 100 : 0} />{v.left > 0.5 && <p className={when(v.next)[1] ? "bad" : "m"} style={{ marginBottom: 0 }}>{when(v.next)[0]}</p>}</div>
    <h2>Payments received</h2><div className="card">{v.pays.length ? v.pays.map((p, k) => <div key={k} className="line"><span><b>{rs(p.amt)}</b><small style={{ display: "block" }}>{p.mode}</small></span><span>{p.date ? longDay(p.date) : "Earlier"}</span></div>) : <p className="m">No payments yet.</p>}</div>
    {v.bank && <><h2>How to pay</h2><div className="card"><p style={{ whiteSpace: "pre-line", margin: 0 }}>{v.bank}</p><p className="m" style={{ marginBottom: 0 }}>Please quote invoice number {v.no} with your payment.</p></div></>}
    <Shared on={v.on} />
    {v.doc && <><PdfButton pdf={docPdf(v.doc, true, v.paid, v.less)} /><Doc q={v.doc} /></>}
  </>;
}
const STATE = (w) => (w.done >= 100 ? "Finished" : w.to < today() ? "Running late" : w.from <= today() ? "Happening now" : "Coming up");
function Schedule({ s, name, place, tag }) {
  const [ready, setReady] = useState(logoImg.complete);
  useEffect(() => { if (ready) return; const f = () => setReady(true); logoImg.addEventListener("load", f); return () => logoImg.removeEventListener("load", f); }, [ready]);
  const view = () => ({ name, place, schLabel: s.opt || "", noMoney: s.value == null, sch: JSON.parse(JSON.stringify(s)) }), pdf = ["LSPACE schedule " + name, () => schPdfDoc(view())];
  const url = useMemo(() => (s.tasks.length ? drawSch(view()).toDataURL("image/png") : ""), [JSON.stringify(s), name, place, ready]);
  const done = s.tasks.filter((t) => t.done >= 100).length;
  return <>
    <h1>Schedule{tag("schedule", s)}</h1><p className="sub">{longDay(s.start)} to {longDay(s.end)}</p>
    <div className="cl-bill"><div className="row"><b>{overall(s)}% completed</b><small>{done} of {s.tasks.length} works done</small></div><Track p={overall(s)} /></div>
    {url && <><button type="button" className="sch-page" onClick={() => openViewer({ title: "Your project schedule", name: pdf[0] + ".pdf", load: pdf[1] })}><img src={url} alt="Your project schedule chart. Opens it full screen" /></button><PdfButton pdf={pdf} /></>}
    {["Happening now", "Running late", "Coming up", "Finished"].map((g) => { const l = s.tasks.filter((w) => STATE(w) == g); return l.length > 0 && <div key={g}><h2>{g}</h2><div className="card">{l.map((w, k) => <div key={k} className="line"><span>{w.name}<small style={{ display: "block" }}>{shortDay(w.from)}{w.from == w.to ? "" : " to " + shortDay(w.to)}</small></span><span>{w.done}%</span></div>)}</div></div>; })}
    <Shared on={s.on} />
  </>;
}
function Designs({ files, fileUrl, tag }) {
  const show = (f) => openViewer({ title: f.title, name: f.title + (isImg(f) ? "." + (f.mime.split("/")[1] || "jpg").replace("jpeg", "jpg") : ".pdf"), load: () => fileUrl(f) });
  const pics = files.filter(isImg), docs = files.filter((f) => !isImg(f));
  return <><h1>Designs</h1><p className="sub">Every design and file LSPACE has shared with you.</p>
    {!files.length && <None t="No designs yet">They appear here when LSPACE shares one with you.</None>}
    {pics.length > 0 && <div className="cl-des">{pics.map((f) => <a key={f.id} href={fileUrl(f)} onClick={(e) => { e.preventDefault(); show(f); }}><img src={fileUrl(f)} alt={f.title} loading="lazy" /><span><b>{f.title}{tag("file:" + f.id, { ver: 1, on: day(f.createdAt) })}</b><small>Shared {shortDay(day(f.createdAt))}</small></span></a>)}</div>}
    {docs.length > 0 && <div className="card" style={{ marginTop: 14 }}>{docs.map((f) => <div key={f.id} className="line cl-file"><PdfThumb id={"c:" + f.id} url={fileUrl(f)} size={f.size} onClick={() => show(f)} label={"Preview " + f.title} /><span>{f.title}{tag("file:" + f.id, { ver: 1, on: day(f.createdAt) })}<small style={{ display: "block" }}>Shared {dmy(day(f.createdAt))} · {(f.size / 1048576).toFixed(1)} MB</small></span><span className="acct"><button onClick={() => show(f)}>Preview</button><a className="btn" href={fileUrl(f) + "?download=1"}>Download</a></span></div>)}</div>}</>;
}
/** Minutes the studio shared, newest first, each with its comments. onComment is missing when the owner is only looking. */
function Minutes({ l, tag, onComment }) {
  const [id, setId] = useState(l.length == 1 ? l[0].id : ""), m = l.find((x) => x.id == id), when = (x) => [longDay(x.date), clockOf(x.time)].filter(Boolean).join(", ");
  useEffect(() => { scrollTo(0, 0); }, [id]);
  if (m) return <>{l.length > 1 && <button className="k-back" onClick={() => setId("")}>← All minutes</button>}
    <h1>{m.title}{tag("minutes:" + m.id, m)}</h1><p className="sub">{when(m)}</p>
    <div className="card">{m.who && <p style={{ marginTop: 0 }}><small>Who was there</small><br />{m.who}</p>}<p className="mt-text">{m.text}</p></div><Shared on={m.on} />
    <div className="card"><Comments list={m.comments} onSend={onComment && ((text, to) => onComment(m.id, text, to))} />{!onComment && <p className="m">The client can write comments and replies here.</p>}</div></>;
  return <><h1>Minutes of meeting</h1><p className="sub">What was discussed and decided. You can comment and reply.</p>
    {!l.length && <None t="No minutes yet">They appear here when LSPACE shares them with you.</None>}
    {l.map((x) => <button key={x.id} className="cl-open cl-quo" onClick={() => setId(x.id)}><span><b style={{ fontSize: 17 }}>{x.title}{tag("minutes:" + x.id, x)}</b><small style={{ display: "block" }}>{when(x)}</small><small>{x.comments.length ? `${x.comments.length} comment${x.comments.length == 1 ? "" : "s"}` : "No comments yet"}</small></span><span>Open →</span></button>)}</>;
}
/** What the studio keeps about this client. Read-only here. */
const ROWS = [["contact", "Contact person"], ["phone", "Phone"], ["email", "Email"], ["address", "Address"], ["city", "City"], ["gstin", "GSTIN"], ["website", "Website"], ["instagram", "Instagram"]];
function Profile({ d, preview }) {
  const p = d.profile;
  return <><h1>Profile</h1><p className="sub">Signed in as {d.email || "the client"}</p>
    <div className="card"><div className="row" style={{ justifyContent: "flex-start", gap: 16, flexWrap: "nowrap" }}>{p?.logo && <img className="cl-logo" src={p.logo} alt="" width="64" height="64" />}<b style={{ fontSize: 20 }}>{p?.name || d.name}</b></div>
      {p ? ROWS.filter(([k]) => p[k]).map(([k, l]) => <div key={k} className="line"><small>{l}</small><span style={{ textAlign: "right" }}>{p[k]}</span></div>) : <p className="m">LSPACE has not set up your profile yet.</p>}
      <div className="line"><small>Projects</small><span>{d.jobs.map((j) => j.title).join(", ") || "None shared yet"}</span></div></div>
    <p className="m">To change these details, contact LSPACE.</p>
    {!preview && <p className="row k-btns"><button onClick={signOut}>Sign out</button></p>}</>;
}

export function ClientScreens({ d, root, home, fileUrl, preview, start = "", onComment }) {
  const navigate = useNavigate(), { pathname } = useLocation(), dark = useDark();
  const seenKey = "ls-seen:" + d.email, [seen, setSeen] = useState(() => { try { return JSON.parse(localStorage.getItem(seenKey)) || {}; } catch { return {}; } }), [pid, setPid] = useState(start);
  const j = d.jobs.find((x) => x.id === pid) || d.jobs[0];
  let at = pathname.slice(root.length + 1).split("/")[0];
  if (at == "billing") at = "invoices"; // older links
  if (at != "profile" && !NAV.some((n) => n[1] == at)) at = "home";
  const quotes = j ? [...(j.quotation ? [{ key: "quotation", ...j.quotation }] : []), ...(j.more || [])] : [];
  const itemsOf = (t) => (!j ? [] : t == "home" ? (j.photos || []).map((x) => ["photo:" + x.id, 1]) : t == "quotations" ? quotes.map((q) => [q.key, q.ver]) : t == "designs" ? j.files.map((f) => ["file:" + f.id, 1]) : t == "minutes" ? (j.meetings || []).map((m) => ["minutes:" + m.id, m.ver]) : t == "invoices" ? billsOf(j).map((v) => [v.key, v.ver]) : KIND[t] && j[KIND[t]] ? [[KIND[t], j[KIND[t]].ver]] : []);
  const isNew = (k, ver) => (seen[j.id + ":" + k] || 0) < ver;
  const tag = (k, x) => (j && isNew(k, x.ver) ? <span className="cl-new">{x.ver > 1 ? "Updated" : "New"}</span> : null);
  const hasNew = (x) => !preview && (x.photos || []).some((p) => !seen[x.id + ":photo:" + p.id]);
  const mark = JSON.stringify(itemsOf(at));
  // Leaving a page marks what was on it as seen, so its "New" tag stays while it is being read.
  useEffect(() => { scrollTo(0, 0); if (preview || !j) return; const l = JSON.parse(mark), id = j.id; if (!l.length) return; if (at == "home") try { const n = JSON.parse(localStorage.getItem(seenKey) || "{}"); l.forEach(([k, v]) => { n[id + ":" + k] = v; }); localStorage.setItem(seenKey, JSON.stringify(n)); } catch { /* private window */ } /* many never leave the first page: the tags go at their next visit */ return () => setSeen((s) => { const n = { ...s }; l.forEach(([k, v]) => { n[id + ":" + k] = v; }); try { localStorage.setItem(seenKey, JSON.stringify(n)); } catch { /* private window */ } return n; }); }, [at, j?.id, mark]);
  const open = (t) => navigate(t == "home" ? home || root : `${root}/${t}`);
  const updates = [...(j?.updates || []).map((u) => ({ key: "u" + u.id, text: u.t, d: u.d })), ...d.announcements.filter((a) => !a.jobId || a.jobId === j?.id).map((a) => ({ key: "a" + a.id, title: a.title, text: a.text, d: day(a.createdAt) }))].sort((a, b) => String(b.d).localeCompare(String(a.d)));
  const x = j && KIND[at] && (at == "quotations" ? quotes.length > 0 : at == "invoices" ? billsOf(j).length > 0 : j[KIND[at]]);
  return <>
    <div id="cl">
      <header className="cl-top"><img src={logoUrl} alt="" /><div><b>LSPACE</b><small>{j?.title || "Client portal"}</small></div>
        <button className="cl-sq" onClick={flipTheme} aria-label={dark ? "Switch to light theme" : "Switch to dark theme"}><Svg d={dark ? "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.300 17.300l1.400 1.400M5.300 18.700l1.400-1.400M17.300 6.700l1.400-1.400" : "M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.500z"} /></button>
        <button className="cl-sq cl-av" onClick={() => open("profile")} aria-label="Profile">{(d.name || "?")[0]}</button></header>
      <div key={at + (j?.id || "")}>
        {at == "home" ? <Home d={d} j={j} setPid={setPid} open={open} tag={tag} updates={updates} fileUrl={fileUrl} hasNew={hasNew} />
          : at == "profile" ? <Profile d={d} preview={preview} />
          : at == "designs" ? <Designs files={j?.files || []} fileUrl={fileUrl} tag={tag} />
          : at == "minutes" ? <Minutes key={j?.id} l={j?.meetings || []} tag={tag} onComment={onComment} />
          : !x ? <><h1>{NAV.find((n) => n[1] == at)[0]}</h1><p className="sub" /><None t={`No ${KIND[at]} yet`}>It appears here when LSPACE shares one with you.</None></>
          : at == "quotations" ? <Quotations l={quotes} tag={tag} /> : at == "invoices" ? <Invoices key={j.id} l={billsOf(j)} tag={tag} />
          : <Schedule s={x} name={j.title} place={j.place} tag={tag} />}
      </div>
    </div>
    <nav id="cldock" aria-label="Main">{NAV.map(([t, p, ic]) => <button key={p} className={at == p ? "on" : ""} aria-current={at == p ? "page" : undefined} onClick={() => open(p)}><Svg d={ic} />{t}{itemsOf(p).some(([k, v]) => isNew(k, v)) && <i aria-label="New" />}</button>)}</nav>
  </>;
}
