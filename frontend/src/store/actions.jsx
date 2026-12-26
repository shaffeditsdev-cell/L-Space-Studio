// Actions shared across screens (open a quotation, convert to invoice, the "add" forms...).
// Each mirrors a function of the same name in the original index.html.
import { db, ui, commit } from "./db.js";
import { go } from "../lib/nav.js";
import { toast, party } from "../lib/fx.js";
import { openForm, confirmDelete, ask } from "../components/Sheet.jsx";
import { offerUndo } from "../lib/undo.js";
import { Inp, Opt } from "../components/formFields.jsx";
import { newQuote, calc, freeze, invoiceFrom, info, today, short, jobOpts, live, todo, SRC, totals, paid, r2, payments, jobSplit, splitName, rs, okDoc, creditOf, dueIn, planRows, gstOK, hasWork, tierDoc, titleOf, PAY_MODES, quotesOf, inInvoice, snap } from "../lib/core.js";
import { lockd, lockMsg, log, syncPaid, newId, COSTS, yv, longDay, overPaid } from "../lib/biz.js";
import { autoPlan } from "../lib/schedule.js";

/** The document being edited: the quotation of job i (created on first open) or its invoice. */
export const getDoc = (i, inv) => { const j = db.jobs[i]; if (!j) return null; return inv ? j.inv : j.q || (j.q = newQuote(i, i == 0)); };

export function openQ(i) { freeze(i); ui.mode = "Edit"; ui.open = ""; const q = getDoc(i, false); ui.shown = calc(q).t; commit(); go("/quotations/" + i); }
export function openI(i, p) { ui.mode = "Edit"; ui.open = ""; ui.shown = calc(db.jobs[i].inv).t; go("/invoices/" + i + (p ? "?p=1" : "")); }

/* ---------- a project's quotations: x is "" for the main one, else the id of one in j.more. p: opened from the project page ---------- */
export const quoteAt = (j, x) => (x ? (j.more || []).find((q) => q.id == x) : j.q);
export function openQuote(i, x = "", p = true) {
  if (!x) freeze(i);
  const q = x ? quoteAt(db.jobs[i], x) : getDoc(i, false); if (!q) return;
  ui.mode = "Edit"; ui.open = ""; ui.shown = calc(q).t; commit(); go("/quotations/" + i + (x ? "?x=" + x : p ? "?p=1" : ""));
}
const freeNo = (i) => { const used = new Set(db.jobs.flatMap((j) => quotesOf(j).map(({ q }) => q.no))); let n = 2; while (used.has(`LS-QT-DRAFT-${i + 1}-${n}`)) n++; return `LS-QT-DRAFT-${i + 1}-${n}`; };
/** Another quotation on the same project, or a copy of one (from: "" or an id). */
export function addQuote(i, from) {
  const j = db.jobs[i];
  if (from == null && !j.q) { openQuote(i); return; }
  const src = from == null ? { ...newQuote(i, false), title: "" } : snap(quoteAt(j, from)), { okTier, sentTier, nos, ...q } = src, id = newId("q");
  if (from != null) q.title = (q.title || titleOf(j)) + " copy";
  (j.more ||= []).push({ ...q, id, st: "Draft", no: freeNo(i), rev: 0, date: today(), expiry: today(5), history: [] });
  if (from != null) { commit(); toast("Duplicate created"); } else openQuote(i, id);
}
export function dropQuote(i, x, after) {
  const j = db.jobs[i];
  if (!x) { deleteQuote(i, after); return; }
  if (inInvoice(j, x)) { toast("This quotation is in the invoice, so it stays."); return; }
  const q = quoteAt(j, x);
  confirmDelete({ title: "Delete quotation?", text: `${q.no}${q.title ? ", " + q.title : ""} will be removed. The project stays.`, yes: "Delete quotation", onYes: () => later(after, () => removeAt(j.more, j.more.indexOf(q), "Quotation deleted")) });
}
export function markQuote(i, x, st) {
  if (!x) { st == "Approved" ? approve(i) : markSent(i); return; }
  const j = db.jobs[i], q = quoteAt(j, x);
  ready(q, st == "Approved" ? "Approve" : "Mark as sent", () => { q.st = st; if (st == "Approved") { q.okTier = q.tier || "High"; log("Approved", "quotation " + q.no, { p: titleOf(j), x: rs(calc(q).t) }); } commit(); toast(st == "Approved" ? "Approved" : "Marked as sent"); });
}
/** The first quotation becomes the project's invoice. Later ones are added to that same invoice. */
export function invoiceQuote(i, x) {
  const j = db.jobs[i], q = okDoc(quoteAt(j, x));
  if (inInvoice(j, x)) { openI(i, true); return; }
  if (!x && !j.inv) { toInvoice(i); return; }
  if (!(calc(q).t > 0)) { toast("Add items first"); return; }
  const won = () => { if (x) { const k = quoteAt(j, x); k.st = "Approved"; k.okTier ||= k.tier || "High"; } };
  if (!j.inv) { ready(q, "Convert", () => { won(); j.inv = invoiceFrom(i, x); syncPaid(j); log("Converted", `quotation ${q.no} to an invoice`, { p: titleOf(j), x: rs(calc(j.inv).t) }); commit(); openI(i, true); toast("Invoice created"); }); return; }
  const add = q.sections.filter((s) => s.items.length).map((s) => ({ ...JSON.parse(JSON.stringify(s)), name: (q.title ? q.title + ": " : "") + s.name, addon: true, from: x || "main" })), was = calc(j.inv).t, now = calc({ ...j.inv, sections: [...j.inv.sections, ...add] }).t;
  ready(q, "Add", () => ask({ title: `Add ${q.no} to ${j.inv.no}?`, text: [`The project has one invoice. Its total goes from ${rs(was)} to ${rs(now)}.`, "The invoice's own GST, discount and handling fee settings apply to the added work."], yes: "Yes, add it",
    onYes: () => { won(); j.inv.sections.push(...add); syncPaid(j); log("Added", `quotation ${q.no} to ${j.inv.no}`, { p: titleOf(j), x: rs(now) }); commit(); openI(i, true); toast("Added to the invoice"); } }));
}
export function openP(i) { freeze(i); commit(); go("/projects/" + i); }
export function openL(i) { go("/leads/" + i); }

