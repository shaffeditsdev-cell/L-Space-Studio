// Projects: the list, one page per project (Designs, Schedule, Billing, Scan bills, Money), its edit page and its bill scanner.
import { useEffect, useState } from "react";
import { useParams, useSearchParams, Navigate } from "react-router-dom";
import { db, ui, useStore, commit } from "../store/db.js";
import { saveNow } from "../store/sync.js";
import { request } from "../lib/auth.js";
import { go } from "../lib/nav.js";
import { toast, party } from "../lib/fx.js";
import { H2, Ico, Ring, In, DateFld } from "../components/ui.jsx";
import { K, rs, r2, dmy, short, totals, paid, live, todo, pct, dueIn, today, info, sum, calc, okDoc, titleOf, creditOf, payments, invTag, TIERS, tierWork, hasWork, tierDoc, tierNo, quotesOf, quoteGroups, quoteTag, inInvoice, invoiceOf, invViews, isProject, freeze, tierName } from "../lib/core.js";
import { key, clientOf, clientName } from "../lib/clients.js";
import { dropBill, newTask, openSch, deleteJob, newProject, newDeck, costForm, newRefund, openI, openQuote, addQuote, renameQuote, dropQuote, invoiceQuote, changeOk, changeQuote, cancelInvoice, stageBack } from "../store/actions.jsx";
import { COSTS, profit, count, handover, longDay, neg, yv, billDay, whyOut, countedBills, expText, nextPay, overPaid, log, newId } from "../lib/biz.js";
import { ask, openSheet, closeSheet, DeleteButton } from "../components/Sheet.jsx";
import { Breakup, openList } from "../components/kit.jsx";
import { ClientCard, useCopies, reload } from "../components/Share.jsx";
import { useLogins } from "../lib/logins.js";
import { newClient } from "./Logins.jsx";
import { openSharing, CATS } from "./Sharing.jsx";
import { newPayment, pickInvoice, PayLines, statementPdf } from "./Payments.jsx";
import { Docs } from "../components/Docs.jsx";
import { logoData } from "./Clients.jsx";
import { showTier, SplitOut } from "./Billing.jsx";
import { previewDeck } from "./Designs.jsx";
import { ItemPicker } from "./ItemLibrary.jsx";
import Minutes, { useWaiting } from "./Minutes.jsx";
import { ScanView } from "./Money.jsx";
import { allFiles, imgSrc, loadImgs } from "../lib/images.js";
import { buildDeck } from "../lib/pdfDeck.js";

const PHASES = ["Design", "Construction", "Finishes", "Handover"];
/** Where the project is: chosen by the owner, else worked out from its stage. */
const phaseOf = (j) => (j.phase != null ? j.phase : Math.max(0, Math.min(3, j.stage - 4)));
const day = (d) => { if (!d) return "Date not set"; const [y, m, n] = d.split("-"); return new Date(y, m - 1, n).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }); };
const typeOf = (j) => j.type || info(j).type;
const same = (a, b) => key(a) == key(b);
const logoOf = (j) => j.logo || clientOf(j)?.logo || "";

/** The square logo. With onPick it is a button that opens the picture chooser. */
function Logo({ src, onPick }) {
  const inner = src ? <img src={src} alt="" /> : onPick ? "Add logo" : "No logo";
  if (!onPick) return <span className={"pj-logo" + (src ? "" : " none")}>{inner}</span>;
  const pick = async (e) => { const f = e.target.files?.[0]; e.target.value = ""; if (!f) return; try { onPick(await logoData(f)); } catch { toast("Use a PNG or JPG picture"); } };
  return <label className={"pj-logo" + (src ? "" : " none")}>{inner}<input type="file" accept="image/png,image/jpeg,image/webp" aria-label={src ? "Change logo" : "Add logo"} onChange={pick} /></label>;
}
const Bar = ({ j }) => <span className="pj-bar" aria-hidden="true">{PHASES.map((n, k) => <i key={n} className={k <= phaseOf(j) ? "on" : ""} />)}</span>;

/** One vendor bill row, used in Scan bills and Business > To pay. */
export function BillRow({ b }) {
  const { jobs } = db;
  return <div className="line">
    <span>{short(b.name || b.what || b.v || "Bill")}<small style={{ display: "block" }}>{b.v && (b.name || b.what) ? short(b.v) + " · " : ""}{short(jobs[b.job]?.name || "Office")}{b.due ? " · due " + dmy(b.due) : ""}{whyOut(b) ? " · " + whyOut(b) + ", not counted again" : ""}</small></span>
    <span style={{ textAlign: "right" }}><strong>{rs(b.a)}</strong><br />
      {b.paid ? <button onClick={() => { b.paid = false; commit(); }}>Paid ✓</button> : <button className="p" onClick={() => { b.paid = true; toast("Marked paid"); commit(); }}>Mark paid</button>}
      <br /><DeleteButton small onClick={() => dropBill(b)}>Delete</DeleteButton>
    </span>
  </div>;
}

export function ProjectCard({ j, i }) {
  return <button className="pj-card" onClick={() => go("/projects/" + i)}>
    <span className="pj-top"><Logo src={logoOf(j)} /><span><b>{titleOf(j)}</b><small>{clientName(j)}</small><small>{[typeOf(j), j.place].filter(Boolean).join(", ")}</small></span></span>
    <Bar j={j} />
    <span className="pj-ends"><span>{j.closed ? "Closed" : j.stage < 4 ? "Not approved yet" : PHASES[phaseOf(j)]}</span><span>{j.closed ? day(j.closed) : "Handover: " + day(handover(j))}</span></span>
  </button>;
}

