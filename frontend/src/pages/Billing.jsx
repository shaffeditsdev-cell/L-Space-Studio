import { useEffect, useRef, useState } from "react";
import { useParams, Navigate } from "react-router-dom";
import { db, ui, useStore, commit } from "../store/db.js";
import { go } from "../lib/nav.js";
import { toast, saveFile, logoUrl } from "../lib/fx.js";
import { H2, Chip, JobTitle, Fld, AreaFld, Sel, DateFld, Area, In } from "../components/ui.jsx";
import { openSheet, closeSheet, DeleteButton } from "../components/Sheet.jsx";
import { BillingTabs, newPayment } from "./Payments.jsx";
import { ItemPicker } from "./ItemLibrary.jsx";
import { makeDoc } from "../lib/pdfQuote.js";
import { titleOf, isProject, setDocSplit, ADDRESS, calc, m, r2, dmy, words, sumRows, sectionTotal, termBlocks, points, quotesOf, OPTS, tagFor, invTag, paid, measure, planBoxes, invoiceFrom, UNITS, SPLIT, PHASES, HSN, splitOf, payments, splitNames, splitNote } from "../lib/core.js";
import { getDoc, openQ, openI, convert, toInvoice, approve, newQuoteForm, duplicateQuote, shareQuote, hideQuote, deleteQuote, deleteInvoice } from "../store/actions.jsx";
import { addToLib } from "../lib/catalog.js";
import { Docs, ShareNote } from "../components/Docs.jsx";
import { byClient, clientName, key } from "../lib/clients.js";
import { ClientGroup, NotStarted, projectsNote } from "../components/ClientGroup.jsx";
import { phases, schQuote, schView } from "../lib/schedule.js";
import { useLogins, clientsSeeing } from "../lib/logins.js";

const Switcher = BillingTabs;

/** Quotations of one project on one card: its name, then High / Mid / Low to look through. */
function QuoteCard({ title, client, list, asked }) {
  const at = "q:" + client + title, all = [...list].sort((a, b) => (OPTS.indexOf(a.q.opt) + 1 || 9) - (OPTS.indexOf(b.q.opt) + 1 || 9));
  const fits = (x) => asked == "All" || tagFor(x.j, x.q) == asked;
  const id = (x) => x.q.id || x.j.id, pick = ui.qPick?.[at];
  const x = all.find((y) => id(y) === pick && fits(y)) || all.find((y) => y.j.stage >= 4 && y.q === y.j.q && fits(y)) || all.find(fits) || all[0];
  const { j, i, q, qid } = x, same = (o) => all.filter((y) => y.q.opt === o).length > 1;
  return <div className="card qcard">
    <div className="row" style={{ flexWrap: "nowrap", alignItems: "flex-start" }}><JobTitle>{title}</JobTitle><span className={`tag ${tagFor(j, q)}`}>{tagFor(j, q)}</span></div>
    {all.length > 1 && <div className="seg qopts" role="group" aria-label="Options">{all.map((y) => <button key={id(y)} className={y === x ? "on" : ""} aria-pressed={y === x} onClick={() => { (ui.qPick ||= {})[at] = id(y); if (!fits(y)) ui.qf = "All"; commit(); }}>{y.q.opt || "No option"}{same(y.q.opt) && <small> {y.q.no.split("-").slice(-2).join("-")}</small>}</button>)}</div>}
    <button className="qopen" onClick={() => openQ(i, qid)}><span><b>₹{m(calc(q).t)}</b><small>{q.no}{q.opt ? " · " + q.opt : ""} · {dmy(q.date)}</small></span><small>Open →</small></button>
    <div className="row"><span className="acct">{(!qid || j.stage < 4) && <button onClick={() => toInvoice(i, qid)}>{j.inv ? "Open invoice" : "Convert to invoice"}</button>}<button onClick={() => duplicateQuote(i, qid)}>Create a duplicate</button></span><DeleteButton small onClick={() => deleteQuote(i, undefined, qid)}>Delete</DeleteButton></div>
  </div>;
}