/** Deletes project/lead i with its quotation, invoice, schedule, tasks and notes.
 * Bills and design presentations that pointed at it are kept, filed under General; later indexes shift down by one. */
export function removeJob(i) {
  const [gone] = db.jobs.splice(i, 1), moved = [];
  const fix = (x) => { if (!x || x.job == null || +x.job < 0) return; if (+x.job == i) { x.job = -1; moved.push(x); } else if (+x.job > i) x.job = +x.job - 1; };
  db.bills.forEach(fix); db.decks.forEach(fix);
  commit();
  /** Undo: put the project back at its place and re-link everything that pointed at it. */
  return () => {
    const at = Math.min(i, db.jobs.length);
    const up = (x) => { if (x && x.job != null && +x.job >= at) x.job = +x.job + 1; };
    db.bills.forEach(up); db.decks.forEach(up);
    db.jobs.splice(at, 0, gone);
    moved.forEach((x) => { if (+x.job < 0) x.job = at; });
  };
}

/** Removes list[k] and offers Undo, which puts it back at the same place. */
export function removeAt(list, k, text) {
  const [x] = list.splice(k, 1);
  offerUndo(text, () => list.splice(Math.min(k, list.length), 0, x));
}

/** Leave the open screen first (screens find records by position), then delete once it has gone. */
export function later(leave, change) { leave?.(); setTimeout(() => { change(); commit(); }, 0); }