/** The lists over every project. Not in the menu, but some records (lost leads, deleted projects, cancelled invoices) are only here. */
const EVERY = [["Designs", "/designs"], ["Schedules", "/schedule"], ["Quotations", "/quotations"], ["Invoices", "/invoices"], ["Payments", "/payments"]];
export function ProjectList() {
  const { jobs } = useStore();
  const all = jobs.map((j, i) => ({ j, i })).filter((x) => isProject(x.j)), open = all.filter((x) => !x.j.closed), closed = all.filter((x) => x.j.closed);
  return <>
    <div className="row pj-flat"><h2 className="pj-h pj-all">Projects</h2><button className="p" onClick={() => newProject()}>Add project</button></div>
    <p className="m">{count(all.length, "project")}</p>
    <div className="pj-list">{open.map((x) => <ProjectCard key={x.j.id || x.i} {...x} />)}</div>
    {!all.length && <div className="card"><p className="m">No projects yet. Quotations, schedules, bills and money all live inside a project.</p><button className="p" onClick={() => newProject()}>Add project</button></div>}
    {closed.length > 0 && <details className="k-more"><summary>Closed projects ({closed.length})</summary><div className="pj-list">{closed.map((x) => <ProjectCard key={x.j.id || x.i} {...x} />)}</div></details>}
    <section className="pj-every" aria-label="Across all projects"><h3>Across all projects</h3><div>{EVERY.map(([t, p]) => <button key={p} onClick={() => go(p)}>{t}</button>)}</div></section>
  </>;
}

