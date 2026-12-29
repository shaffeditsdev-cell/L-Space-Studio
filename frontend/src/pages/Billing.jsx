import { useEffect, useRef, useState } from "react";
import { useParams, useSearchParams, Navigate } from "react-router-dom";
import { db, ui, useStore, commit } from "../store/db.js";
import { go } from "../lib/nav.js";
import { toast, saveFile, logoUrl } from "../lib/fx.js";
import { H2, Chip, JobTitle, Fld, AreaFld, Sel, DateFld, Area, In } from "../components/ui.jsx";
import { ask, openSheet, closeSheet, DeleteButton } from "../components/Sheet.jsx";
import { BillingTabs, newPayment } from "./Payments.jsx";
import { ItemPicker } from "./ItemLibrary.jsx";
import { makeDoc } from "../lib/pdfQuote.js";
import { calc, m, r2, rs, dmy, words, sumRows, sectionTotal, termBlocks, snap, invTag, paid, measure, planBoxes, invoiceFrom, UNITS, SPLIT, HSN, splitOf, payments, splitNames, splitNote, TIERS, tierName, tierWork, hasWork, tierDoc, okDoc, creditOf, dueIn, planRows, gstOK, titleOf, quotesOf, quoteTag, inInvoice, invView, invViews, mergedIn, ADDRESS, points, optOf, setDocSplit, setTerms, isProject, siteOf, contactText, moveSection, groupOf } from "../lib/core.js";
import { phases, schSource, schView } from "../lib/schedule.js";
import { getDoc, openQ, openI, toInvoice, approve, markSent, newQuoteForm, cancelInvoice, newRefund, newCredit, voidCredit, openQuote, addQuote, dropQuote, markQuote, invoiceQuote, quoteAt, changeOk, changeQuote, unapprove, splitInvoice } from "../store/actions.jsx";
import { expText, nextPay } from "../lib/biz.js";
import { clientName, clientOf, key } from "../lib/clients.js";
import { openViewer } from "../components/Viewer.jsx";
import { openArrange, MoveRow } from "../components/Arrange.jsx";
import { ShareBox, invKind } from "../components/Share.jsx";
import { addToLib } from "../lib/catalog.js";
import { Docs } from "../components/Docs.jsx";

const Switcher = BillingTabs;

/** One row for every price option of a quotation that has work in it. A quotation without prices yet keeps one row, so it is never hidden. */
const optionRows = (one) => {
  const { q, st } = one, cur = q.tier || "High", l = TIERS.filter((t) => hasWork(q, t));
  return (l.length ? l : [cur]).map((t) => ({ ...one, t, d: tierDoc(q, t), tag: st == "Approved" && l.length > 1 && t != (okDoc(q).tier || "High") ? "Not chosen" : st }));
};
/** All quotations: one card per project, its quotations inside under High, Mid and Low. */
export function QuotationList() {
  const { jobs } = useStore();
  const all = jobs.flatMap((j, i) => quotesOf(j).map(({ q, x }) => ({ j, i, q, x, st: quoteTag(j, x) })));
  const shown = all.filter((x) => ui.qf == "All" || x.st == ui.qf);
  const groups = jobs.map((j, i) => ({ j, i, l: shown.filter((x) => x.i == i) })).filter((g) => g.l.length).reverse();
  const open = (r) => { if (r.t != (r.q.tier || "High")) showTier(r.j, r.q, r.x, r.t); openQuote(r.i, r.x, false); };
  return <>
    <Switcher at="/quotations" />
    <div className="row"><H2 style={{ margin: 0 }}>Quotations</H2><button className="p" onClick={newQuoteForm}>+ New quotation</button></div>
    <p><button onClick={() => openSheet(() => <ItemPicker a={null} />, "Item library")}>📚 Item library and import</button></p>
    <div className="chips">{["All", "Draft", "Sent", "Approved"].map((f) => <Chip key={f} on={ui.qf == f} onClick={() => { ui.qf = f; commit(); }}>{f} {f == "All" ? all.length : all.filter((x) => x.st == f).length}</Chip>)}</div>
    {groups.length ? groups.map(({ j, i, l }) => { const rows = l.flatMap(optionRows); return <section key={j.id || i} className="card qp" aria-label={titleOf(j)}>
      <div className="qp-head"><div><JobTitle>{titleOf(j)}</JobTitle><small>{[clientName(j), j.place].filter((t, k, a) => t && t != titleOf(j) && a.indexOf(t) == k).join(" · ")}{j.lost && j.stage < 4 ? " · Lost lead" : ""}</small></div><small>{l.length} quotation{l.length == 1 ? "" : "s"}</small></div>
      {TIERS.map((t) => { const mine = rows.filter((r) => r.t == t); return <div key={t} className="qp-tier"><b className="qp-t">{tierName(t)}</b><div>
        {mine.map((r) => <button key={r.x || "main"} className="qp-row" onClick={() => open(r)} aria-label={`Open ${tierName(t)} quotation ${r.d.no}`}>
          <span><strong>₹{m(calc(r.d).t)}</strong><small>{r.d.no}{r.q.rev ? " R" + r.q.rev : ""} · {dmy(r.q.date)}</small>{l.length > 1 && r.q.title && r.q.title != titleOf(j) && <small>{r.q.title}</small>}</span><span className={`tag ${r.tag}`}>{r.tag}</span></button>)}
        {!mine.length && <small className="qp-none">{ui.qf == "All" ? "No quotation" : `None ${ui.qf.toLowerCase()}`}</small>}
      </div></div>; })}
      {l.map(({ q, x }) => <p key={x || "main"} className="row qp-do">{l.length > 1 && <small>{q.no}</small>}<button onClick={() => invoiceQuote(i, x)}>{inInvoice(j, x) ? "Open invoice" : "Convert to invoice"}</button><DeleteButton small onClick={() => dropQuote(i, x)}>Delete</DeleteButton></p>)}
    </section>; }) : <p className="m">No {ui.qf == "All" ? "" : ui.qf.toLowerCase() + " "}quotations yet.</p>}
  </>;
}