/** Delete flows for a quotation, an invoice and a whole lead or project. Each asks first. */
export function deleteQuote(i, after) {
  const j = db.jobs[i]; if (!j?.q) return;
  if (inInvoice(j, "")) { toast("This quotation is in the invoice, so it stays."); return; }
  confirmDelete({
    title: "Delete quotation?",
    text: `${j.q.no} for ${j.q.client || j.name} will be removed${j.stage >= 4 ? ". The project stays, but its payment amounts came from this quotation" : ""}.`,
    also: j.stage < 4 ? `Also delete the lead "${j.name}" (notes and documents list)` : null,
    yes: "Delete quotation",
    onYes: (all) => later(after, () => {
      if (all) offerUndo("Quotation and lead deleted", removeJob(i));
      else { const q = j.q, st = j.stage; delete j.q; if (j.stage == 3) j.stage = 2; offerUndo("Quotation deleted", () => { j.q = q; j.stage = st; }); }
    }),
  });
}
/** An invoice is cancelled, never erased: it stays on the project as Cancelled and its number is not used again. */
export function cancelInvoice(i, after) {
  const j = db.jobs[i]; if (!j?.inv) return;
  if (payments(j).some((p) => +p.amount)) { toast("This invoice has payments, so it stays. Edit its items, or record a refund."); return; }
  if (creditOf(j)) { toast("Undo its credit note or write-off first."); return; }
  if (lockd(j.inv.date)) { toast(lockMsg()); return; }
  ask({ title: `Cancel ${j.inv.no}?`, text: "It stays on the project as Cancelled, and its number is never used again. The quotation and the project stay.", yes: "Yes, cancel it", no: "No, keep it",
    onYes: () => later(after, () => {
      const v = j.inv, un = log("Cancelled", "invoice " + v.no, { p: titleOf(j), x: rs(calc(v).t) });
      delete j.inv; (j.voids ||= []).unshift({ ...v, void: today() });
      offerUndo("Invoice cancelled", () => { j.voids.shift(); j.inv = v; un(); });
    }) });
}
export function deleteJob(i, kind, after) {
  const j = db.jobs[i]; if (!j) return;
  confirmDelete({ title: `Delete this ${kind}?`, text: `"${j.name}"${j.place ? " · " + j.place : ""} will be removed with its quotation, invoice, work schedule, tasks and notes. Bills for it are kept under General.`, yes: `Delete ${kind}`,
    onYes: () => later(after, () => offerUndo(kind[0].toUpperCase() + kind.slice(1) + " deleted", removeJob(i))) });
}

/** Problems with a quotation before it is sent, approved or turned into an invoice.
 *  stop: must be fixed first. warn: the owner may go on anyway. */
export function checkQuote(q, tiers = [q.tier || "High"]) {
  const stop = [], warn = [], parts = (q.split || [50, 40, 10]).reduce((a, b) => a + (+b || 0), 0);
  if (!tiers.some((t) => hasWork(q, t))) stop.push("Add work with a quantity and a rate first.");
  if (Math.abs(parts - 100) > 0.001) stop.push(`The payment parts add up to ${r2(parts)}%. They must be 100%.`);
  const none = tiers.flatMap((t) => tierDoc(q, t).sections.flatMap((s) => s.items)).filter((x) => !(x.qty * x.rate > 0)).length;
  if (none) warn.push(`${none} item${none == 1 ? " has" : "s have"} no quantity or rate.`);
  if (q.expiry && q.expiry < today()) warn.push("The valid till date has passed.");
  if (q.gstin && !gstOK(q.gstin)) warn.push("The client's GST number does not look right.");
  return { stop, warn };
}
/** Runs go() when the quotation is ready; otherwise says what to fix, or asks. */
export function ready(q, what, go, tiers) {
  const { stop, warn } = checkQuote(q, tiers);
  if (stop.length) { ask({ title: "Fix this first", text: stop, yes: "OK", no: "Close", onYes() {} }); return; }
  if (warn.length) { ask({ title: `${what} anyway?`, text: warn, yes: `${what} anyway`, onYes: go }); return; }
  go();
}
export function convert(i) { const j = db.jobs[i]; if (j.q && !j.q.okTier) j.q.okTier = j.q.tier || "High"; j.inv = invoiceFrom(i); syncPaid(j); log("Converted", `quotation ${j.q.no} to an invoice`, { p: titleOf(j), x: rs(calc(j.inv).t) }); commit(); openI(i); party(); toast("Invoice created"); }
export function approve(i) {
  const j = db.jobs[i], q = j.q;
  ready(q, "Approve", () => { q.okTier = q.tier || "High"; j.stage = 4; j.lost = false; info(j).next = ""; log("Approved", "quotation " + q.no, { p: titleOf(j), x: `${q.alt ? q.okTier + " option, " : ""}${rs(calc(q).t)}` }); party(); toast("Approved. Project is on!"); commit(); });
}
export function markSent(i) { const j = db.jobs[i]; ready(j.q, "Mark as sent", () => { j.stage = 3; j.q.sentTier = j.q.tier || "High"; toast("Marked as sent"); commit(); }); }
/** Next receipt number across all projects: LS-RC-0001, LS-RC-0002… */
export function nextReceiptNo() {
  let n = 0;
  db.jobs.forEach((j) => payments(j).forEach((p) => { const k = +String(p.no || "").replace(/\D/g, ""); if (k > n) n = k; }));
  return "LS-RC-" + String(n + 1).padStart(4, "0");
}
/** Records a payment on a project. Money received before payments were tracked becomes one opening entry,
 *  so the received total never drops. Moves the stage on when a milestone is covered (never to Handed over). */