/* ---------- Add project and Edit project ---------- */
export function ProjectForm() {
  const { jobs } = useStore(), { id } = useParams(), [sp] = useSearchParams(), i = id == null ? -1 : +id, j = jobs[i];
  const names = [...new Map([...jobs.map(clientName), ...db.clients.map((c) => c.name)].filter(Boolean).map((n) => [short(n).trim().toLowerCase(), n])).values()].sort((a, b) => short(a).localeCompare(short(b)));
  const first = j ? names.find((n) => same(n, clientName(j))) : names.find((n) => same(n, sp.get("client") || "")) || (names.length ? names[0] : "+");
  const [who, setWho] = useState(first), [logo, setLogo] = useState(j?.logo || ""), [err, setErr] = useState("");
  if (id != null && (!j || !isProject(j))) return <Navigate to="/projects" replace />;
  const back = () => go(j ? "/projects/" + i : "/projects"), agreed = j ? totals(j).t : 0, fromQuote = j?.q ? calc(okDoc(j.q)).t : 0, plain = j ? totals({ ...j, setValue: 0 }).t : 0;
  const save = (e) => {
    e.preventDefault();
    const d = Object.fromEntries([...new FormData(e.target)].map(([k, v]) => [k, String(v).trim()])), name = who == "+" ? d.cname : who;
    if (!name) return setErr("Enter the client's name.");
    if (!d.title) return setErr("Enter a project name.");
    if (d.start && d.hand && d.hand < d.start) return setErr("The handover date is before the start date.");
    const was0 = j ? clientName(j) : "";
    const p = j || { id: newId("j"), phone: "", stage: 4, got: 0, lines: [], disc: 0, task: [], todo: [], lead: { type: "Residential", space: d.place, source: "Other", budget: "", next: "", need: "" } };
    if (!j || !same(clientName(j), name)) { p.name = name; p.clientId = db.clients.find((c) => same(c.name, name))?.id; if (!p.clientId) delete p.clientId; p.phone = d.cphone || jobs.find((x) => same(x.name, name) && x.phone)?.phone || db.clients.find((c) => same(c.name, name))?.phone || ""; }
    Object.assign(p, { title: d.title, place: d.place, type: d.type, phase: +d.phase, logo, start: d.start });
    if (d.hand != handover(p)) p.hand = d.hand;
    if ("agreed" in d) { const v = r2(Math.max(0, +d.agreed || 0)), base = totals({ ...p, setValue: 0 }).t, was = agreed; 
      // An empty box takes the value off the project (noValue). Money to collect still follows the quotation, so payments keep adding up.
      if (!v) { if (!p.noValue) { freeze(i); delete p.setValue; p.noValue = true; log("Removed", "project value", { p: titleOf(p), x: "It was " + rs(was) }); } }
      else if (v != was || p.noValue) { freeze(i); const gone = p.noValue; delete p.noValue; if (v == base) delete p.setValue; else p.setValue = v; log("Changed", "project value to " + rs(totals(p).t), { p: titleOf(p), x: gone ? "It had been removed" : "It was " + rs(was) }); } }
    if ("phone1" in d && same(clientName(p), was0)) p.phone = d.phone1;
    if ("value" in d) p.value = Math.max(0, +d.value || 0);
    if (j) { commit(); toast("Project saved"); back(); } else { const at = jobs.push(p) - 1; commit(); toast("Project added"); go("/projects/" + at); }
  };
  const close = () => ask({ title: `Close ${titleOf(j)}?`, text: ["It moves to Closed projects and stops showing as late. You can open it again any time.", ...(dueIn(j) ? [`${rs(dueIn(j))} is still to collect. It stays in To collect.`] : [])], yes: "Close project", onYes: () => { j.closed = today(); log("Closed", "project " + titleOf(j)); commit(); back(); toast("Project closed"); } });
  const drop = () => {
    const has = [["an invoice", j.inv || j.voids?.length], ["payments", payments(j).some((p) => +p.amount)], ["bills", db.bills.some((b) => b.job == i)], ["costs", (j.costs || []).length]].filter((x) => x[1]).map((x) => x[0]);
    if (has.length) return toast(`This project has ${has.join(", ")}, so it can't be deleted. Close it instead.`);
    deleteJob(i, "project", () => go("/projects"));
  };
  return <>
    <button className="pj-back" onClick={back}><Ico n="back" />Back</button>
    <h2 className="pj-h">{j ? "Edit project" : "Add project"}</h2>
    <form className="pj-form" onSubmit={save} noValidate>
      <div className="pj-top"><Logo src={logo} onPick={setLogo} /><span className="m">{logo ? "Tap the logo to change it." : "Tap to add the project logo."}{logo && <button type="button" className="k-link" onClick={() => setLogo("")}>Remove logo</button>}</span></div>
      <label>Client<select value={who} onChange={(e) => setWho(e.target.value)}>{names.map((n) => <option key={n} value={n}>{short(n)}</option>)}<option value="+">+ New client</option></select></label>
      {who == "+" && <><label>Client name<input name="cname" autoComplete="off" /></label><label>Client phone<input name="cphone" type="tel" autoComplete="off" /></label></>}
      {j && !(who != "+" && same(who, clientName(j))) && <p className="warn">The present client's login can still open this project. Change that in Team, Sharing.</p>}
      {j && who != "+" && same(who, clientName(j)) && <label>Client phone<input name="phone1" type="tel" autoComplete="off" defaultValue={j.phone || ""} /></label>}
      <label>Project name<input name="title" autoComplete="off" defaultValue={j ? titleOf(j) : ""} /></label>
      <label>Type of work<input name="type" autoComplete="off" placeholder="Home interior" defaultValue={j ? typeOf(j) : ""} /></label>
      <label>Site location<input name="place" autoComplete="off" defaultValue={j?.place || ""} /></label>
      {agreed > 0 && j.inv ? <><label>Project value (₹)<input value={rs(agreed - creditOf(j))} disabled readOnly /><small>{j.invs?.length ? `The ${j.invs.length + 1} invoices added together.` : "Taken from the invoice, so both always match."}</small></label><p><button type="button" onClick={() => (j.invs?.length ? go(`/projects/${i}?tab=Billing`) : openI(i, true))}>{j.invs?.length ? "Edit an invoice to change it" : "Edit the invoice to change it"}</button></p></> : agreed > 0 ? <label>Project value (₹)<input name="agreed" type="number" min="0" step="any" inputMode="decimal" defaultValue={j.noValue ? "" : agreed} /><small>{j.noValue ? `Removed from the project page. Money to collect still follows the ${fromQuote > 0 ? "quotation" : "work schedule"}, ${rs(plain)}.` : fromQuote > 0 ? (j.setValue ? `You typed this value. The quotation says ${rs(fromQuote)}.` : `Taken from the ${j.stage >= 4 ? "approved " : ""}quotation. You can type another value, or clear the box to remove it.`) : "Taken from the work schedule. You can type another value, or clear the box to remove it."} When you make the invoice, its total is used.</small></label> : <label>Project value (₹)<input name="value" type="number" min="0" step="any" inputMode="decimal" defaultValue={j?.value || ""} /></label>}
      {agreed > 0 && !j.inv && (j.noValue || j.setValue) && <p><button type="button" onClick={(e) => { e.currentTarget.form.elements.agreed.value = plain; }}>Use {rs(plain)} from the {fromQuote > 0 ? "quotation" : "work schedule"}</button></p>}
      <DateFld label="Start date" name="start" value={j?.start || j?.sch?.start || ""} />
      <DateFld label="Handover date" name="hand" value={j ? handover(j) : ""} />
      <label>Current stage<select name="phase" defaultValue={j ? phaseOf(j) : 0}>{PHASES.map((n, k) => <option key={n} value={k}>{n}</option>)}</select></label>
      {err && <p className="warn" role="alert">{err}</p>}
      <div className="pj-two"><button type="button" onClick={back}>Cancel</button><button className="p">Save project</button></div>
    </form>
    {j && <div className="pj-fx">{!j.closed && <button onClick={close}>Close project</button>}<button onClick={drop}>Delete project</button></div>}
  </>;
}

/* ---------- Designs ---------- */
const PICS = {
  living: <><path fill="#ee3482" d="M0 0h76v56H0z" /><path fill="#1e2424" d="M0 44h76v12H0z" /><path fill="#fff" d="M16 22h44v14H16zM10 30h10v16H10zM56 30h10v16H56zM18 36h40v8H18z" /><path fill="#000" d="M30 7h16v10H30z" /></>,
  kitchen: <><path fill="#fff" d="M0 0h76v56H0z" /><path fill="#1e2424" d="M6 6h28v14H6zM42 6h28v14H42zM0 32h76v24H0z" /><path fill="#ee3482" d="M0 29h76v5H0z" /><path fill="#fff" d="M24 38h1.500v14H24zM50 38h1.500v14H50z" /><path fill="#000" d="M30 24h16v5H30z" /></>,
  bedroom: <><path fill="#1e2424" d="M0 0h76v56H0z" /><path fill="#ee3482" d="M14 14h48v18H14z" /><path fill="#fff" d="M18 24h18v10H18zM40 24h18v10H40zM12 32h52v14H12z" /><path fill="#000" d="M12 40h52v8H12z" /></>,
};
const picOf = (n) => PICS[/kitchen|dining|pantry/i.test(n) ? "kitchen" : /bed|kid/i.test(n) ? "bedroom" : "living"];
const ROOM_ST = ["In progress", "Waiting for client", "Approved"];
function Designs({ j, i }) {
  const c = useCopies(j.id), [busy, setBusy] = useState(""), [, redraw] = useState(0), decks = db.decks.map((d, k) => ({ d, k })).filter((x) => x.d.job == i);
  useEffect(() => { Promise.all(decks.map((x) => loadImgs(x.d))).then((l) => l.some(Boolean) && redraw((n) => n + 1), () => {}); }, [j.id]);
  const isOn = (r) => r.share && (c?.files || []).some((f) => f.id == r.share);
  const share = async (d, r, key) => {
    const one = { ...d, title: r.name, rooms: [r], floor: [], price: false };
    if (!allFiles(one).length) { toast("Add a 3D view or drawing to this room first"); return; }
    setBusy(key);
    try {
      await saveNow();
      const bytes = await (await buildDeck(one)).save();
      const x = await request("POST", `/api/admin/shares?job=${encodeURIComponent(j.id)}&title=${encodeURIComponent(r.name)}`, undefined, { raw: new Blob([bytes], { type: "application/pdf" }) });
      r.share = x.share.id; if ((r.st || ROOM_ST[0]) == ROOM_ST[0]) r.st = ROOM_ST[1];
      commit(); toast(x.clients?.length ? "Shared. The client sees this design now" : "Ready, but this project has no client login yet");
    } catch (e) { toast(e.message || "Could not share. Try again."); }
    setBusy(""); reload();
  };
  const stop = async (r) => { try { await request("DELETE", "/api/admin/shares/" + encodeURIComponent(r.share)); delete r.share; commit(); toast("The client can no longer see this"); } catch (e) { toast(e.message); } reload(); };
  return <>
    {decks.map(({ d, k }) => <div key={d.id || k}>
      {(decks.length > 1 || !d.rooms.length) && <button className="pj-deck" onClick={() => go("/designs/" + k)}><b>{d.title}</b><span>{d.rooms.length ? "Open →" : "Add rooms →"}</span></button>}
      {d.rooms.map((r, n) => { const f = [...r.views, ...r.plans].find((x) => imgSrc(x)), st = r.st || ROOM_ST[0], key = k + "-" + n; return <div key={n} className="pj-room">
        <button className="pj-open" onClick={() => (f ? previewDeck({ ...d, title: r.name, rooms: [r], floor: [], price: false }) : go("/designs/" + k))} aria-label={(f ? "Preview " : "Open ") + r.name}>{f ? <img className="pj-pic" src={imgSrc(f)} alt="" /> : <svg className="pj-pic" viewBox="0 0 76 56" preserveAspectRatio="xMidYMid slice" aria-hidden="true">{picOf(r.name)}</svg>}</button>
        <div><b>{r.name}</b><label className={"pj-st" + (st == ROOM_ST[2] ? " ok" : st == ROOM_ST[1] ? " now" : "")}><select aria-label={"Status of " + r.name} value={st} onChange={(e) => { r.st = e.target.value; commit(); }}>{ROOM_ST.map((s) => <option key={s}>{s}</option>)}</select></label></div>
        {isOn(r) ? <button onClick={() => stop(r)}>Stop sharing</button> : <button className="p" disabled={!!busy} onClick={() => share(d, r, key)}>{busy == key ? "Sharing…" : "Share"}</button>}
      </div>; })}
    </div>)}
    {!decks.length && <p className="m">No designs added yet.</p>}
    {decks.some((x) => allFiles(x.d).length) && <p className="row k-btns">{decks.filter((x) => allFiles(x.d).length).map(({ d, k }) => <button key={k} onClick={() => previewDeck(d)}>Preview {decks.length > 1 ? d.title : "the presentation"}</button>)}</p>}
    <p><button onClick={() => (decks.length ? go("/designs/" + decks[0].k) : newDeck(i))}>{decks.length ? "+ Add or edit designs" : "+ New design presentation"}</button></p>
  </>;
}

/* ---------- Schedule: opens at once when there is one ---------- */
const Sched = ({ i }) => <><p className="m">No schedule yet.</p><button className="p" onClick={() => openSch(i)}>+ New schedule</button></>;

/* ---------- Billing ---------- */
const pill = (t) => <span className={"tag " + (t == "Approved" || t == "Paid" ? "Approved" : t == "Sent" || t == "Part paid" ? "Sent" : "")}>{t}</span>;
/** One quotation with its High, Mid and Low, also when the three are saved as separate quotations. Every button is about the option on show. */
function QuoteCard({ j, i, g, first, look }) {
  const [sel, setSel] = useState(null);
  useEffect(() => setSel(null), [look]);
  const won = g.l.find((r) => r.st == "Approved"), okT = won ? okDoc(won.q).tier || "High" : "", lead = first || won || g.l[0];
  const start = lead == won ? okT : g.slots[lead.q.tier || "High"] == lead ? lead.q.tier || "High" : okDoc(lead.q).tier || "High";
  const cur = sel && (g.slots[sel.k] || !sel.had) ? sel.k : start, r = g.slots[cur], own = r || lead, d = tierDoc(own.q, cur);
  const show = (k) => { const o = g.slots[k]; setSel({ k, had: !!o }); if (o && (o.q.tier || "High") != k) { showTier(j, o.q, o.x, k); commit(); } };
  const open = () => { if ((own.q.tier || "High") != cur) showTier(j, own.q, own.x, cur); openQuote(i, own.x); };
  const many = g.l.length > 1, billed = g.l.some((o) => inInvoice(j, o.x)), swap = won && r && cur != okT && !j.inv && (r == won || !won.x);
  const tag = won && cur != okT && r == won ? "Not chosen" : own.st;
  return <div className="pj-bill">
    <div className="pj-ends"><button className="pj-name" aria-label={"Rename " + (own.q.title || titleOf(j))} onClick={() => renameQuote(i, g.l.map((o) => o.x))}><b>{own.q.title || titleOf(j)}</b><svg className="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20l1-5L16 4l4 4L9 19zM13.500 6.500l4 4" /></svg></button>{pill(tag)}</div>
    <div className="pj-seg in" role="group" aria-label="Price options">{TIERS.map((k) => <button key={k} aria-pressed={k == cur} onClick={() => show(k)}>{tierName(k)}{okT == k ? " ✓" : ""}</button>)}</div>
    <button className="pj-opn" onClick={open}>{r ? <span><b>{rs(calc(d).t)}</b><small>{d.no}{r.q.rev ? " R" + r.q.rev : ""} · {tierName(cur)} · {dmy(r.q.date)}</small></span> : <span><b>{tierName(cur)} is empty</b><small>Open it to add work and prices</small></span>}<span>Open →</span></button>
    {r && <div className="pj-do">{swap ? <button onClick={() => (r == won ? changeOk(i, r.x, cur) : changeQuote(i, r.x))}>✓ Make {tierName(cur)} the approved option</button> : <button onClick={() => (billed ? openI(i, true, invoiceOf(j, (inInvoice(j, r.x) ? r : g.l.find((o) => inInvoice(j, o.x))).x)) : invoiceQuote(i, r.x))}>{billed ? "View invoice" : "Convert to invoice"}</button>}<button onClick={() => addQuote(i, r.x)}>Create a duplicate</button><DeleteButton small onClick={() => dropQuote(i, r.x)}>{many ? "Delete " + TIERS.filter((k) => g.slots[k] == r).map(tierName).join(", ") : "Delete"}</DeleteButton></div>}
    {!r && !Object.keys(g.slots).length && <div className="pj-do"><DeleteButton small onClick={() => dropQuote(i, own.x)}>Delete</DeleteButton></div>}
  </div>;
}
function Billing({ j, i }) {
  const [t, setT] = useState("Quotations"), [f, setF] = useState("All"), [s, setS] = useState("");
  const hit = (...a) => a.join(" ").toLowerCase().includes(s.trim().toLowerCase()), titles = (q) => TIERS.flatMap((k) => tierWork(q, k)).flatMap((x) => x.items || []).map((x) => x.title);
  const quotes = quoteGroups(j).map((g) => ({ ...g, key: g.l[0].x || "main" }));
  const invs = [...(j.inv ? invViews(j).map((v, k) => ({ q: v.inv, st: invTag(v), key: "inv" + k, live: v, n: k ? v.inv.id : "" })) : []), ...(j.voids || []).map((v, k) => ({ q: v, st: "Cancelled", key: "v" + k }))];
  const all = t == "Quotations" ? quotes : invs, chips = ["All", ...(t == "Quotations" ? ["Draft", "Sent", "Approved"] : ["Unpaid", "Part paid", "Paid", ...(j.voids?.length ? ["Cancelled"] : [])])];
  const match = (x) => (f == "All" || x.st == f) && hit(x.q.no, x.q.title, ...TIERS.map((k) => tierNo(x.q, k)), ...titles(x.q)), shown = all.filter((x) => (x.l || [x]).some(match)), extra = overPaid(j), pays = payments(j);
  const tab = (n) => { setT(n); setF("All"); setS(""); };
  return <>
    <div className="pj-seg" role="group" aria-label="Billing">{["Quotations", "Invoices", "Payments"].map((n) => <button key={n} aria-pressed={n == t} onClick={() => tab(n)}>{n}</button>)}</div>
    <div className="row pj-bhead"><h2>{t}</h2>{t == "Quotations" ? <button className="p" onClick={() => addQuote(i)}>+ New quotation</button> : t == "Payments" && <button className="p" onClick={() => newPayment(i)}>+ Record payment</button>}</div>
    {t == "Quotations" && <p><button onClick={() => openSheet(() => <ItemPicker a={null} />, "Item library")}><Ico n="books" /> Item library and import</button></p>}
    {t != "Payments" && <><input type="search" autoComplete="off" aria-label={"Search " + t.toLowerCase()} placeholder={t == "Quotations" ? "Search quote number or item" : "Search invoice number or item"} value={s} onChange={(e) => setS(e.target.value)} style={{ width: "100%" }} />
      <div className="chips">{chips.map((n) => <button key={n} className={f == n ? "on" : ""} aria-pressed={f == n} onClick={() => setF(n)}>{n} {n == "All" ? all.length : all.filter((x) => (x.l || [x]).some((y) => y.st == n)).length}</button>)}</div>
      <div className="pj-who"><i aria-hidden="true">{(short(j.name)[0] || "?").toUpperCase()}</i><b>{short(j.name)}</b><span>{count(all.length, t == "Quotations" ? "quotation" : "invoice")}</span></div></>}
    {t == "Quotations" && shown.map((g) => <QuoteCard key={g.key} j={j} i={i} g={g} first={(f != "All" || s.trim()) && g.l.find(match)} look={f + s} />)}
    {t == "Invoices" && shown.map(({ q, st, key, live: on, n }) => { const T = calc(q).t; return <div key={key} className="pj-bill">
      <div className="pj-ends"><b>{q.title || titleOf(j)}</b>{pill(st)}</div>
      {on ? <button className="pj-opn" onClick={() => openI(i, true, n)}><span><b>{rs(T)}</b><small>{q.no} · {dmy(q.date)}</small>{creditOf(on) > 0 && <small>{rs(creditOf(on))} taken off by credit notes and write-offs</small>}{paid(on) > 0 && dueIn(on) > 0 && <small>{rs(paid(on))} received, {rs(dueIn(on))} left</small>}{dueIn(on) > 0 && <small className={nextPay(on) && nextPay(on) < today() ? "bad" : ""}>{expText(nextPay(on))}</small>}</span><span>Open →</span></button>
        : <div className="pj-opn"><span><b>{rs(T)}</b><small>{q.no} · cancelled {dmy(q.void)}</small></span></div>}
      {on && <SplitOut j={on} i={i} n={n} />}
      {on && <div className="pj-do">{dueIn(on) > 0 && <button className="p" onClick={() => newPayment(i, n)}>Mark as paid</button>}<DeleteButton small onClick={() => cancelInvoice(i, undefined, n)}>Cancel invoice</DeleteButton></div>}
    </div>; })}
    {t != "Payments" && !shown.length && <p className="m">{s || f != "All" ? "Nothing matches." : t == "Quotations" ? "No quotations yet." : "No invoices yet. Open a quotation and convert it."}</p>}
    {t == "Payments" && <>{extra > 0.5 && <p className="warn">The client has paid {rs(extra)} extra. Record a refund, or add the extra work to an invoice.</p>}
      <div className="pj-bill"><PayLines j={j} i={i} /></div>
      {pays.length > 0 && <p className="row k-btns"><button onClick={() => statementPdf(j)}>Statement</button><button onClick={() => pickInvoice(i, "Refund on which invoice?", (v) => paid(v) > 0, (n) => newRefund(i, n))}>Refund</button></p>}</>}
  </>;
}

/* ---------- Money ---------- */
/** Every cost of one kind, each opening for a change. */
const openCosts = (i, n) => openList(n, () => (db.jobs[i].costs || []).filter((c) => c.n == n).map((c) => ({ t: rs(c.amt), s: [longDay(c.d), short(c.who || ""), c.note].filter(Boolean).join(" · "), v: "Edit", onClick: () => costForm(i, c) })));
/** The full working behind a profit figure. For the expected profit, the costs still to come can be filled in. */
const openProfit = (i, mode) => openSheet(function ProfitSheet() {
  const { jobs } = useStore(), j = jobs[i], now = mode == "now", name = now ? "Profit so far" : "Expected profit";
  return <><div className="row" style={{ flexWrap: "nowrap" }}><h2 style={{ margin: 0 }}>{name}</h2><button onClick={closeSheet}>Close</button></div><p className="m">{titleOf(j)}</p>
    <Breakup x={profit(i, mode)} label={name} />
    {!now && !j.closed && <label>Costs still to come, before GST (₹)<In type="number" min="0" step="any" value={j.left ?? ""} placeholder="Not filled in, so profit looks higher" onCommit={(v) => { if (v === "") delete j.left; else j.left = Math.max(0, +v || 0); commit(); }} /></label>}
    <p className="m">All before GST, counting only the costs and bills entered here.</p></>;
}, "Profit");
function MoneyTab({ j, i }) {
  const [t, setT] = useState("Sum");
  const got = j.stage >= 4 ? paid(j) : 0, tds = sum(payments(j), (p) => +p.tds || 0), bills = countedBills((b) => b.job == i), unpaid = bills.filter((b) => !b.paid), toPay = sum(unpaid, (b) => b.a), paidB = sum(bills.filter((b) => b.paid), (b) => b.a);
  const costs = COSTS.map((n) => [n, sum((j.costs || []).filter((c) => c.n == n), (c) => +c.amt || 0), () => openCosts(i, n)]), out = sum(costs, (c) => c[1]) + paidB, hand = r2(got - tds - out), now = profit(i), full = profit(i, "full"), gst = now.gross - now.net;
  const spend = [...costs, ...(paidB ? [["Paid bills", paidB, () => openList("Paid bills", () => bills.filter((b) => b.paid).map((b) => ({ t: short(b.name || b.v), s: longDay(billDay(b)), v: rs(b.a) })))]] : [])];
  const addCost = <button className="p pj-wide" onClick={() => costForm(i)}>Add cost</button>, Hero = ({ v, l }) => <div className="pj-hero"><b>{v}</b><span>{l}</span></div>, toScan = () => go(`/projects/${i}/scan`);
  return <>
    <div className="k-mny" role="group" aria-label="Money">{[["Sum", "Summary", K(hand)], ["Collect", "To collect", K(dueIn(j))], ["Pay", "To pay", K(toPay)], ["Profit", "Profit", now.m == null ? "–" : now.m + "%"]].map(([k, n, v]) => <button key={k} aria-pressed={t == k} onClick={() => setT(k)}>{n}<small>{v}</small></button>)}</div>
    {t == "Sum" && <>
      <div className="pj-big">{[["Received", r2(got - tds)], ["Spent", out], ["In hand", hand], ["To collect", dueIn(j)]].map(([n, v]) => <div key={n}><span>{n}</span><b className={v < 0 ? "bad" : ""}>{v < 0 ? neg(v) : rs(v)}</b></div>)}</div>
      {gst > 0.5 && <button className="pj-note" onClick={() => openProfit(i, "now")}><span>{rs(r2(gst))} of the money received is GST, to be paid to the government</span><span>›</span></button>}
      {tds > 0 && <p className="m">The client deducted {rs(tds)} as TDS. It is not in hand. Claim it in your tax return.</p>}
      {spend.map(([n, v, f]) => <button key={n} className="pj-cost" onClick={f}><span className="pj-ends"><b>{n}</b><span>{rs(v)} ›</span></span><span className="k-track"><i style={{ width: (out ? (v / out) * 100 : 0) + "%" }} /></span></button>)}
      {addCost}</>}
    {t == "Collect" && <><Hero v={rs(dueIn(j))} l="still to collect" />
      {j.inv && dueIn(j) > 0 ? invViews(j).map((v, k) => dueIn(v) > 0 && <button key={k} className="pj-row" onClick={() => openI(i, true, k ? v.inv.id : "")}><span><b>{v.inv.title || titleOf(j)}</b><small>{v.inv.no}</small><small>{rs(paid(v))} received of {rs(r2(totals(v).t - creditOf(v)))}</small><small className={nextPay(v) && nextPay(v) < today() ? "bad" : ""}>{expText(nextPay(v))}</small></span><span>{rs(dueIn(v))}</span></button>) : <p className="m">{j.inv ? "Every invoice is paid." : "No invoices yet."}</p>}
      <button className="pj-more" onClick={() => newPayment(i)}>Record payment</button></>}
    {t == "Pay" && <><Hero v={rs(toPay)} l="to pay" />
      {unpaid.length ? unpaid.map((b, k) => <button key={k} className="pj-row" onClick={() => go("/money?tab=pay")}><span><b>{short(b.name || b.what || b.v || "Bill")}</b><small>{[short(b.v || ""), b.billNo, dmy(billDay(b))].filter(Boolean).join(" · ")}</small></span><span>{rs(b.a)}</span></button>) : <p className="m">No bills to pay.</p>}
      <button className="pj-more" onClick={toScan}>Open Scan bills</button></>}
    {t == "Profit" && <><div className="pj-p2">{[["now", "Profit so far", now], ["full", "Expected profit", full]].map(([k, n, x]) => <button key={k} onClick={() => openProfit(i, k)}><span>{n}</span><b>{x.v < 0 ? neg(x.v) : K(x.v)}</b><small>{x.m == null ? "" : x.m + "% · "}See breakup ›</small></button>)}</div>{addCost}</>}
  </>;
}

/* ---------- Scan bills for one project ---------- */
export function ProjectScan() {
  const { jobs } = useStore(), i = +useParams().id, j = jobs[i];
  if (!j) return <Navigate to="/projects" replace />;
  return <>
    <button onClick={() => go("/projects/" + i)}>← {titleOf(j)}</button>
    <ScanView job={i} note={`New bills are filed under ${titleOf(j)}.`} />
    {j.id && <Docs section="money" jobId={j.id} title="Financial documents" cats={["Bank statement", "Payment proof", "Financial statement", "Tax or GST", "Other"]} hint="Statements and payment documents. They stay with this project." />}
  </>;
}

/* ---------- one project ---------- */
const TABS = [
  ["Designs", "Designs", "M4 20l1-5L15.5 3.5l5 4L10 19zM13 6.5l5 4M5 15l5 4"], ["Schedule", "Schedule", "M5.5 5h13A1.5 1.5 0 0 1 20 6.500v13a1.500 1.500 0 0 1-1.500 1.500h-13A1.500 1.500 0 0 1 4 19.500v-13A1.500 1.500 0 0 1 5.500 5zM4 10h16M8.5 3v4M15.5 3v4M8 14h4M12 17.5h4"],
  ["Billing", "Billing", "M5 3.5h14v17l-2.3-2-2.4 2-2.3-2-2.3 2-2.4-2-2.3 2zM9 8.5h6M9 12.5h6"], ["Scan", "Scan bills", "M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4M8 8.5h8M8 12h8M8 15.5h5"], ["Money", "Money", "M4 8h15v12H4zM4 8l12-4v4M15.5 12H21v4h-5.500z"],
  ["Minutes", "Minutes", "M4 5h16v11H10l-4 4v-4H4zM8 9h8M8 12h5"],
];
const PANEL = { Designs, Schedule: Sched, Billing, Money: MoneyTab, Minutes };
export function ProjectDetail() {
  const { jobs } = useStore(), [p, setP] = useSearchParams();
  const i = +useParams().id, j = jobs[i], waiting = useWaiting(j?.id);
  if (!j) return <Navigate to="/projects" replace />;
  if (!isProject(j)) return <Navigate to={"/leads/" + i} replace />;
  const want = p.get("tab");
  if (want == "Bills" || want == "Scan") return <Navigate to={`/projects/${i}/scan`} replace />; // older links
  const tab = PANEL[want] ? want : "Designs", Tab = PANEL[tab], c = clientOf(j), value = j.noValue && !j.inv ? "" : totals(j).t ? rs(r2(totals(j).t - creditOf(j))) + " agreed" : j.value ? rs(j.value) : "";
  const pick = (k) => { if (k == "Scan") go(`/projects/${i}/scan`); else if (k == "Schedule" && j.sch) { ui.sday = ui.schOpt = null; go(`/schedule/${i}?p=1`); } else setP(k == "Designs" ? {} : { tab: k }, { replace: true }); };
  const facts = [["Client phone", j.phone || c?.phone], ["Client email", c?.email], ["Type", typeOf(j)], ["Location", j.place], ["Project value", value], ["Handover", day(handover(j))]];
  return <>
    <button className="pj-back" onClick={() => go("/projects")}><Ico n="back" />All projects</button>
    <div className="pj-top"><Logo src={logoOf(j)} onPick={(v) => { j.logo = v; commit(); toast("Logo saved"); }} /><div><h2 className="pj-h">{titleOf(j)}</h2><button className="k-link" onClick={() => go("/clients/" + encodeURIComponent(c?.id || j.name))}>{clientName(j)}</button></div></div>
    <dl className="pj-facts">{facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v || "Not set"}</dd></div>)}</dl>
    {j.closed ? <><p className="m">Closed on {longDay(j.closed)}.</p><button className="pj-line" onClick={() => { delete j.closed; commit(); toast("Project opened again"); }}>Open project again</button></> : <button className="pj-line" onClick={() => go(`/projects/${i}/edit`)}>Edit project</button>}
    {j.id && <ClientCard j={j} />}
    <div className="pj-tabs" role="group" aria-label="Project sections">{TABS.map(([k, n, d]) => <button key={k} aria-pressed={k == tab} onClick={() => pick(k)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d={d} /></svg>{n}{k == "Minutes" && waiting > 0 && <span className="pj-dot" aria-label={waiting + " new comments"}>{waiting}</span>}</button>)}</div>
    <Tab key={tab} j={j} i={i} />
    <More j={j} i={i} open={p.has("more")} />
  </>;
}