export function InvoiceList() {
  const { jobs } = useStore();
  const have = jobs.map((j, i) => ({ j, i })).filter((x) => x.j.inv).reverse().flatMap(({ j, i }) => invViews(j).map((v, k) => ({ j: v, i, n: k ? v.inv.id : "" }))), wait = jobs.map((j, i) => ({ j, i })).filter((x) => x.j.q && !x.j.inv && x.j.stage >= 4);
  const gone = jobs.flatMap((j) => (j.voids || []).map((v) => ({ v, j })));
  return <>
    <Switcher at="/invoices" />
    <H2 style={{ marginTop: 0 }}>Invoices</H2>
    {have.map(({ j, i, n }) => <button key={i + n} className="card job" onClick={() => openI(i, false, n)}>
      <span className="row" style={{ flexWrap: "nowrap", alignItems: "flex-start" }}><JobTitle>{j.inv.title || j.place}</JobTitle><span className={`tag ${invTag(j) == "Paid" ? "Approved" : "Sent"}`}>{invTag(j)}</span></span>
      <small>{j.inv.no} · {j.inv.client} · due {dmy(j.inv.expiry)}</small>
      <span className="row" style={{ marginTop: 10 }}><b>₹{m(calc(j.inv).t)}</b><small>{dueIn(j) ? `Balance ₹${m(dueIn(j))} · ${expText(nextPay(j))}` : "Nothing left to pay"}</small></span>
    </button>)}
    {!have.length && <p className="m">No invoices yet. Convert an approved quotation to create one.</p>}
    {wait.length > 0 && <><H2>Approved, ready to invoice</H2>{wait.map(({ j, i }) => <div key={i} className="card row"><div><strong>{j.q.title || j.place}</strong><br /><small>₹{m(calc(okDoc(j.q)).t)}</small></div><button className="p" onClick={() => toInvoice(i)}>Convert to invoice</button></div>)}</>}
    {gone.length > 0 && <details className="card"><summary><strong>Cancelled invoices ({gone.length})</strong></summary>{gone.map(({ v, j }) => <div key={v.no + v.void} className="line"><span><b>{v.no}</b><small style={{ display: "block" }}>{v.title || j.place} · cancelled {dmy(v.void)}</small></span><span>₹{m(calc(v).t)} <button onClick={() => openViewer({ title: "Invoice " + v.no, name: v.no + ".pdf", load: () => makeDoc(v, true, 0, 0) })}>Preview</button></span></div>)}</details>}
  </>;
}

async function savePdf(q, inv, got, less) {
  const D = await makeDoc(q, inv, got, less);
  const how = await saveFile(new Blob([await D.save()], { type: "application/pdf" }), q.no.replace(/[^\w -]/g, "-") + ".pdf");
  toast(how == "saved" ? "PDF saved" : "PDF downloaded");
}