export function addPayment(i, p) {
  const j = db.jobs[i];
  if (!Array.isArray(j.pay)) j.pay = [];
  if (!j.pay.length) { const before = j.stage >= 4 ? r2(paid(j)) : 0; if (before > 0) j.pay.push({ no: "", date: "", amount: before, mode: "", towards: "Earlier", ref: "", note: "Received before payments were tracked here" }); }
  const entry = { no: p.refund ? "" : nextReceiptNo(), date: p.date || today(), amount: r2(+p.amount || 0), mode: p.mode || "", towards: p.towards || "", ref: p.ref || "", note: p.note || "" };
  if (+p.tds) entry.tds = r2(+p.tds);
  if (p.refund) entry.refund = true;
  j.pay.push(entry);
  const t = totals(j).t, got = paid(j), s = jobSplit(j);
  syncPaid(j);
  if (t > 0 && s.length > 1) { if (j.stage == 4 && got >= (t * s[0]) / 100 - 0.5) j.stage = 5; if (j.stage == 5 && s.length > 2 && got >= (t * s.slice(0, -1).reduce((a, b) => a + b, 0)) / 100 - 0.5) j.stage = 6; }
  commit();
  return entry;
}
export function removePayment(i, k) {
  const j = db.jobs[i];
  if (lockd(j.pay[k]?.date)) { toast(lockMsg()); return; }
  const [x] = j.pay.splice(k, 1); syncPaid(j);
  const un = log("Deleted", (x.refund ? "refund " : "payment ") + rs(Math.abs(yv(x))), { p: titleOf(j), x: [longDay(x.date), x.mode, x.note].filter(Boolean).join(", "), r: { k: "pay", job: j.id, d: x } });
  commit();
  offerUndo(x.refund ? "Refund deleted" : "Payment deleted", () => { j.pay.splice(Math.min(k, j.pay.length), 0, x); syncPaid(j); un(); });
}
export function record(i, k) {
  const j = db.jobs[i], n = jobSplit(j).length, amount = r2(planRows(j).slice(0, k + 1).reduce((a, r) => a + r.left, 0));
  if (amount > 0) addPayment(i, { amount, towards: splitName(k, n) });
  const want = k == n - 1 ? 7 : k == 0 ? 5 : k == n - 2 ? 6 : 5;
  if (j.stage < want) j.stage = want; commit();
}
export function toInvoice(i) {
  const j = db.jobs[i];
  if (j.inv) { openI(i); return; }
  if (!j.q || !(calc(okDoc(j.q)).t > 0)) { toast("Add items first"); return; }
  const q = okDoc(j.q), t = j.q.okTier || j.q.tier || "High";
  ready(q, "Convert", () => {
    if (j.stage >= 4) { convert(i); return; }
    ask({ title: `Make the final invoice for ${rs(calc(q).t)}?`, text: `This marks the ${j.q.alt ? t + " option" : "quotation"} as approved by the client and the lead as won. You can still edit the invoice and put in add-ons later.`, yes: "Yes, make the invoice",
      onYes: () => { j.stage = 4; j.lost = false; j.q.okTier = t; info(j).next = ""; convert(i); } });
  });
}