/** What the app kept before: tasks, site diary, documents and who can open the project. */
function More({ j, i, open }) {
  const back = stageBack(i);
  return <details className="pj-extra" open={open}><summary>Tasks, site diary, documents and access</summary>
    <H2 text={`Tasks ${pct(j)}%`}>Tasks <Ring p={pct(j)} /></H2>
    <div className="card">
      {!todo(j).length && <p className="m">No tasks available.</p>}{todo(j).map((t, k) => <label key={k} className="line check"><input type="checkbox" checked={!!t.done} onChange={(e) => tick(i, k, e.target.checked)} /><span className={t.done ? "done" : ""}>{t.t}<small> {short(t.who)} · {dmy(t.due)}</small></span></label>)}
      {live(j) && <p><button onClick={() => newTask(i)}>+ Add task</button></p>}
    </div>
    <H2>Site diary</H2>
    <form className="card" onSubmit={(e) => siteNote(e, i)}>
      <label>What happened on site?<input id="log" required placeholder="False ceiling framing done" /></label>
      <label className="line check"><input type="checkbox" name="share" defaultChecked /><span>Show this update to the client</span></label>
      <button className="p">Add update</button>
      {(j.log || []).map((l, n) => <div key={l.id || n} className="line diary-entry">
        <span>{l.t}<small> {dmy(l.d)}{l.by ? " · " + l.by : ""}{!l.site ? " · note" : ""}</small></span>
        <button type="button" className={l.client ? "p" : ""} aria-pressed={!!l.client} title={l.client ? "The client can see this. Tap to hide." : "Only the studio sees this. Tap to show the client."} onClick={() => { l.client = !l.client; if (l.client) l.site = true; commit(); }}>{l.client ? "Client sees" : "Share"}</button>
      </div>)}
    </form>
    {j.id && <Docs section="projects" jobId={j.id} all title="Documents" cats={["Agreement", "Drawing", "Site report", "Handover", "Other"]} hint="Every PDF for this project, including those added on its lead, designs, schedule and billing. Choose one or more PDFs, or drop them here." />}
    <Access j={j} />
    {j.stage >= 4 && j.stage < 7 && !dueIn(j) && totals(j).t > 0 && <p><button onClick={() => { j.stage = 7; delete j.phase; party(); commit(); }}>Mark as handed over</button></p>}
    {back && <p><button onClick={back.run}>{back.label}</button></p>}
  </details>;
}

