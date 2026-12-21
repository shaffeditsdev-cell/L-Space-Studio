// Actions shared across screens (open a quotation, convert to invoice, the "add" forms...).
// Each mirrors a function of the same name in the original index.html.
import { db, ui, commit } from "./db.js";
import { go } from "../lib/nav.js";
import { toast, party } from "../lib/fx.js";
import { openForm, confirmDelete } from "../components/Sheet.jsx";
import { offerUndo } from "../lib/undo.js";
import { Inp, Opt } from "../components/formFields.jsx";
import { newQuote, calc, freeze, invoiceFrom, info, today, short, jobOpts, live, todo, SRC, totals, paid, r2, payments, jobSplit, splitName } from "../lib/core.js";
import { autoPlan } from "../lib/schedule.js";

/** The document being edited: the quotation of job i (created on first open) or its invoice. */
export const getDoc = (i, inv) => { const j = db.jobs[i]; if (!j) return null; return inv ? j.inv : j.q || (j.q = newQuote(i, i == 0)); };

export function openQ(i) { freeze(i); ui.mode = "Edit"; ui.open = ""; const q = getDoc(i, false); ui.shown = calc(q).t; commit(); go("/quotations/" + i); }
export function openI(i) { ui.mode = "Edit"; ui.open = ""; ui.shown = calc(db.jobs[i].inv).t; go("/invoices/" + i); }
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
  if (j.inv) { toast("This quotation has an invoice. Delete the invoice first."); return; }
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
export function deleteInvoice(i, after) {
  const j = db.jobs[i]; if (!j?.inv) return;
  confirmDelete({ title: "Delete invoice?", text: `${j.inv.no} for ${j.inv.client || j.name} will be removed. The quotation and the project stay.`, yes: "Delete invoice",
    onYes: () => later(after, () => { const v = j.inv; delete j.inv; offerUndo("Invoice deleted", () => { j.inv = v; }); }) });
}
export function deleteJob(i, kind, after) {
  const j = db.jobs[i]; if (!j) return;
  confirmDelete({ title: `Delete this ${kind}?`, text: `"${j.name}"${j.place ? " · " + j.place : ""} will be removed with its quotation, invoice, work schedule, tasks and notes. Bills for it are kept under General.`, yes: `Delete ${kind}`,
    onYes: () => later(after, () => offerUndo(kind[0].toUpperCase() + kind.slice(1) + " deleted", removeJob(i))) });
}

export function convert(i) { db.jobs[i].inv = invoiceFrom(i); commit(); openI(i); party(); toast("Invoice created"); }
export function approve(i) { db.jobs[i].stage = 4; party(); toast("Approved. Project is on!"); commit(); }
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
  const entry = { no: nextReceiptNo(), date: p.date || today(), amount: r2(+p.amount || 0), mode: p.mode || "", towards: p.towards || "", ref: p.ref || "", note: p.note || "" };
  j.pay.push(entry);
  const t = totals(j).t, got = paid(j), s = jobSplit(j);
  if (j.inv) j.inv.received = got; j.got = got;
  if (t > 0 && s.length > 1) { if (j.stage == 4 && got >= (t * s[0]) / 100 - 0.5) j.stage = 5; if (j.stage == 5 && s.length > 2 && got >= (t * s.slice(0, -1).reduce((a, b) => a + b, 0)) / 100 - 0.5) j.stage = 6; }
  commit();
  return entry;
}
export function removePayment(i, k) {
  const j = db.jobs[i];
  const sync = () => { const got = paid(j); j.got = got; if (j.inv) j.inv.received = got; };
  const [x] = j.pay.splice(k, 1); sync(); commit();
  offerUndo("Payment deleted", () => { j.pay.splice(Math.min(k, j.pay.length), 0, x); sync(); });
}
export function record(i, k) {
  const j = db.jobs[i], t = totals(j).t, s = jobSplit(j), n = s.length, upTo = (t * s.slice(0, k + 1).reduce((a, b) => a + b, 0)) / 100;
  const amount = Math.max(0, r2(Math.min(upTo, t) - paid(j)));
  if (amount > 0) addPayment(i, { amount, towards: splitName(k, n) });
  const want = k == n - 1 ? 7 : k == 0 ? 5 : k == n - 2 ? 6 : 5;
  if (j.stage < want) j.stage = want; commit();
}
export function toInvoice(i) {
  const j = db.jobs[i];
  if (j.inv) { openI(i); return; }
  if (!j.q || !(calc(j.q).t > 0)) { toast("Add items first"); return; }
  if (j.stage >= 4) { convert(i); return; }
  openForm("Convert to invoice?", <p>This also marks the quotation as approved and the lead as won.</p>, () => { j.stage = 4; j.lost = false; info(j).next = ""; setTimeout(() => convert(i)); });
}

export function newLead() {
  openForm("New lead", <>
    <Inp n="n" l="Name" /><Inp n="p" l="Contact number" t="tel" />
    <Opt n="type" l="Space type" list={[["Residential", "Residential"], ["Commercial", "Commercial"]]} />
    <Inp n="space" l="Property or business name" /><Inp n="a" l="Area or address" />
    <Opt n="source" l="Source" list={SRC.map((v) => [v, v])} />
    <Inp n="budget" l="Budget" required={false} />
    <Inp n="next" l="Follow up on" t="date" required={false} def={today(1)} />
  </>, (d) => { db.jobs.push({ name: d.n, phone: d.p, place: d.a, stage: 0, lines: [], disc: 0, task: [], lead: { type: d.type, space: d.space, source: d.source, budget: d.budget, next: d.next, need: "" } }); toast("Lead added"); });
}

export function newQuoteForm() {
  openForm("New quotation", <>
    <Inp n="qt" l="Quotation name" placeholder="Studio setup" /><Inp n="qc" l="Client name" /><Inp n="qa" l="Site address" />
    <Opt n="qs" l="Start from" list={[["", "Blank template"], ["1", "Studio setup items"]]} />
  </>, (d) => {
    const i = db.jobs.push({ name: d.qc, place: d.qa, stage: 2, lines: [], disc: 0, task: [] }) - 1;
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

export function newDeck() {
  openForm("New design presentation", <>
    <Opt n="job" l="Client" list={db.jobs.map((j, i) => [i, `${short(j.name)} · ${j.place}`])} />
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