/* ---------- refunds, credit notes and write-offs ---------- */
export function newRefund(i) {
  const j = db.jobs[i], max = r2(paid(j));
  openForm("Record a refund", <>
    <p className="m">{titleOf(j)}, {rs(max)} received</p>
    <div className="grid"><Inp n="amount" l="Amount paid back (₹)" t="number" min="1" step="any" def={overPaid(j) || ""} /><Inp n="date" l="Date" t="date" def={today()} /><Opt n="mode" l="Method" list={PAY_MODES.map((x) => [x, x])} val="Bank transfer" /></div>
    <Inp n="note" l="Reason (optional)" required={false} />
    <p className="m">If the work or the price came down, edit the invoice items too. Otherwise this money shows as due again.</p>
  </>, (d) => { addPayment(i, { ...d, amount: -d.amount, refund: true, towards: "Refund" }); log("Refunded", rs(+d.amount), { p: titleOf(j), x: d.note }); toast("Refund saved"); },
  (d) => (!(+d.amount > 0) ? "Enter the amount." : +d.amount > max ? `It can be ${rs(max)} at most.` : dateStop(d.date)));
}
const nextCredit = () => { let n = 0; db.jobs.forEach((j) => [j.inv, ...(j.voids || [])].forEach((v) => (v?.credits || []).forEach((c) => { const k = +String(c.no || "").replace(/\D/g, ""); if (k > n) n = k; }))); return "LS-CN-" + (n + 1); };
/** kind "credit": a numbered credit note. "off": the client will not pay this part, so it is written off as a loss. */
export function newCredit(i, kind) {
  const j = db.jobs[i], max = dueIn(j), off = kind == "off";
  if (!max) { toast("Nothing is left to pay on this invoice"); return; }
  openForm(off ? "Write off" : "Credit note", <>
    <p className="m">{j.inv.no}, {rs(max)} left to pay</p>
    <Inp n="amt" l={"Reduce by (₹)" + (j.inv.noTax ? "" : ", including GST")} t="number" min="1" step="any" /><Inp n="why" l="Reason" />
    <p className="m">{off ? "The balance is closed as a loss. No credit note is made, and the invoice stays as it is." : "Makes a credit note against this invoice. The invoice itself does not change. To correct the invoice, edit its items instead."}</p>
  </>, (d) => {
    const T = calc(j.inv), g = off || !T.t ? 0 : r2((+d.amt * T.tax.reduce((a, x) => a + x[1], 0)) / T.t);
    const c = { id: newId("c"), no: off ? "" : nextCredit(), kind, date: today(), amt: r2(+d.amt), gst: g, why: d.why.trim() };
    (j.inv.credits ||= []).unshift(c); syncPaid(j);
    log(off ? "Wrote off" : "Made credit note " + c.no + ",", rs(c.amt), { p: titleOf(j), x: "Against " + j.inv.no + ". " + c.why });
    toast(off ? rs(c.amt) + " written off" : c.no + " made");
  }, (d) => (!(+d.amt > 0) ? "Enter the amount." : +d.amt > max ? `It can be ${rs(max)} at most.` : !d.why.trim() ? "Write the reason." : ""));
}
export function voidCredit(i, c) { const j = db.jobs[i]; if (lockd(c.date)) { toast(lockMsg()); return; } c.void = today(); syncPaid(j); log("Cancelled", c.no ? "credit note " + c.no : "write-off " + rs(c.amt), { p: titleOf(j), x: c.why }); commit(); toast("Cancelled"); }
/** Why a money date cannot be used, or "". */
export const dateStop = (d) => (!d ? "Choose a date." : d > today() ? "This date is in the future. Enter it when the money has moved." : lockd(d) ? lockMsg() : "");