/** Before another option is opened: an approved quotation that never noted which option was approved gets it noted, so looking cannot change it. */
export const showTier = (j, q, x, t) => { if (quoteTag(j, x) == "Approved" && !q.okTier && hasWork(q, okDoc(q).tier || "High")) q.okTier = okDoc(q).tier || "High"; pickTier(q, t); };
/** Shows another price option. The one on screen lives in q.sections, the others wait in q.alt with their own numbers. */
export function pickTier(q, t) {
  const cur = q.tier || "High"; if (t == cur) return;
  q.alt ||= {}; q.nos ||= {};
  const main = cur == "High" ? q.no : q.nos.High || q.no.replace(/-[MLS]$/, "");
  q.alt[cur] = q.sections; q.nos[cur] = q.no;
  q.sections = q.alt[t] || [{ name: "Carpentry work", items: [] }];
  q.no = q.nos[t] || (t == "High" ? main : main + "-" + tierName(t)[0]);
  delete q.alt[t]; delete q.nos[t];
  const terms = q.altTerms?.[t] ?? q.terms; (q.altTerms ||= {})[cur] = q.terms; q.terms = terms; delete q.altTerms[t];
  q.tier = t;
}
/** High, Mid and Low: three prices for the same job. Only the approved one becomes the invoice. */
function Options({ q, j, i, x }) {
  // The same work may be saved as one quotation per option: those open from here too, as if it were one quotation.
  const g = groupOf(j, x), peer = (t) => { const r = !hasWork(q, t) && g?.slots[t]; return r && r.x != x ? r : null; }, won = g?.l.find((r) => r.st == "Approved");
  const approved = quoteTag(j, x) == "Approved", okT = won ? okDoc(won.q).tier || "High" : "", main = !!won && !won.x && !approved && !j.inv;
  const cur = q.tier || "High", others = TIERS.filter((t) => t != cur && hasWork(q, t)), empty = !q.sections.some((s) => s.items.length);
  const pick = (t) => { const r = peer(t); if (r) { if ((r.q.tier || "High") != t) showTier(j, r.q, r.x, t); openQuote(i, r.x, false); return; } if (t != cur) showTier(j, q, x, t); ui.open = ""; ui.shown = calc(q).t; commit(); };
  return <>
    <div className="k-opts" role="group" aria-label="Price options">{TIERS.map((t) => <button key={t} aria-pressed={t == cur} onClick={() => pick(t)}>{okT == t ? "✓ " : ""}{tierName(t)}<small>{hasWork(q, t) || peer(t) ? rs(calc(tierDoc(peer(t)?.q || q, t)).t) : "Empty"}</small></button>)}</div>
    {okT && okT != cur && <p className="warn">The client approved the {tierName(okT)} option. You are looking at {tierName(cur)}.</p>}
    {main && hasWork(q, cur) && <p className="row k-btns"><button className="p" onClick={() => changeQuote(i, x, () => openQuote(i, "", false))}>✓ Make {tierName(cur)} the approved option</button></p>}
    {approved && <p className="row k-btns">{okT != cur && hasWork(q, cur) && <button className="p" onClick={() => changeOk(i, x, cur)}>✓ Make {tierName(cur)} the approved option</button>}<button onClick={() => unapprove(i, x)}>Remove the tick (not approved)</button></p>}
    {empty && others.length > 0 && <p className="row k-btns">{others.map((t) => <button key={t} onClick={() => { q.sections = JSON.parse(JSON.stringify(tierWork(q, t))); commit(); toast("Items copied. Change the rates for " + tierName(cur)); }}>Copy items from {tierName(t)}</button>)}</p>}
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

function Preview({ q, T, inv, got, less = 0 }) {
  let n = 0;
  return <div className="paper">
    <div className="ph"><img src={logoUrl} alt="L-Space" width="76" /><address>{ADDRESS}<br />+91 7550221993<br />enquiries.lspace@gmail.com<br />www.lspace.in{!q.hideGstin && <><br />GSTIN 33AAJFL6780H1Z2</>}</address></div>
    <div className="ttl">{inv ? (q.noTax ? "Invoice" : "Tax invoice") : "Estimated quote"}<span>.</span></div>
    <div className="meta">
      <div><i>{inv ? "Invoice no" : "Quote no"}</i>{q.no}{q.rev ? " R" + q.rev : ""}</div><div><i>Date</i>{dmy(q.date)}</div>
      <div><i>{inv ? "Due date" : "Valid till"}</i>{dmy(q.expiry)}</div><div><i>Place of supply</i>{q.state == "33" ? "Tamil Nadu (33)" : "Outside Tamil Nadu"}</div>
      {!inv && optOf(q) && <div><i>Options</i>{tierName(optOf(q))}</div>}
    </div>
    <div className="bill big"><div><i>{inv ? "Billed to" : "Prepared for"}</i><b>{q.client}</b><br />{siteOf(q).name && <strong className="site">{siteOf(q).name}</strong>}<span style={{ whiteSpace: "pre-line" }}>{siteOf(q).addr}</span>{q.gstin && !q.hideGstin && <><br />GSTIN {q.gstin}</>}{contactText(q) && <strong className="contact">{contactText(q)}</strong>}</div></div>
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
    {inv && <div className="sum">{less > 0 && <div><span>Credit</span><span>-{m(less)}</span></div>}<div><span>Received</span><span>{m(got)}</span></div><div><span>Balance due</span><span>₹{m(r2(Math.max(0, T.t - less - got)))}</span></div></div>}
    <p><i>Amount in words</i>{words(T.t)}</p>
    {inv ? (q.bank ? <p><i>Payment details</i>{q.bank.split("\n").map((l, k) => <span key={k}>{k > 0 && <br />}{l}</span>)}</p> : null)
      : <div className="pay">{splitOf(q).map((p, i, a) => <div key={i}><b>{p}%</b>₹{m((T.t * p) / 100)}<i>{splitNote(i, a.length)}</i></div>)}</div>}
    <p>{q.notes}</p>
    <div className="ttl sm">Terms<span>.</span></div>
    {termBlocks(q.terms).map(([h, l], k) => <div key={k}><i className="th">{h}</i><Points text={l.join("\n")} /></div>)}
  </div>;
}

/** On an invoice that further quotations were added to: a button for each, to give it an invoice of its own. j: the project seen through invoice n. */
export function SplitOut({ j, i, n }) {
  const l = mergedIn(j.inv);
  return l.length > 0 && <div className="warn"><p style={{ margin: "0 0 8px" }}>This invoice has {l.length == 1 ? "another quotation" : l.length + " other quotations"} added to it.</p>{l.map((f) => { const q = quoteAt(j, f == "main" ? "" : f); return <button key={f} onClick={() => splitInvoice(i, n, f)}>Make {q ? q.title || q.no : "it"} a separate invoice</button>; })}</div>;
}
export function DocEditor({ inv }) {
  const { jobs } = useStore();
  const i = +useParams().id, j = jobs[i], [sp] = useSearchParams(), at = (inv && sp.get("v")) || "", n0 = at && j?.inv?.id == at ? "" : at, x = inv ? "" : sp.get("x") || "", fromP = !!x || sp.has("p") || (!!j && isProject(j));
  const [msg, setMsg] = useState("");
  if (!j || (inv && !j.inv)) return <Navigate to={inv ? "/invoices" : "/quotations"} replace />;
  if (n0 && !(j.invs || []).some((v) => v.id == n0)) return <Navigate to={`/projects/${i}?tab=Billing`} replace />;
  if (x && !quoteAt(j, x)) return <Navigate to={`/projects/${i}?tab=Billing`} replace />;
  const V = inv ? invView(j, n0) : j; // the project as if this were its only invoice: its own payments, balance and plan
  const q = x ? quoteAt(j, x) : inv ? V.inv : getDoc(i, false), T = calc(q), got = inv ? paid(V) : 0, less = inv ? creditOf(V) : 0;

  /** Set a field by dotted path, the original set(). */
  const set = (path, v) => { const p = path.split("."), k = p.pop(); p.reduce((o, x) => o[x], q)[k] = v; commit(); };
  const fld = (label, path, val, type = "text", extra = {}) => type == "date"
    ? <DateFld label={label} value={val} onCommit={(v) => set(path, v)} />
    : <Fld label={label} type={type} value={val} onCommit={(v) => set(path, v)} {...extra} />;
  const area = (label, path, val, rows) => <AreaFld label={label} rows={rows} value={val} onCommit={(v) => set(path, v)} />;
  const details = (id) => ({ open: ui.open == id, onToggle: (e) => { if (e.currentTarget.open) ui.open = id; } });

  const pdf = async () => {
    try {
      await savePdf(q, inv, got, less);
    } catch (e) { setMsg("The PDF was not saved. Try again."); }
  };
  const copyMsg = () => {
    const t = `Hello ${q.client}, here is our ${inv ? "invoice" : "quotation"} ${q.no}${!inv && optOf(q) ? ` (${tierName(optOf(q))})` : ""} for ${q.title || titleOf(j)}. Grand total Rs. ${m(calc(q).t)}, ${inv ? "due on" : "valid till"} ${dmy(q.expiry)}. - LSPACE`;
    try { navigator.clipboard.writeText(t).then(() => toast("Message copied"), () => setMsg(t)); } catch (e) { setMsg(t); }
  };
  const items = (a) => q.sections[a].items;
  const moveSec = (a, d) => { if (q.sections[a + d]) { moveSection(q.sections, a, a + d); ui.open = ""; commit(); } };
  /** The clinic or site name and contact details that the project already knows and this document does not show yet. */
  const c = clientOf(j), known = { site: siteOf(q).name || key(q.addr).includes(key(titleOf(j))) ? "" : titleOf(j), phone: q.phone ? "" : j.phone || c?.phone || "", email: q.email ? "" : c?.email || "" }, canFill = Object.values(known).some(Boolean);
  const fill = () => { for (const k in known) if (known[k]) q[k] = known[k]; commit(); toast("Filled in from the project"); };
  const setSite = (v) => { const s = siteOf(q); q.addr = s.addr; q.site = v.trim(); commit(); };
  const dup = (a, b) => { const l = items(a); l.splice(b + 1, 0, { ...l[b] }); commit(); };
  const keep = (a, b) => { const x = items(a)[b]; if (!x.title) return; const k = addToLib({ t: x.title, d: x.desc, u: x.unit, r: x.rate }); Object.assign(db.lib[k], { d: x.desc, u: x.unit }); commit(); setMsg("Saved to library."); };
  const same = (a, b) => JSON.stringify({ ...a, rev: 0, saved: "" }) === JSON.stringify({ ...b, rev: 0, saved: "" });
  const revise = () => {
    const last = q.history[q.history.length - 1];
    if (last && same(snap(q), snap(last))) { toast(`No changes since R${last.rev}`); return; }
    q.history.push({ ...snap(q), saved: new Date().toISOString() }); q.rev++; commit(); toast(`Saved as R${q.rev - 1}`);
  };
  const restore = (k) => { const h = q.history, n = { ...snap(h[k]), rev: q.rev + 1, history: [...h, snap(q)] }; if (x) j.more[j.more.indexOf(q)] = { ...n, id: q.id, st: q.st }; else j.q = n; commit(); };
  const resync = () => { const o = q; const { credits, fix, next, split, id } = o; // money already recorded on the invoice and its add-ons stay
    if (o.src && !quoteAt(j, o.src)) { toast("The quotation this invoice came from was deleted."); return; } const f = invoiceFrom(i, o.src), fresh = { ...f, ...(id && { id }), no: o.no, date: o.date, expiry: o.expiry, bank: o.bank, received: o.received, split, ...(credits && { credits }), ...(fix && { fix }), ...(next && { next }), sections: [...f.sections, ...o.sections.filter((s) => s.addon)] }; if (n0) j.invs[j.invs.indexOf(o)] = fresh; else j.inv = fresh; commit(); toast("Items reloaded"); };
  const picker = (a, at) => openSheet(() => <ItemPicker a={a} q={q} at={at} />, "Item library");
  /** Floating "+ Add work": straight to the library for one section, otherwise ask which section. */
  const addWork = () => q.sections.length == 1 ? picker(0) : openSheet(function WhichSection() {
    return <>
      <div className="row"><h2 style={{ margin: 0 }}>Add work to…</h2><button onClick={closeSheet}>Close</button></div>
      <div className="list card">{q.sections.map((s, a) => <button key={a} onClick={() => picker(a)}><span>{s.name || "Section " + (a + 1)}</span><small>{s.items.length} item{s.items.length == 1 ? "" : "s"}</small></button>)}</div>
      <p><button onClick={() => { q.sections.push({ name: "New section", items: [] }); commit(); picker(q.sections.length - 1); }}>+ New work section</button></p>
    </>;
  }, "Add work");
  /** New work agreed after the quotation goes into its own section, so it is easy to see. */
  const addOns = () => { let a = q.sections.findIndex((s) => s.addon && !s.from); if (a < 0) a = q.sections.push({ name: "Add-ons", addon: true, items: [] }) - 1; commit(); picker(a); };
  /** Payment split (Advance / Running / Final %). The "Phase N - X%" lines in the terms follow it. */
  const applySplit = (sp) => {
    setDocSplit(q, sp);
    // The work schedule that takes its amounts from this document shows the same shares.
    for (const s of [j.sch, ...(j.schAlts || [])]) if (s && schSource(schView(j, s))?.q === q && phases(s).length === sp.length) s.pay = [...sp];
    commit();
  };
  const setSplit = (k, v) => { const sp = [...splitOf(q)]; sp[k] = Math.max(0, Math.min(100, +v || 0)); applySplit(sp); };
  const plan = inv ? planRows(V) : [];
  const addPart = () => { const sp = [...splitOf(q)]; sp.splice(sp.length - 1, 0, 0); if (q.fix) q.fix.splice(sp.length - 2, 0, null); applySplit(sp); toast("Part added: set its %"); };
  const removePart = (k) => { const sp = [...splitOf(q)]; if (sp.length < 2) return; if (q.fix) q.fix.splice(k, 1); const [x] = sp.splice(k, 1); sp[Math.min(k, sp.length - 1)] += x; applySplit(sp.map((v) => Math.round(v * 100) / 100)); };
  const flag = (k, v) => { q[k] = v; commit(); };
  const noGst = calc({ ...q, noTax: true }).t;
  const dropGst = () => { flag("noTax", !q.noTax); toast(`${q.noTax ? "GST removed" : "GST added back"}. Total ₹${m(calc(q).t)}`); };

  const Actions = () => inv
    ? <p><button onClick={resync}>Reload items from quotation</button></p>
    : <>
      <p><button onClick={revise}>Save as revision</button>{" "}
        {x ? <>{q.st == "Draft" && <button onClick={() => markQuote(i, x, "Sent")}>Mark as sent</button>} {q.st != "Approved" && <button className="p" disabled={!(T.t > 0)} onClick={() => markQuote(i, x, "Approved")}>Client approved</button>} <button onClick={() => addQuote(i, x)}>Create a duplicate</button></> : j.stage < 4 ? <><button onClick={() => markSent(i)}>Mark as sent</button> <button className="p" disabled={!(T.t > 0)} onClick={() => approve(i)}>Client approved</button></>
          : j.inv ? <button className="p" onClick={() => invoiceQuote(i, "")}>{inInvoice(j, "") ? "Open invoice" : "Convert to invoice"}</button>
            : <button className="p" disabled={!(T.t > 0)} onClick={() => toInvoice(i)}>Convert to invoice</button>}</p>
      {q.history.map((h, k) => <div key={k} className="row card"><span>R{h.rev} · ₹{m(calc(h).t)}{h.saved && <small> · saved {new Date(h.saved).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}</small>}</span><button onClick={() => restore(k)}>Restore</button></div>)}
    </>;

  const bar = <div className="bar row">
    <div><small>{q.no}{q.rev ? " · R" + q.rev : ""} · Grand Total</small><Total value={T.t} /></div>
    <div>{["Edit", "Preview"].map((x) => <span key={x}><button className={ui.mode == x ? "p" : ""} onClick={() => { ui.mode = x; commit(); }}>{x}</button> </span>)}<button onClick={pdf}>PDF</button>{ui.mode != "Preview" && <> <button className="add-work" onClick={addWork}>+ Add work</button></>}</div>
    <small id="msg">{msg}</small>
  </div>;
  // Kept out of the sticky bar so it does not cover the page while scrolling on smaller screens.
  const convertBtn = !inv && <button className="p" style={{ width: "100%", margin: "4px 0 10px" }} onClick={() => invoiceQuote(i, x)}>{inInvoice(j, x) ? "Open invoice" : "Convert to invoice"}</button>;
  const share = <p><button onClick={copyMsg}>Copy message for WhatsApp</button><br /><small>To share the PDF, download it with the PDF button, then attach it in WhatsApp or email.</small></p>;
  const home = fromP ? `/projects/${i}?tab=Billing` : inv ? "/invoices" : "/quotations";
  const back = <button onClick={() => go(home)}>← {fromP ? titleOf(j) : inv ? "All invoices" : "All quotations"}</button>, kind = inv ? invKind(q) : x ? "quotation:" + x : "quotation";

  const docs = j.id && <Docs section="billing" jobId={j.id} title="Invoices, quotations and receipts" cats={inv ? ["Invoice", "Receipt", "Quotation", "Other"] : ["Quotation", "Invoice", "Receipt", "Other"]} hint="Signed copies, receipts and bills issued outside this app." />;
  if (ui.mode == "Preview") return <>{back}{bar}{convertBtn}{!inv && <Options q={q} j={j} i={i} x={x} />}<ShareBox j={j} kind={kind} t={inv ? undefined : q.tier || "High"} /><Preview q={q} T={T} inv={inv} got={got} less={less} /><Actions />{share}{docs}</>;

  let n = 0;
  return <>
    {back}{bar}{convertBtn}{inv && <SplitOut j={V} i={i} n={n0} />}
    {!inv && <Options q={q} j={j} i={i} x={x} />}
    <ShareBox j={j} kind={kind} t={inv ? undefined : q.tier || "High"} />
    <details className="card" {...details("head")}>
      <summary><strong>{inv ? "Invoice" : "Quote"} and client details</strong></summary>
      <div className="grid">
        {fld(inv ? "Invoice name" : "Quotation name", "title", q.title || titleOf(j))}
        {fld(inv ? "Invoice No" : "Quote No", "no", q.no)}
        {fld(inv ? "Invoice Date" : "Quote Date", "date", q.date, "date")}
        {fld(inv ? "Due Date" : "Expiry Date", "expiry", q.expiry, "date")}
        <Sel label="Place of supply" value={q.state} options={[["33", "Tamil Nadu (33)"], ["other", "Outside Tamil Nadu"]]} onChange={(v) => set("state", v)} />
        {fld("Bill to", "client", q.client)}
        <Fld label="Clinic, shop or site" value={siteOf(q).name} onCommit={setSite} />
        {fld("Contact phone", "phone", q.phone || "", "tel")}
        {fld("Contact email", "email", q.email || "", "email")}
        {fld("Client GSTIN", "gstin", q.gstin)}
      </div>
      {q.gstin && !gstOK(q.gstin) && <p className="warn">This GST number does not look right. Check it with the client.</p>}
      {canFill && <p><button onClick={fill}>Fill in {[known.site && "site name", known.phone && "phone", known.email && "email"].filter(Boolean).join(", ")} from the project</button></p>}
      <AreaFld label="Billing address" rows={2} value={siteOf(q).addr} onCommit={(v) => { q.site = siteOf(q).name; set("addr", v); }} />
      {area("Subject", "subject", q.subject, 2)}
    </details>
    <details className="card" {...details("tax")}>
      <summary><strong>GST, GST numbers and HSN</strong><small> {q.noTax ? "No GST" : "GST on"} · GSTIN {q.hideGstin ? "hidden" : "shown"} · HSN {q.showHsn ? "shown" : "hidden"}</small></summary>
      <label className="line check"><input type="checkbox" checked={!q.noTax} onChange={(e) => flag("noTax", !e.target.checked)} /><span>Charge GST (CGST + SGST, or IGST)<small> Untick for a bill without GST: the tax lines go and the total drops by the tax.</small></span></label>
      <label className="line check"><input type="checkbox" checked={!q.hideGstin} onChange={(e) => flag("hideGstin", !e.target.checked)} /><span>Show GST numbers<small> LSPACE GSTIN and the client GSTIN on the document</small></span></label>
      <label className="line check"><input type="checkbox" checked={!!q.showHsn} onChange={(e) => flag("showHsn", e.target.checked)} /><span>Show HSN/SAC codes<small> Next to each item. Standard code {HSN}.</small></span></label>
      <p style={{ display: "flex", flexWrap: "wrap", gap: 8 }}><button onClick={() => { q.sections.forEach((s) => s.items.forEach((x) => { x.hsn = HSN; })); commit(); toast("HSN/SAC " + HSN + " set on every item"); }}>Set HSN/SAC {HSN} on every item</button>{inv && <><button onClick={dropGst}>{q.noTax ? "Add GST back" : "Remove GST value"}{!q.noTax && T.t > noGst && ` (₹${m(r2(T.t - noGst))})`}</button></>}</p>
    </details>
    <p><button onClick={() => openArrange(q)}>↕ Arrange work (drag to sort)</button></p>
    {q.sections.map((s, a) => <div key={a}>
      <div className="row sec">{fld("Work section", `sections.${a}.name`, s.name)}<strong>₹{m(sectionTotal(s))}</strong>{q.sections.length > 1 && <span className="mv-sec"><button aria-label={`Move section ${s.name} up`} disabled={!a} onClick={() => moveSec(a, -1)}>↑</button><button aria-label={`Move section ${s.name} down`} disabled={a == q.sections.length - 1} onClick={() => moveSec(a, 1)}>↓</button></span>}</div>
      {s.items.map((x, b) => {
        const p = `sections.${a}.items.${b}`, id = a + "-" + b;
        return <div key={b} className="card item">
          <div className="row" style={{ flexWrap: "nowrap", alignItems: "flex-start" }}><strong>{++n}. {x.title || "New item"}</strong><strong>{m(r2(x.qty * x.rate))}</strong></div>
          <MoveRow q={q} a={a} b={b} n={n} onAdd={() => picker(a, b)} />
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
            <p><button onClick={() => dup(a, b)}>Duplicate</button> <button onClick={() => keep(a, b)}>Save to library</button> <button onClick={() => { s.items.splice(b, 1); ui.open = ""; commit(); }}>Delete</button></p>
          </details>
        </div>;
      })}
      <p><button className="p" onClick={() => picker(a)}>+ Add work</button> {q.sections.length > 1 && !s.items.length && <button onClick={() => { q.sections.splice(a, 1); commit(); }}>Remove empty section</button>}</p>
    </div>)}
    <button onClick={() => { q.sections.push({ name: "New section", items: [] }); commit(); }}>+ Add work section (electrical, civil, painting…)</button>{inv && <> <button className="p" onClick={addOns}>+ Add-ons</button></>}
    <H2>Totals</H2>
    <div className="card">
      <div className="grid">
        <Sel label="Discount type" value={q.discType} options={[["%", "Percent"], ["₹", "Amount"]]} onChange={(v) => set("discType", v)} />
        {fld("Discount", "disc", q.disc, "number")}
        {fld("Site Management & Handling Fee %", "fee", q.fee ?? 0, "number", { min: 0, step: "any" })}
      </div>
      {sumRows(q, T).map((x) => <div key={x[0]} className="row" style={{ flexWrap: "nowrap" }}><span>{x[0]}</span><strong>{x[1]}</strong></div>)}
      <small>{words(T.t)}</small>
      {inv && <>
        <H2>Payment</H2>
        {payments(V).length || V !== j
          ? <div className="row"><span>Amount received ({payments(V).filter((x) => +x.amount).length} payment{payments(V).filter((x) => +x.amount).length == 1 ? "" : "s"})</span><strong>{m(got)}</strong></div>
          : <label>Amount received<In type="number" min="0" step="any" value={paid(j)} onCommit={(v) => set("received", Math.max(0, +v))} /></label>}
        <div className="row"><span>Balance due</span><strong>{m(dueIn(V))}</strong></div>
        <DateFld label="Next payment expected on" value={q.next || q.expiry} onCommit={(v) => set("next", v)} />
        <p className="row"><button className="p" onClick={() => newPayment(i, n0)}>+ Add payment</button><button onClick={() => { ui.payOpen = j.id; go("/payments"); }}>All payments and receipts</button></p>
        {area("Bank or UPI details (printed on the invoice)", "bank", q.bank || "", 3)}
      </>}
      <H2>{inv ? "Payment plan" : "Payment schedule"}</H2>
      {inv && <p className="m">For tracking only. It is not printed on the invoice. A part that is fully paid keeps its amount.</p>}
      <div className={"grid " + (splitOf(q).length == 3 ? "three" : "split-n")}>{splitNames(splitOf(q).length).map((p, k) => <label key={k + p}><span className="row" style={{ flexWrap: "nowrap" }}>{p} %{splitOf(q).length > 1 && !plan[k]?.lock && <button type="button" className="x" aria-label={"Remove " + p} onClick={() => removePart(k)}>✕</button>}</span><In type="number" min="0" max="100" step="any" disabled={!!plan[k]?.lock} value={splitOf(q)[k]} onCommit={(v) => setSplit(k, v)} /></label>)}</div>
      {inv ? plan.map((r) => <div key={r.i} className="line"><span>{r.name} {r.share}%<small style={{ display: "block" }}>{r.got > 0 && r.left > 0.5 ? `₹${m(r.got)} received, ₹${m(r.left)} left` : r.state}</small></span><span>{m(r.amt)} <span className={"tag " + (r.state == "Paid" ? "Approved" : r.got > 0 ? "Sent" : "")}>{r.state}</span></span></div>)
        : splitNames(splitOf(q).length).map((p, k) => <div key={k + p} className="row"><span>{p} {splitOf(q)[k]}%</span><span>{m((T.t * splitOf(q)[k]) / 100)}</span></div>)}
      {Math.round(splitOf(q).reduce((a, b) => a + b, 0) * 100) / 100 != 100 && <p className="warn" role="alert">The parts add up to {Math.round(splitOf(q).reduce((a, b) => a + b, 0) * 100) / 100}%, not 100%.</p>}
      <p className="row"><button onClick={addPart}>+ Add payment part</button>{splitOf(q).join() != SPLIT.join() && !plan.some((r) => r.lock) && <button onClick={() => { applySplit([...SPLIT]); }}>Back to {SPLIT.join(" / ")}</button>}</p>
    </div>
    {inv && <details className="card" {...details("credit")}>
      <summary><strong>Refund, credit note or write-off</strong>{less > 0 && <small> ₹{m(less)} taken off</small>}</summary>
      <p className="row k-btns"><button onClick={() => newRefund(i, n0)}>Record a refund</button><button onClick={() => newCredit(i, "credit", n0)}>Credit note</button><button onClick={() => newCredit(i, "off", n0)}>Write off balance</button></p>
      {(q.credits || []).map((c) => <div key={c.id} className="line"><span><b>{c.no || "Written off"}</b>{c.void && <span className="tag">Cancelled</span>}<small style={{ display: "block" }}>{dmy(c.date)} · {c.why}</small></span><span>₹{m(c.amt)} {!c.void && <button onClick={() => voidCredit(i, c)}>Undo</button>}</span></div>)}
    </details>}
    <details className="card">
      <summary><strong>Notes and terms</strong></summary>
      {area("Notes", "notes", q.notes, 3)}
      {inv ? area("Terms and conditions", "terms", q.terms, 14) : <>
        <AreaFld key={q.tier || "High"} label={`Terms and conditions for ${tierName(q.tier || "High")}`} rows={14} value={q.terms} onCommit={(v) => { setTerms(q, v); commit(); }} />
        <p className="m">These terms are for {tierName(q.tier || "High")} only. The other options keep their own.</p>
        {TIERS.some((t) => t != (q.tier || "High") && hasWork(q, t)) && <p><button onClick={() => ask({ title: "Use these terms for every option?", text: "The terms of the other options are replaced with the ones on screen.", yes: "Yes, use them for all", onYes: () => { q.altTerms = Object.fromEntries(TIERS.filter((t) => t != (q.tier || "High")).map((t) => [t, q.terms])); commit(); toast("Same terms on every option"); } })}>Use these terms for every option</button></p>}</>}
    </details>
    <Actions />
    {share}
    {docs}
    <p className="delrow">{inv
      ? <DeleteButton onClick={() => cancelInvoice(i, () => go(home), n0)}>Cancel this invoice</DeleteButton>
      : <DeleteButton onClick={() => dropQuote(i, x, () => go(home))}>Delete this quotation</DeleteButton>}</p>
  </>;
}