export function QuotationList() {
  const { jobs } = useStore();
  const all = jobs.flatMap((j, i) => quotesOf(j).map((q) => ({ j, i, q, qid: q === j.q ? undefined : q.id })));
  const find = (ui.qFind || "").trim().toLowerCase(), f = ui.qf;
  const hit = (j, qs) => [titleOf(j), clientName(j), j.name, j.place, ...qs.flatMap((q) => [q.no, q.opt, q.title])].join(" ").toLowerCase().includes(find);
  // One card per project name and client, even when its options were made as separate projects.
  const cards = byClient(jobs.map((j, i) => ({ j, i })).filter(({ j }) => quotesOf(j).length || isProject(j))).map((g) => {
    const m = new Map();
    for (const { j, i } of g.items) { const k = key(titleOf(j)); if (!m.has(k)) m.set(k, { title: titleOf(j), j, i, list: [] }); m.get(k).list.push(...all.filter((x) => x.i === i)); }
    return { ...g, cards: [...m.values()].filter((c) => (f == "All" || c.list.some((x) => tagFor(x.j, x.q) == f)) && (c.list.length ? c.list.some((x) => hit(x.j, c.list.map((y) => y.q))) : hit(c.j, []))) };
  }).filter((g) => g.cards.length);
  return <>
    <Switcher at="/quotations" />
    <div className="row"><H2 style={{ margin: 0 }}>Quotations</H2><button className="p" onClick={newQuoteForm}>+ New quotation</button></div>
    <p><button onClick={() => openSheet(() => <ItemPicker a={null} />, "Item library")}>📚 Item library and import</button></p>
    <input type="search" aria-label="Search quotations" placeholder="Search project, client or quote number" value={ui.qFind || ""} style={{ width: "100%" }} onChange={(e) => { ui.qFind = e.target.value; commit(); }} />
    <div className="chips">{["All", "Draft", "Sent", "Approved"].map((t) => <Chip key={t} on={f == t} onClick={() => { ui.qf = t; commit(); }}>{t} {t == "All" ? all.length : all.filter((x) => tagFor(x.j, x.q) == t).length}</Chip>)}</div>
    {cards.length ? cards.map((g) => <ClientGroup key={g.id} g={g} note={projectsNote(g.cards.length)}>{g.cards.map((c) => c.list.length
      ? <QuoteCard key={c.j.id} title={c.title} client={g.id} list={c.list} asked={f} />
      : <NotStarted key={c.j.id} title={c.title} sub="No quotation yet" action="+ Quotation" onClick={() => newQuoteForm(c.i)} />)}</ClientGroup>) : <p className="m">{find ? "Nothing matches your search." : f == "All" ? "No quotations yet." : `No ${f.toLowerCase()} quotations yet.`}</p>}
  </>;
}

export function InvoiceList() {
  const { jobs } = useStore();
  const l = byClient(jobs.map((j, i) => ({ j, i })).filter(({ j }) => j.inv || (j.q && j.stage >= 4)));
  return <>
    <Switcher at="/invoices" />
    <H2 style={{ marginTop: 0 }}>Invoices</H2>
    {!l.some((g) => g.items.some((x) => x.j.inv)) && <p className="m">No invoices yet. Convert an approved quotation to create one.</p>}
    {l.map((g) => <ClientGroup key={g.id} g={g} note={projectsNote(g.items.length)}>{g.items.map(({ j, i }) => j.inv ? <button key={j.id} className="card job" onClick={() => openI(i)}>
      <span className="row" style={{ flexWrap: "nowrap", alignItems: "flex-start" }}><JobTitle>{j.inv.title || titleOf(j)}</JobTitle><span className={`tag ${invTag(j) == "Paid" ? "Approved" : "Sent"}`}>{invTag(j)}</span></span>
      <small>{j.inv.no} · due {dmy(j.inv.expiry)}</small>
      <span className="row" style={{ marginTop: 10 }}><b>₹{m(calc(j.inv).t)}</b><small>Balance ₹{m(r2(calc(j.inv).t - paid(j)))}</small></span>
    </button> : <NotStarted key={j.id} title={titleOf(j)} sub={`Approved, ready to invoice · ₹${m(calc(j.q).t)}`} action="Convert to invoice" onClick={() => convert(i)} />)}</ClientGroup>)}
  </>;
}