/* ---------- costs without a bill ---------- */
export function costForm(i, c) {
  const j = db.jobs[i];
  openForm(c ? "Cost" : "Add cost", <>
    <p className="m">{titleOf(j)}</p>
    <Opt n="n" l="Type" list={COSTS.map((x) => [x, x])} val={c?.n} />
    <div className="grid"><Inp n="amt" l="Amount (₹)" t="number" min="1" step="any" def={c?.amt} /><Inp n="gst" l="GST in it (₹, optional)" t="number" min="0" step="any" required={false} def={c?.gst || ""} /><Inp n="d" l="Date" t="date" def={c?.d || today()} /></div>
    <Opt n="who" l="Paid to (optional)" list={[["", "Not on the team list"], ...db.team.map((p) => [p.n, short(p.n)])]} val={c?.who || ""} />
    <Inp n="note" l="Note (optional)" required={false} def={c?.note} />
    <p className="m">If you have a bill for it, add it in Scan bills instead, so it is not counted twice.</p>
  </>, (d) => {
    const x = { n: d.n, amt: r2(+d.amt), gst: r2(+d.gst || 0), d: d.d, who: d.who, note: d.note.trim() };
    if (c) { log("Changed", "cost " + rs(c.amt), { p: titleOf(j), x: "Now " + rs(x.amt) }); Object.assign(c, x); } else (j.costs ||= []).unshift({ id: newId("k"), ...x });
    toast("Cost saved");
  }, (d) => (!(+d.amt > 0) ? "Enter the amount." : +d.gst > +d.amt ? "The GST cannot be more than the amount." : dateStop(d.d) || (c && lockd(c.d) ? lockMsg() : "")));
}
export function dropCost(i, c) {
  const j = db.jobs[i]; if (lockd(c.d)) { toast(lockMsg()); return; }
  const k = j.costs.indexOf(c); j.costs.splice(k, 1);
  const un = log("Deleted", c.n.toLowerCase() + " cost " + rs(c.amt), { p: titleOf(j), x: longDay(c.d), r: { k: "cost", job: j.id, d: c } });
  commit(); offerUndo("Cost deleted", () => { j.costs.splice(k, 0, c); un(); });
}
/** Removes a saved bill (with undo and history). */
export function dropBill(b) {
  if (lockd(b.date || b.due)) { toast(lockMsg()); return; }
  confirmDelete({ title: "Delete bill?", text: `${short(b.name || b.v)}, ${rs(b.a)}${b.billNo ? ", bill " + b.billNo : ""} will be removed from bill storage and the money totals.`, yes: "Delete bill", onYes: () => {
    const n = db.bills.indexOf(b); if (n < 0) return;
    const j = db.jobs[b.job], un = log("Deleted", "bill " + rs(b.a), { p: j ? titleOf(j) : "Office", x: [b.v, b.billNo, longDay(b.date)].filter(Boolean).join(", "), r: { k: "bill", job: j?.id, d: b } });
    db.bills.splice(n, 1); ui.billSel = {};
    offerUndo("Bill deleted", () => { db.bills.splice(Math.min(n, db.bills.length), 0, b); un(); });
  } });
}

/** A project that did not start as a lead here. client: name to start with. */
/** The Add project page. client: name to start with. */
export const newProject = (client) => go("/projects/new" + (typeof client == "string" && client ? "?client=" + encodeURIComponent(client) : ""));
export function wonLead(i) {
  const j = db.jobs[i], win = () => { j.stage = 4; j.lost = false; info(j).next = ""; log("Won", "lead " + short(j.name), { p: titleOf(j) }); commit(); party(); toast("It is a project now"); go("/projects/" + i); };
  if (j.q && calc(okDoc(j.q)).t > 0) { ready(j.q, "Approve", () => { j.q.okTier = j.q.tier || "High"; win(); }); return; }
  ask({ title: `Make ${short(j.name)} a client?`, text: "There is no quotation with prices yet. The project opens now, and you can add the quotation later.", yes: "Yes, make a project", onYes: win });
}

export function newLead() {
  openForm("New lead", <>
    <Inp n="n" l="Name" /><Inp n="p" l="Contact number" t="tel" />
    <Opt n="type" l="Space type" list={[["Residential", "Residential"], ["Commercial", "Commercial"]]} />
    <Inp n="space" l="Property or business name" /><Inp n="a" l="Area or address" />
    <Opt n="source" l="Source" list={SRC.map((v) => [v, v])} />
    <Inp n="budget" l="Budget" required={false} />
    <Inp n="next" l="Follow up on" t="date" required={false} def={today(1)} />
  </>, (d) => { db.jobs.push({ added: today(), name: d.n, phone: d.p, place: d.a, stage: 0, lines: [], disc: 0, task: [], lead: { type: d.type, space: d.space, source: d.source, budget: d.budget, next: d.next, need: "" } }); toast("Lead added"); });
}