function tick(i, k, v) {
  const l = todo(db.jobs[i]);
  l[k].done = v;
  if (v && l.every((t) => t.done)) { party(); toast("Every task done!"); }
  commit();
}

/** Site diary entry. Unlike conversation notes on the lead page, it is visible to the team, and to the client when shared. */
function siteNote(e, i) {
  e.preventDefault();
  const input = e.target.querySelector("#log");
  (db.jobs[i].log ||= []).unshift({ id: "l" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), t: input.value, d: today(), site: true, client: e.target.share.checked });
  input.value = "";
  toast("Diary updated"); commit();
}

/** Who can see this project: team logins (assigned here or through tasks) and client logins. */
function Access({ j }) {
  const { users } = useLogins();
  if (!users) return null;
  const team = users.filter((u) => u.role === "admin" || u.role === "team"), clients = users.filter((u) => u.role === "client" && u.jobIds.includes(j.id));
  const viaTask = (u) => (j.todo || []).some((t) => t.who === (u.member || u.name));
  const toggle = (u) => { const c = new Set(j.crew || []); c.has(u.id) ? c.delete(u.id) : c.add(u.id); j.crew = [...c]; commit(); };
  return <>
    <H2>Access</H2>
    <div className="card">
      <small>Assigned to this project. Admins see every project; team members see the ones they are on or have a task in.</small>
      <div className="pill-list" style={{ margin: "8px 0 14px" }}>
        {team.length ? team.map((u) => <button key={u.id} className={(j.crew || []).includes(u.id) ? "on" : ""} aria-pressed={(j.crew || []).includes(u.id)} onClick={() => toggle(u)}>{u.name}{u.role === "admin" ? " · admin" : ""}{viaTask(u) ? " · has tasks" : ""}</button>) : <span className="m">No team logins yet. Add them in Team › Logins.</span>}
      </div>
      <small>Client portal</small>
      {clients.length ? clients.map((u) => <div key={u.id} className="line"><span>{u.name}<small> · {u.email}{u.active ? "" : " · disabled"} · {Object.values(u.share[j.id] || {}).filter(Boolean).length} of {CATS.length} categories shared</small></span><button onClick={() => { openSharing(u.id); go("/people"); }}>Sharing</button></div>)
        : <p className="row" style={{ margin: "6px 0 0" }}><span className="m">No client login for this project.</span><button onClick={() => newClient(j.id)}>+ Client login</button></p>}
    </div>
  </>;
}