/** Grand total that counts up to the new value, as the original animate() did. */
function Total({ value }) {
  const ref = useRef();
  useEffect(() => {
    const e = ref.current, to = value, from = ui.shown, t0 = performance.now();
    ui.shown = to;
    if (from == to || matchMedia("(prefers-reduced-motion:reduce)").matches) { e.textContent = "₹" + m(to); return; }
    let raf;
    const f = (t) => { const p = Math.min(1, (t - t0) / 450); e.textContent = "₹" + m(from + (to - from) * (1 - (1 - p) ** 3)); if (p < 1) raf = requestAnimationFrame(f); };
    raf = requestAnimationFrame(f);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  return <b className="n" id="total" ref={ref}>₹{m(value)}</b>;
}

/** Numbered points, as in the PDF: headings stand on their own and restart the count. */
const Points = ({ text }) => <div className="pts">{points(text).map((p, k) => p.n == null ? <b key={k}>{p.t}</b> : <div key={k}><span>{p.n}.</span><span>{p.t}</span></div>)}</div>;

/** Whether the client can see this quotation, with the button to change it. */
function ClientShare({ i, j, q, qid }) {
  useLogins();
  const [busy, setBusy] = useState(false), [res, setRes] = useState(null);
  const seen = q.shown !== false ? clientsSeeing(j.id) : [];
  const share = async () => { setBusy(true); try { setRes(await shareQuote(i, qid)); } catch (e) { toast(e.message); } setBusy(false); };
  return <div className="card">
    <div className="row"><span><b>Client portal</b><small style={{ display: "block" }}>{seen.length ? `${seen.map((c) => c.name || c.email).join(", ")} can see this${q.opt ? ` on the ${q.opt} page` : ". Choose High, Mid or Low to place it on a page"}.` : "The client cannot see this quotation."}</small></span>
      {seen.length ? <button onClick={() => { setRes(null); hideQuote(i, qid); }}>Hide from client</button> : <button className="p" disabled={busy || !q.opt} onClick={share}>{busy ? "Sharing…" : "Share with client"}</button>}</div>
    {!seen.length && !q.opt && <p className="warn">Choose High, Mid or Low above first.</p>}
    {res && !res.length && <ShareNote clients={res} what="this quotation" />}
  </div>;
}

function Preview({ q, T, inv, got }) {
  let n = 0;
  return <div className="paper">
    <div className="ph"><img src={logoUrl} alt="L-Space" width="76" /><address>{ADDRESS}<br />+91 7550221993<br />enquiries.lspace@gmail.com<br />www.lspace.in{!q.hideGstin && <><br />GSTIN 33AAJFL6780H1Z2</>}</address></div>
    <div className="ttl">{inv ? (q.noTax ? "Invoice" : "Tax invoice") : "Estimated quote"}<span>.</span></div>
    <div className="meta">
      <div><i>{inv ? "Invoice no" : "Quote no"}</i>{q.no}</div><div><i>Date</i>{dmy(q.date)}</div>
      <div><i>{inv ? "Due date" : "Valid till"}</i>{dmy(q.expiry)}</div><div><i>Place of supply</i>{q.state == "33" ? "Tamil Nadu (33)" : "Outside Tamil Nadu"}</div>
      {!inv && q.opt && <div><i>Options</i>{q.opt}</div>}
    </div>
    <div className="bill"><div><i>{inv ? "Billed to" : "Prepared for"}</i><b>{q.client}</b><br />{q.addr}{q.gstin && !q.hideGstin && <><br />GSTIN {q.gstin}</>}</div><div className="amt"><i>Grand total</i><b>₹{m(T.t)}</b></div></div>
    <p>{q.subject}</p>
    {q.sections.filter((s) => s.items.length).map((s, si) => <div key={si}>
      <div className="sh"><span>{s.name}</span><span>{m(sectionTotal(s))}</span></div>
      {s.items.map((x, xi) => <div key={xi} className="li"><em>{String(++n).padStart(2, "0")}</em><div>
        <b>{x.title}</b>{q.showHsn ? " · HSN/SAC " + (x.hsn || HSN) : ""}
        <Points text={x.desc} />
        {(+x.qty || +x.rate) ? <div className="calc"><span>{m(x.qty)} {x.unit} × {m(x.rate)}</span><b>{m(r2(x.qty * x.rate))}</b></div> : null}
      </div></div>)}
    </div>)}
    <div className="sum">{sumRows(q, T).map((x) => <div key={x[0]}><span>{x[0]}</span><span>{x[1]}</span></div>)}</div>
    {inv && <div className="sum"><div><span>Received</span><span>{m(got)}</span></div><div><span>Balance due</span><span>₹{m(r2(T.t - got))}</span></div></div>}
    <p><i>Amount in words</i>{words(T.t)}</p>
    {inv ? (q.bank ? <p><i>Payment details</i>{q.bank.split("\n").map((l, k) => <span key={k}>{k > 0 && <br />}{l}</span>)}</p> : null)
      : <div className="pay">{splitOf(q).map((p, i, a) => <div key={i}><b>{p}%</b>₹{m((T.t * p) / 100)}<i>{splitNote(i, a.length)}</i></div>)}</div>}
    <p>{q.notes}</p>
    <div className="ttl sm">Terms<span>.</span></div>
    {termBlocks(q.terms).map(([h, l], k) => <div key={k}><i className="th">{h}</i><Points text={l.join("\n")} /></div>)}
  </div>;
}

export function DocEditor({ inv }) {
  const { jobs } = useStore();
  const { id: at, qid } = useParams(), i = +at, j = jobs[i];
  const [msg, setMsg] = useState("");
  if (!j || (inv && !j.inv) || (qid && !getDoc(i, false, qid))) return <Navigate to={inv ? "/invoices" : "/quotations"} replace />;
  const q = getDoc(i, inv, qid), T = calc(q), got = inv ? paid(j) : 0;

  /** Set a field by dotted path, the original set(). */
  const set = (path, v) => { const p = path.split("."), k = p.pop(); p.reduce((o, x) => o[x], q)[k] = v; commit(); };
  const fld = (label, path, val, type = "text", extra = {}) => type == "date"
    ? <DateFld label={label} value={val} onCommit={(v) => set(path, v)} />
    : <Fld label={label} type={type} value={val} onCommit={(v) => set(path, v)} {...extra} />;
  const main = inv || q === j.q, others = inv ? [] : quotesOf(j);
  const area = (label, path, val, rows) => <AreaFld label={label} rows={rows} value={val} onCommit={(v) => set(path, v)} />;
  const details = (id) => ({ open: ui.open == id, onToggle: (e) => { if (e.currentTarget.open) ui.open = id; } });

  const pdf = async () => {
    try {
      const D = await makeDoc(q, inv, got);
      const how = await saveFile(new Blob([await D.save()], { type: "application/pdf" }), q.no.replace(/[^\w -]/g, "-") + ".pdf");
      toast(how == "saved" ? "PDF saved" : "PDF downloaded");
    } catch (e) { setMsg("The PDF was not saved. Try again."); }
  };
  const copyMsg = () => {
    const t = `Hello ${q.client}, here is our ${inv ? "invoice" : "quotation"} ${q.no}${!inv && q.opt ? ` (${q.opt})` : ""} for ${q.title || titleOf(j)}. Grand total Rs. ${m(calc(q).t)}, ${inv ? "due on" : "valid till"} ${dmy(q.expiry)}. - LSPACE`;
    try { navigator.clipboard.writeText(t).then(() => toast("Message copied"), () => setMsg(t)); } catch (e) { setMsg(t); }
  };
  const items = (a) => q.sections[a].items;
  const move = (a, b, d) => { const l = items(a), c = b + d; if (l[c]) { [l[b], l[c]] = [l[c], l[b]]; ui.open = a + "-" + c; commit(); } };
  const dup = (a, b) => { const l = items(a); l.splice(b + 1, 0, { ...l[b] }); commit(); };
  const keep = (a, b) => { const x = items(a)[b]; if (!x.title) return; const k = addToLib({ t: x.title, d: x.desc, u: x.unit, r: x.rate }); Object.assign(db.lib[k], { d: x.desc, u: x.unit }); commit(); setMsg("Saved to library."); };
  const resync = () => { const o = q; j.inv = { ...invoiceFrom(i), no: o.no, date: o.date, expiry: o.expiry, bank: o.bank, received: o.received }; commit(); toast("Items reloaded"); };
  const picker = (a) => openSheet(() => <ItemPicker a={a} q={q} />, "Item library");
  /** Floating "+ Add work": straight to the library for one section, otherwise ask which section. */
  const addWork = () => q.sections.length == 1 ? picker(0) : openSheet(function WhichSection() {
    return <>
      <div className="row"><h2 style={{ margin: 0 }}>Add work to…</h2><button onClick={closeSheet}>Close</button></div>
      <div className="list card">{q.sections.map((s, a) => <button key={a} onClick={() => picker(a)}><span>{s.name || "Section " + (a + 1)}</span><small>{s.items.length} item{s.items.length == 1 ? "" : "s"}</small></button>)}</div>
      <p><button onClick={() => { q.sections.push({ name: "New section", items: [] }); commit(); picker(q.sections.length - 1); }}>+ New work section</button></p>
    </>;
  }, "Add work");
  /** Payment split (Advance / Running / Final %). The "Phase N - X%" lines in the terms follow it. */
  const applySplit = (sp) => {
    setDocSplit(q, sp);
    // The work schedule that takes its amounts from this document shows the same shares.
    for (const s of [j.sch, ...(j.schAlts || [])]) if (s && schQuote(schView(j, s)) === q && phases(s).length === sp.length) s.pay = [...sp];
    commit();
  };
  const setSplit = (k, v) => { const sp = [...splitOf(q)]; sp[k] = Math.max(0, Math.min(100, +v || 0)); applySplit(sp); };
  const addPart = () => { const sp = [...splitOf(q)]; sp.splice(sp.length - 1, 0, 0); applySplit(sp); toast("Part added: set its %"); };
  const removePart = (k) => { const sp = [...splitOf(q)]; if (sp.length < 2) return; const [x] = sp.splice(k, 1); sp[Math.min(k, sp.length - 1)] += x; applySplit(sp.map((v) => Math.round(v * 100) / 100)); };
  const flag = (k, v) => { q[k] = v; commit(); };

  const Actions = () => inv
    ? <p><button onClick={resync}>Reload items from quotation</button></p>
    : <>
      <p>{j.stage < 4 ? <>{main && <button onClick={() => { j.stage = 3; commit(); }}>Mark as sent</button>} <button className="p" disabled={!(T.t > 0)} onClick={() => approve(i, qid)}>Client approved</button></>
          : !main ? !j.inv && <button className="p" disabled={!(T.t > 0)} onClick={() => approve(i, qid)}>Client approved this one instead</button>
          : j.inv ? <button className="p" onClick={() => openI(i)}>Open invoice</button>
            : <button className="p" disabled={!(T.t > 0)} onClick={() => convert(i)}>Convert to invoice</button>}</p>
    </>;

  const bar = <div className="bar row">
    <div><small>{q.no}{!inv && q.opt ? " · " + q.opt : ""} · Grand Total</small><Total value={T.t} /></div>
    <div>{["Edit", "Preview"].map((x) => <span key={x}><button className={ui.mode == x ? "p" : ""} onClick={() => { ui.mode = x; commit(); }}>{x}</button> </span>)}<button onClick={pdf}>PDF</button>{ui.mode != "Preview" && <> <button className="add-work" onClick={addWork}>+ Add work</button></>}</div>
    <small id="msg">{msg}</small>
  </div>;
  // Kept out of the sticky bar so it does not cover the page while scrolling on smaller screens.
  const convertBtn = !inv && (main || j.stage < 4) && <button className="p" style={{ width: "100%", margin: "4px 0 10px" }} onClick={() => toInvoice(i, qid)}>{j.inv ? "Open invoice" : "Convert to invoice"}</button>;
  // Which option this quotation is, the project's other quotations, and whether the client sees it.
  const optRow = !inv && <>
    {others.length > 1 && <div className="chips">{others.map((x, k) => <Chip key={x.id || k} on={x === q} onClick={() => openQ(i, x === j.q ? undefined : x.id)}>{x.opt || x.no} · ₹{m(calc(x).t)}</Chip>)}</div>}
    <div className="card row opt-row"><b>Options</b><div className="pill-list">{OPTS.map((o) => <button key={o} className={q.opt == o ? "on" : ""} aria-pressed={q.opt == o} onClick={() => set("opt", o)}>{o}</button>)}</div><button onClick={() => duplicateQuote(i, qid)}>Create a duplicate</button></div>
    <ClientShare key={qid || "main"} i={i} j={j} q={q} qid={qid} />
  </>;
  const share = <p><button onClick={copyMsg}>Copy message for WhatsApp</button><br /><small>To share the PDF, download it with the PDF button, then attach it in WhatsApp or email.</small></p>;
  const back = <button onClick={() => go(inv ? "/invoices" : "/quotations")}>← All {inv ? "invoices" : "quotations"}</button>;

  const docs = j.id && <Docs section="billing" jobId={j.id} title="Invoices, quotations and receipts" cats={inv ? ["Invoice", "Receipt", "Quotation", "Other"] : ["Quotation", "Invoice", "Receipt", "Other"]} hint="Signed copies, receipts and bills issued outside this app." />;
  if (ui.mode == "Preview") return <>{back}{bar}{convertBtn}{optRow}<Preview q={q} T={T} inv={inv} got={got} /><Actions />{share}{docs}</>;

  let n = 0;
  return <>
    {back}{bar}{convertBtn}{optRow}
    <details className="card" {...details("head")}>
      <summary><strong>{inv ? "Invoice" : "Quote"} and client details</strong></summary>
      <div className="grid">
        {fld(inv ? "Invoice name" : "Quotation name", "title", q.title || titleOf(j))}
        {fld(inv ? "Invoice No" : "Quote No", "no", q.no)}
        {fld(inv ? "Invoice Date" : "Quote Date", "date", q.date, "date")}
        {fld(inv ? "Due Date" : "Expiry Date", "expiry", q.expiry, "date")}
        <Sel label="Place of supply" value={q.state} options={[["33", "Tamil Nadu (33)"], ["other", "Outside Tamil Nadu"]]} onChange={(v) => set("state", v)} />
        {fld("Bill to", "client", q.client)}
        {fld("Client GSTIN", "gstin", q.gstin)}
      </div>
      {area("Billing address", "addr", q.addr, 2)}
      {area("Subject", "subject", q.subject, 2)}
    </details>
    <details className="card" {...details("tax")}>
      <summary><strong>GST, GST numbers and HSN</strong><small> {q.noTax ? "No GST" : "GST on"} · GSTIN {q.hideGstin ? "hidden" : "shown"} · HSN {q.showHsn ? "shown" : "hidden"}</small></summary>
      <label className="line check"><input type="checkbox" checked={!q.noTax} onChange={(e) => flag("noTax", !e.target.checked)} /><span>Charge GST (CGST + SGST, or IGST)<small> Untick for a bill without GST: the tax lines go and the total drops by the tax.</small></span></label>
      <label className="line check"><input type="checkbox" checked={!q.hideGstin} onChange={(e) => flag("hideGstin", !e.target.checked)} /><span>Show GST numbers<small> LSPACE GSTIN and the client GSTIN on the document</small></span></label>
      <label className="line check"><input type="checkbox" checked={!!q.showHsn} onChange={(e) => flag("showHsn", e.target.checked)} /><span>Show HSN/SAC codes<small> Next to each item. Standard code {HSN}.</small></span></label>
      <p><button onClick={() => { q.sections.forEach((s) => s.items.forEach((x) => { x.hsn = HSN; })); commit(); toast("HSN/SAC " + HSN + " set on every item"); }}>Set HSN/SAC {HSN} on every item</button></p>
    </details>
    {q.sections.map((s, a) => <div key={a}>
      <div className="row sec">{fld("Work section", `sections.${a}.name`, s.name)}<strong>₹{m(sectionTotal(s))}</strong></div>
      {s.items.map((x, b) => {
        const p = `sections.${a}.items.${b}`, id = a + "-" + b;
        return <div key={b} className="card item">
          <div className="row" style={{ flexWrap: "nowrap", alignItems: "flex-start" }}><strong>{++n}. {x.title || "New item"}</strong><strong>{m(r2(x.qty * x.rate))}</strong></div>
          <div className="grid three">
            {fld("Qty", p + ".qty", x.qty, "number", { step: "any" })}
            <Sel label="Unit" value={x.unit} options={UNITS.map((u) => [u, u])} onChange={(v) => set(p + ".unit", v)} />
            {fld("Rate", p + ".rate", x.rate, "number", { step: "any" })}
          </div>
          <details {...details(id)}>
            <summary>Description, measurements, GST</summary>
            {area("Title", p + ".title", x.title, 2)}
            {area("Scope points (one per line)", p + ".desc", x.desc, 6)}
            <label>Measurements, one per line: 13x7 or 12x7x2 (fills Qty)<Area rows={2} value={x.meas} onCommit={(v) => { x.meas = v; const val = measure(v); if (val) x.qty = val; commit(); }} /></label>
            {planBoxes(x.meas).length > 0 && <div className="plan">{planBoxes(x.meas).map((r, k) => <div key={k} style={{ width: r.w, height: r.h }}>{r.label}</div>)}</div>}
            <div className="grid">
              <Sel label="GST %" value={x.gst} options={[0, 5, 12, 18, 28].map((g) => [g, g + "%"])} onChange={(v) => set(p + ".gst", +v)} />
              {fld("HSN/SAC", p + ".hsn", x.hsn || HSN)}
            </div>
            <p><button onClick={() => move(a, b, -1)}>↑</button> <button onClick={() => move(a, b, 1)}>↓</button> <button onClick={() => dup(a, b)}>Duplicate</button> <button onClick={() => keep(a, b)}>Save to library</button> <button onClick={() => { s.items.splice(b, 1); ui.open = ""; commit(); }}>Delete</button></p>
          </details>
        </div>;
      })}
      <p><button className="p" onClick={() => picker(a)}>+ Add work</button> {q.sections.length > 1 && !s.items.length && <button onClick={() => { q.sections.splice(a, 1); commit(); }}>Remove empty section</button>}</p>
    </div>)}
    <button onClick={() => { q.sections.push({ name: "New section", items: [] }); commit(); }}>+ Add work section (electrical, civil, painting…)</button>
    <H2>Totals</H2>
    <div className="card">
      <div className="grid">
        <Sel label="Discount type" value={q.discType} options={[["%", "Percent"], ["₹", "Amount"]]} onChange={(v) => set("discType", v)} />
        {fld("Discount", "disc", q.disc, "number")}
        {fld("Site Management & Handling Fee %", "fee", q.fee ?? 0, "number", { min: 0, step: "any" })}
      </div>
      {sumRows(q, T).map((x) => <div key={x[0]} className="row"><span>{x[0]}</span><strong>{x[1]}</strong></div>)}
      <small>{words(T.t)}</small>
      {inv && <>
        <H2>Payment</H2>
        {payments(j).length
          ? <div className="row"><span>Amount received ({payments(j).filter((x) => +x.amount).length} payment{payments(j).filter((x) => +x.amount).length == 1 ? "" : "s"})</span><strong>{m(paid(j))}</strong></div>
          : <label>Amount received<In type="number" min="0" step="any" value={paid(j)} onCommit={(v) => set("received", Math.max(0, +v))} /></label>}
        <div className="row"><span>Balance due</span><strong>{m(r2(T.t - paid(j)))}</strong></div>
        <p className="row"><button className="p" onClick={() => newPayment(i)}>+ Add payment</button><button onClick={() => { ui.payOpen = j.id; go("/payments"); }}>All payments and receipts</button></p>
        {area("Bank or UPI details (printed on the invoice)", "bank", q.bank || "", 3)}
      </>}
      <H2>Payment schedule</H2>
      <div className={"grid " + (splitOf(q).length == 3 ? "three" : "split-n")}>{splitNames(splitOf(q).length).map((p, k) => <label key={k + p}><span className="row">{p} %{splitOf(q).length > 1 && <button type="button" className="x" aria-label={"Remove " + p} onClick={() => removePart(k)}>✕</button>}</span><In type="number" min="0" max="100" step="any" value={splitOf(q)[k]} onCommit={(v) => setSplit(k, v)} /></label>)}</div>
      {splitNames(splitOf(q).length).map((p, k) => <div key={k + p} className="row"><span>{p} {splitOf(q)[k]}%</span><span>{m((T.t * splitOf(q)[k]) / 100)}</span></div>)}
      {Math.round(splitOf(q).reduce((a, b) => a + b, 0) * 100) / 100 != 100 && <p className="warn" role="alert">The parts add up to {Math.round(splitOf(q).reduce((a, b) => a + b, 0) * 100) / 100}%, not 100%.</p>}
      <p className="row"><button onClick={addPart}>+ Add payment part</button>{splitOf(q).join() != SPLIT.join() && <button onClick={() => { applySplit([...SPLIT]); }}>Back to {SPLIT.join(" / ")}</button>}</p>
    </div>
    <details className="card">
      <summary><strong>Notes and terms</strong></summary>
      {area("Notes", "notes", q.notes, 3)}
      {area("Terms and conditions", "terms", q.terms, 14)}
    </details>
    <Actions />
    {share}
    {docs}
    <p className="delrow">{inv
      ? <DeleteButton onClick={() => deleteInvoice(i, () => go("/invoices"))}>Delete this invoice</DeleteButton>
      : <DeleteButton onClick={() => deleteQuote(i, () => go("/quotations"), qid)}>Delete this quotation</DeleteButton>}</p>
  </>;
}