export function newQuoteForm() {
  openForm("New quotation", <>
    <Inp n="qt" l="Quotation name" placeholder="Studio setup" /><Inp n="qc" l="Client name" /><Inp n="qa" l="Site address" />
    <Opt n="qs" l="Start from" list={[["", "Blank template"], ["1", "Studio setup items"]]} />
  </>, (d) => {
    const i = db.jobs.push({ added: today(), name: d.qc, place: d.qa, stage: 2, lines: [], disc: 0, task: [] }) - 1;
    db.jobs[i].q = { ...newQuote(i, !!d.qs), title: d.qt };
    openQ(i); toast("Quotation created");
  });
}

export function newBill(i) {
  openForm("Add bill", <>
    <Opt n="job" l="Project" list={jobOpts(() => true)} val={i} />
    <Opt n="v" l="Vendor or subcontractor" list={db.vendors.map((v) => [v.n, short(v.n)])} />
    <Inp n="what" l="For" /><Inp n="a" l="Amount" t="number" min="1" step="any" />
    <Inp n="due" l="Due date" t="date" required={false} def={today(7)} />
  </>, (d) => { db.bills.push({ job: +d.job, v: d.v, what: d.what, a: +d.a, due: d.due, paid: false }); toast("Bill added"); });
}

export function newTask(i) {
  const list = jobOpts(live);
  if (!list.length) { toast("Approve a quotation first"); return; }
  openForm("Add task", <>
    <Opt n="job" l="Project" list={list} val={i} /><Inp n="t" l="Task" />
    <Opt n="who" l="Assign to" list={db.team.map((p) => [p.n, short(p.n)])} />
    <Inp n="due" l="Due date" t="date" required={false} def={today(2)} />
  </>, (d) => { todo(db.jobs[+d.job]).push({ t: d.t, who: d.who, due: d.due, done: false }); toast("Task assigned"); });
}

export function newPerson(k) {
  const v = k == "vendor";
  openForm(v ? "Add vendor" : "Add team member", <>
    <Inp n="n" l="Name" />
    {v ? <><Opt n="k" l="Type" list={[["Material vendor", "Material vendor"], ["Subcontractor", "Subcontractor"]]} /><Inp n="p" l="Phone" t="tel" required={false} /></> : <Inp n="k" l="Role" />}
  </>, (d) => { v ? db.vendors.push({ n: d.n, k: d.k, p: d.p }) : db.team.push({ n: d.n, r: d.k }); });
}

export function newDeck(pre) {
  openForm("New design presentation", <>
    <Opt n="job" l="Client" list={db.jobs.map((j, i) => [i, `${short(j.name)} · ${j.place}`])} val={typeof pre == "number" ? pre : undefined} />
    <Inp n="title" l="Title" def="Design proposal" />
  </>, (d) => {
    const j = db.jobs[+d.job];
    db.decks.push({ job: +d.job, title: d.title, client: j.name.replace("Sample: ", ""), place: j.place, designer: "", brief: j.lead?.need || "", materials: "Plywood: BWP IS-710 or MR 303, as specified in the quotation\nLaminate and finish: as approved from samples", floor: [], rooms: [], price: true, date: today() });
    ui.deckPages = null;
    go("/designs/" + (db.decks.length - 1));
  });
}

export function newSch(pre) {
  openForm("New work schedule", <>
    <Opt n="job" l="Client" list={db.jobs.map((j, i) => [i, `${short(j.name)} · ${j.place}`])} val={pre} />
    <Inp n="start" l="Start date" t="date" def={today()} />
    <Inp n="end" l="Handover date" t="date" def={today(45)} />
  </>, (d) => {
    const i = +d.job, j = db.jobs[i];
    if (d.end < d.start) { toast("Handover date must be after the start date"); return; }
    if (j.sch) { toast("This client already has a schedule"); go("/schedule/" + i); return; }
    j.sch = { start: d.start, end: d.end, tasks: [] };
    autoPlan(j); ui.sday = null;
    go("/schedule/" + i);
  });
}

export function openSch(i) {
  if (!db.jobs[i].sch) { go("/schedule"); newSch(i); return; }
  ui.sday = null; go("/schedule/" + i);
}
