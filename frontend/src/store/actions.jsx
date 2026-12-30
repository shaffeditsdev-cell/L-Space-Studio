// Actions shared across screens (open a quotation, convert to invoice, the "add" forms...).
// Each mirrors a function of the same name in the original index.html.
import { db, ui, commit, newJobId } from "./db.js";
import { go } from "../lib/nav.js";
import { toast, party } from "../lib/fx.js";
import { openForm, confirmDelete, ask } from "../components/Sheet.jsx";
import { offerUndo } from "../lib/undo.js";
import { Inp, Opt, Assignee } from "../components/formFields.jsx";
import { newQuote, calc, freeze, invoiceFrom, info, today, short, jobOpts, live, todo, SRC, totals, paid, r2, payments, jobSplit, splitName, rs, okDoc, rivalOf, quoteGroups, creditOf, dueIn, gstOK, hasWork, tierDoc, titleOf, isProject, PAY_MODES, quotesOf, inInvoice, invoiceOf, invView, payFor, snap, setDocSplit, tierName } from "../lib/core.js";
import { lockd, lockMsg, log, syncPaid, newId, COSTS, yv, longDay, overPaid } from "../lib/biz.js";
import { autoPlan, payPlan, phaseOf, schView, schSource, schOpt } from "../lib/schedule.js";

/** The document being edited: the quotation of job i (created on first open) or its invoice. */
export const getDoc = (i, inv) => { const j = db.jobs[i]; if (!j) return null; return inv ? j.inv : j.q || (j.q = newQuote(i, i == 0)); };

export function openQ(i) { freeze(i); ui.mode = "Edit"; ui.open = ""; const q = getDoc(i, false); ui.shown = calc(q).t; commit(); go("/quotations/" + i); }
/** n: which invoice of the project, "" for the first. */
export function openI(i, p, n = "") { ui.mode = "Edit"; ui.open = ""; ui.shown = calc(invView(db.jobs[i], n).inv).t; const s = [p && "p=1", n && "v=" + n].filter(Boolean).join("&"); go("/invoices/" + i + (s && "?" + s)); }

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
/** A new name for one card of quotations. xs: every quotation on that card, renamed together because the name is what holds its High, Mid and Low on one card. */
export function renameQuote(i, xs) {
  const id = db.jobs[i].id, at = () => db.jobs.find((j) => j.id == id), list = (j) => xs.map((x) => quoteAt(j, x)).filter(Boolean);
  const cards = (j) => quoteGroups(j).map((g) => g.l.map((r) => r.x).join()).sort().join("|");
  // The project may take its name from its main quotation: it keeps the one it has.
  const put = (j, v) => { if (!j.title && xs.includes("")) j.title = titleOf(j); list(j).forEach((q) => { q.title = v; }); };
  const j = at(), first = list(j)[0]; if (!first) return;
  openForm("Rename quotation", <><Inp n="title" l="Quotation name" def={first.title || titleOf(j)} maxLength={120} autoComplete="off" />{xs.length > 1 && <p className="m">All the price options on this card get the new name.</p>}</>,
    (d) => { const n = at(); if (!n) return; put(n, d.title.trim()); toast("Name changed"); },
    (d) => {
      const n = at(), v = d.title.trim(); if (!v) return "Type a name.";
      if (!n || !list(n).length) return "This quotation was deleted.";
      const test = JSON.parse(JSON.stringify(n)); put(test, v);
      return cards(test) == cards(n) ? "" : "Another quotation on this project has that name, and the two would mix on one card. Type a different name.";
    });
}
export function dropQuote(i, x, after) {
  const j = db.jobs[i];
  if (!x) { deleteQuote(i, after); return; }
  if (inInvoice(j, x)) { toast("This quotation is in the invoice, so it stays."); return; }
  const q = quoteAt(j, x);
  confirmDelete({ title: "Delete quotation?", text: `${q.no}${q.title ? ", " + q.title : ""} will be removed. The project stays.`, yes: "Delete quotation", onYes: () => later(after, () => removeAt(j.more, j.more.indexOf(q), "Quotation deleted")) });
}
/** Puts a further quotation in the main one's place, and the main one in its place. The place keeps its id, so what is shared
 *  with the client from each place shows as changed until "Share update". */
function makeMain(j, x) {
  const k = (j.more || []).findIndex((q) => q.id == x); if (k < 0) return;
  const { id, st, ...next } = j.more[k], old = j.q;
  if (old) j.more[k] = { ...old, id, st: j.stage >= 3 ? "Sent" : "Draft" }; else j.more.splice(k, 1);
  j.q = next;
}
/** High, Mid and Low saved as separate quotations: the client changed their mind, so x takes the approved one's place as the main quotation. */
export function changeQuote(i, x, after) {
  const j = db.jobs[i], q = quoteAt(j, x), r = rivalOf(j, x), d = okDoc(q), t = d.tier || "High";
  if (!r || r.x || j.inv) return;
  const was = okDoc(r.q).tier || "High";
  const { stop, warn } = checkQuote(d);
  if (stop.length) { ready(d, "Approve", () => {}); return; }
  ask({ title: `Change the approved option to ${tierName(t)}?`, yes: `Yes, ${tierName(t)} is approved`,
    text: [`${tierName(was)} was ${rs(calc(okDoc(r.q)).t)}. ${tierName(t)} is ${rs(calc(d).t)}.`, "The project value and the amount to collect follow the new option.", "If this is extra work and not another option, press Cancel and give this quotation its own name first.", "If the client can see these quotations, open Client view afterwards and check which options are shared.", ...warn],
    onYes: () => {
      freeze(i);
      const back = moneySnap(j), typed = j.setValue;
      makeMain(j, x); j.q.okTier = t; delete j.more.find((k) => k.id == x).okTier; delete j.setValue;
      if (j.stage < 7) { stepBack(j); advance(j); }
      const un = log("Changed", "approved option to " + d.no, { p: titleOf(j), x: `${tierName(was)} to ${tierName(t)}, ${rs(calc(d).t)}` });
      commit(); after?.(); offerUndo(`${tierName(t)} is approved now`, () => { back(); if (typed) j.setValue = typed; un(); });
    } });
}
/** Must another option give way before x can be approved or invoiced? */
const mustSwap = (j, x) => { const r = x && !j.inv && rivalOf(j, x); return !!r && !r.x; };
export function markQuote(i, x, st) {
  if (!x) { st == "Approved" ? approve(i) : markSent(i); return; }
  const j = db.jobs[i], q = quoteAt(j, x);
  if (st == "Approved" && mustSwap(j, x)) { changeQuote(i, x, () => openQuote(i, "", false)); return; }
  if (st == "Approved" && j.stage < 4 && !j.inv) { ready(q, "Approve", () => { makeMain(j, x); openQuote(i, "", false); win(j); }); return; }
  ready(q, st == "Approved" ? "Approve" : "Mark as sent", () => { q.st = st; if (st == "Approved") { q.okTier = q.tier || "High"; log("Approved", "quotation " + q.no, { p: titleOf(j), x: rs(calc(q).t) }); } commit(); toast(st == "Approved" ? "Approved" : "Marked as sent"); });
}
/** Every quotation gets an invoice of its own, with its own number, payments and balance. */
export function invoiceQuote(i, x) {
  const j = db.jobs[i], q = okDoc(quoteAt(j, x));
  if (inInvoice(j, x)) { openI(i, true, invoiceOf(j, x)); return; }
  if (!x && !j.inv) { toInvoice(i); return; }
  if (!(calc(q).t > 0)) { toast("Add items first"); return; }
  if (mustSwap(j, x)) { changeQuote(i, x); return; }
  const won = () => { if (j.stage < 4) { j.stage = 4; j.lost = false; info(j).next = ""; } const k = quoteAt(j, x); if (x) k.st = "Approved"; k.okTier ||= okDoc(k).tier || "High"; };
  if (!j.inv) { ready(q, "Convert", () => { won(); j.inv = invoiceFrom(i, x); syncPaid(j); log("Converted", `quotation ${q.no} to an invoice`, { p: titleOf(j), x: rs(calc(j.inv).t) }); commit(); openI(i, true); toast("Invoice created"); }); return; }
  const r = rivalOf(j, x), make = () => {
    won();
    const v = { ...invoiceFrom(i, x), id: newId("v"), received: 0 };
    (j.invs ||= []).push(v); syncPaid(j);
    log("Converted", `quotation ${q.no} to its own invoice, ${v.no}`, { p: titleOf(j), x: rs(calc(v).t) }); commit(); openI(i, true, v.id); toast("Separate invoice created");
  };
  ready(q, "Convert", () => (r ? ask({ title: "Bill both options?", text: [`Careful: another option of this quotation, ${r.q.no}, is already approved or invoiced. This makes a second invoice and does not replace the first.`], yes: "Yes, make another invoice", onYes: make }) : make()));
}
/** Takes a quotation that was added to invoice n out again, into an invoice of its own. from: "main" or the quotation's id. Payments stay where they are. */
export function splitInvoice(i, n, from) {
  const j = db.jobs[i], V = invView(j, n), v = V.inv, x = from == "main" ? "" : from, q = quoteAt(j, x), mine = v.sections.filter((s) => s.from == from), rest = v.sections.filter((s) => s.from != from);
  if (!mine.length) return;
  if (lockd(v.date)) { toast(lockMsg()); return; }
  const pre = q?.title ? q.title + ": " : "", clean = JSON.parse(JSON.stringify(mine)).map(({ from: _f, addon: _a, ...s }) => ({ ...s, name: pre && s.name.startsWith(pre) ? s.name.slice(pre.length) : s.name }));
  const { credits, fix, next, id, src, history, ...same } = snap(v), fresh = q ? invoiceFrom(i, x) : { ...same, no: v.no + "-2" };
  const made = { ...fresh, ...(x && { src: x }), sections: clean, id: newId("v"), received: 0, date: v.date, expiry: v.expiry, bank: v.bank }, left = calc({ ...v, sections: rest }).t, got = paid(V);
  ask({ title: "Make it a separate invoice?", yes: "Yes, separate it",
    text: [`${v.no} goes from ${rs(calc(v).t)} to ${rs(left)}.`, `${q?.title || "The other quotation"} gets its own invoice, ${made.no}, for ${rs(calc(made).t)}.`, ...(got > 0 ? [`The ${rs(got)} received stays on ${v.no}.${got > left + 0.5 ? ` That is ${rs(got - left)} more than its new total.` : ""}`] : []), "If the client can see this invoice, press Share update afterwards."],
    onYes: () => {
      const was = v.sections, back = moneySnap(j), list = j.invs && [...j.invs];
      v.sections = rest; (j.invs ||= []).push(made); syncPaid(j);
      const un = log("Separated", `${made.no} from ${v.no}`, { p: titleOf(j), x: rs(calc(made).t) });
      commit(); openI(i, true, made.id);
      offerUndo("Separate invoice made", () => { go(`/projects/${i}?tab=Billing`); v.sections = was; if (list) j.invs = list; else delete j.invs; back(); un(); });
    } });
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
    // With the lead gone, its number belongs to the next project, so never stay on (or go to) a page that uses it.
    onYes: (all) => later(all && (after || location.pathname.startsWith("/projects/")) ? () => go("/projects") : after, () => {
      if (all) offerUndo("Quotation and lead deleted", removeJob(i));
      else { const q = j.q, st = j.stage; delete j.q; if (j.stage == 3) j.stage = 2; offerUndo("Quotation deleted", () => { j.q = q; j.stage = st; }); }
    }),
  });
}
/** An invoice is cancelled, never erased: it stays on the project as Cancelled and its number is not used again. */
export function cancelInvoice(i, after, n = "") {
  const j = db.jobs[i]; if (!j?.inv) return;
  const V = invView(j, n), many = V !== j;
  if (payments(V).some((p) => +p.amount) || (many && paid(V) > 0)) { toast("This invoice has payments, so it stays. Edit its items, or record a refund."); return; }
  if (creditOf(V)) { toast("Undo its credit note or write-off first."); return; }
  if (lockd(V.inv.date)) { toast(lockMsg()); return; }
  ask({ title: `Cancel ${V.inv.no}?`, text: "It stays on the project as Cancelled, and its number is never used again. The quotation and the project stay.", yes: "Yes, cancel it", no: "No, keep it",
    onYes: () => later(after, () => {
      const v = V.inv, main = j.inv, list = j.invs, un = log("Cancelled", "invoice " + v.no, { p: titleOf(j), x: rs(calc(v).t) });
      // The first invoice's place never stays empty while there are others: the next one moves up.
      const rest = (list || []).filter((k) => k !== v); if (v === main) { if (rest.length) j.inv = rest.shift(); else delete j.inv; }
      if (rest.length) j.invs = rest; else delete j.invs;
      (j.voids ||= []).unshift({ ...v, void: today() });
      offerUndo("Invoice cancelled", () => { j.voids.shift(); j.inv = main; if (list) j.invs = list; un(); });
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
export function convert(i) { const j = db.jobs[i]; if (j.q && !j.q.okTier) j.q.okTier = okDoc(j.q).tier || "High"; j.inv = invoiceFrom(i); syncPaid(j); log("Converted", `quotation ${j.q.no} to an invoice`, { p: titleOf(j), x: rs(calc(j.inv).t) }); commit(); openI(i); party(); toast("Invoice created"); }
export function approve(i) {
  const j = db.jobs[i];
  ready(j.q, "Approve", () => win(j));
}
function win(j) {
  const q = j.q; q.okTier = q.tier || "High"; j.stage = 4; j.lost = false; info(j).next = ""; log("Approved", "quotation " + q.no, { p: titleOf(j), x: `${q.alt ? tierName(q.okTier) + " option, " : ""}${rs(calc(q).t)}` }); party(); toast("Approved. Project is on!"); commit();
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
  if (p.inv) entry.inv = p.inv;
  j.pay.push(entry);
  syncPaid(j); advance(j);
  commit();
  return entry;
}
/** Moves the project on when the received total covers a milestone (never to Handed over). */
function advance(j) {
  const V = invView(j), t = totals(V).t, got = paid(V), s = jobSplit(V); // the project's steps follow its first invoice
  if (t > 0 && s.length > 1) { if (j.stage == 4 && got >= (t * s[0]) / 100 - 0.5) j.stage = 5; if (j.stage == 5 && s.length > 2 && got >= (t * s.slice(0, -1).reduce((a, b) => a + b, 0)) / 100 - 0.5) j.stage = 6; }
}
/** Everything about a project's money and stage, to put back with Undo. */
function moneySnap(j) {
  const was = { pay: Array.isArray(j.pay) ? j.pay.map((p) => ({ ...p })) : null, got: j.got, received: j.inv?.received, fix: j.inv?.fix, okTier: j.q?.okTier, stage: j.stage, lost: j.lost, proj: j.proj, q: j.q, more: j.more && [...j.more], next: j.lead?.next, rec: j.sch?.rec, paid: j.sch?.paid, invs: (j.invs || []).map((v) => [v, v.received, v.fix]) };
  const put = (o, k, v) => { if (!o) return; if (v === undefined) delete o[k]; else o[k] = v; };
  return () => {
    if (was.pay) j.pay = was.pay; else delete j.pay;
    for (const k of ["got", "stage", "lost", "proj", "q", "more"]) put(j, k, was[k]);
    put(j.inv, "received", was.received); put(j.inv, "fix", was.fix); put(j.q, "okTier", was.okTier); put(j.lead, "next", was.next); put(j.sch, "rec", was.rec); put(j.sch, "paid", was.paid);
    was.invs.forEach(([v, r, f]) => { put(v, "received", r); put(v, "fix", f); });
  };
}
/** A payment with no bank details or note of its own: made by Record or typed on the schedule, so it may be changed there. */
const plain = (p) => !p.mode && !p.ref && !p.note && !p.tds && !p.refund;

/** "Amount received" of phase k on the work schedule. It is the project's payment for that phase: one entry in
 *  Payments (with a receipt), which Projects, Money, the invoice and the client's page all count. */
export function setPhaseMoney(i, k, amount) {
  const j = db.jobs[i], view = () => schView(j, j.sch), P = payPlan(view()), np = P.rec.length, diff = r2(Math.max(0, r2(+amount || 0)) - P.rec[k]);
  if (!diff) return;
  if (lockd(today())) { toast(lockMsg()); return; }
  const back = moneySnap(j);
  const entry = (ph, amount, no, date) => ({ no, date, amount, mode: "", towards: splitName(ph, np), ref: "", note: "", ph });
  // Money known only as a total (or typed here before payments were listed) becomes one entry per phase first.
  if (!payments(j).length) j.pay = P.rec.map((v, ph) => entry(ph, v, "", "")).filter((p) => p.amount > 0);
  const mine = j.pay.filter((p) => !payFor(j, p) && phaseOf(p, np) === k && plain(p));
  if (diff > 0) {
    if (mine.length) mine.at(-1).amount = r2(mine.at(-1).amount + diff);
    else j.pay.push(entry(k, diff, nextReceiptNo(), today()));
  } else {
    let less = -diff;
    if (mine.some((p) => lockd(p.date))) { toast(lockMsg()); return; }
    for (const p of [...mine].reverse()) { const a = Math.min(less, p.amount); p.amount = r2(p.amount - a); less = r2(less - a); }
    if (less > 0) { back(); commit(); toast("Part of this was added in Payments. Delete it there first."); return; }
    j.pay = j.pay.filter((p) => +p.amount > 0);
  }
  delete j.sch.rec; delete j.sch.paid;
  const got = paid({ ...j, inv: null, got: 0 });
  let won = false;
  if (j.stage < 4 && got > 0) { // an advance means the client said yes, to the option this schedule is for
    const q = schSource(view())?.q, x = q && q !== j.q && (j.more || []).includes(q) ? q.id : "", o = schOpt(j);
    if (x) makeMain(j, x);
    if (j.q) j.q.okTier ||= o && hasWork(j.q, o) ? o : okDoc(j.q).tier || "High";
    j.stage = 4; j.lost = false; info(j).next = ""; won = true;
  }
  syncPaid(j); stepBack(j); advance(j); commit();
  offerUndo(`Phase ${k + 1}: ₹${r2(P.rec[k] + diff).toLocaleString("en-IN")} received${won ? ". Project approved" : ""}`, back);
}

/** The shares of schedule s, once they add up to 100%, become the payment split of its quotation and the project's invoice. */
export function syncShares(i, s) {
  const j = db.jobs[i], sp = s.pay;
  if (!sp || r2(sp.reduce((a, b) => a + b, 0)) !== 100 || sp.some((v) => !(v > 0))) return false;
  freeze(i);
  const view = schView(j, s), own = schSource({ ...schView(j, j.sch), inv: null })?.q, q = schSource({ ...view, inv: null })?.q;
  if (view.schAlt && (!q || q === own)) return false; // options inside one quotation share its split, which the schedule in use sets
  new Set(view.schAlt ? [q] : [j.inv, q]).forEach((d) => d && setDocSplit(d, sp));
  if (j.inv && !view.schAlt) syncPaid(j);
  return true;
}

/** The last step that can be taken back, or null: { label, run }. Money is taken back by deleting its payment. */
export function stageBack(i) {
  const j = db.jobs[i];
  const step = (to, extra) => { freeze(i); const back = moneySnap(j); j.stage = to; extra?.(); commit(); offerUndo("Moved back one step", back); };
  if (j.stage >= 7) return { label: "Undo handover", run: () => step(6) };
  if (j.stage == 4 && j.q) return { label: "Undo approval", run: () => {
    if (j.inv) { toast("This project has an invoice. Cancel the invoice first."); return; }
    if (paid(j) > 0) { toast("Money is recorded on this project. Take the payments back first."); return; }
    step(3, () => { j.proj = true; delete j.got; delete j.q.okTier; });
  } };
  return null;
}
/** The client changed their mind: another option of an approved quotation becomes the approved one. An invoice already made is not touched. */
export function changeOk(i, x, t) {
  const j = db.jobs[i], q = quoteAt(j, x), was = okDoc(q).tier || "High", a = calc(okDoc(q)).t, b = calc(tierDoc(q, t)).t;
  if (t == was || !hasWork(q, t)) return;
  ask({ title: `Change the approved option to ${tierName(t)}?`, yes: `Yes, ${tierName(t)} is approved`,
    text: [`${tierName(was)} was ${rs(a)}. ${tierName(t)} is ${rs(b)}.`, ...(inInvoice(j, x) ? ["The invoice stays as it is. To change it too, open the invoice and press Reload items from quotation."] : !x ? ["The project value and the amount to collect follow the new option."] : []), "If the client can see this quotation, press Share update afterwards."],
    onYes: () => {
      if (!x) freeze(i);
      const back = moneySnap(j), raw = q.okTier, typed = j.setValue;
      q.okTier = t;
      if (!x && !j.inv) { delete j.setValue; if (j.stage < 7) { stepBack(j); advance(j); } }
      const un = log("Changed", "approved option of " + q.no, { p: titleOf(j), x: `${tierName(was)} to ${tierName(t)}, ${rs(b)}` });
      commit(); offerUndo(`${tierName(t)} is approved now`, () => { back(); if (raw) q.okTier = raw; else delete q.okTier; if (typed) j.setValue = typed; un(); });
    } });
}
/** Takes the tick away again: a further quotation goes back to Sent, the main one one step back (see stageBack). */
export function unapprove(i, x) {
  const j = db.jobs[i], q = quoteAt(j, x);
  if (!x) { const b = stageBack(i); if (b?.label == "Undo approval") b.run(); else toast("Money is recorded on this project, so it stays approved. Take the payments back first."); return; }
  if (inInvoice(j, x)) { toast("This quotation is in the invoice, so it stays approved."); return; }
  const ok = q.okTier; q.st = "Sent"; delete q.okTier; commit(); offerUndo("Approval removed", () => { q.st = "Approved"; if (ok) q.okTier = ok; });
}
/** After money is taken back: the project's stage goes back to what the received total still covers. */
function stepBack(j) {
  const V = invView(j), t = totals(V).t, s = jobSplit(V), n = s.length, got = paid(V), covers = (x) => got >= (t * s.slice(0, x).reduce((a, b) => a + b, 0)) / 100 - 0.5;
  if (j.stage < 4 || !(t > 0) || covers(n)) return;
  j.stage = Math.min(j.stage, n > 2 && covers(n - 1) ? 6 : n > 1 && covers(1) ? 5 : 4);
}
export function removePayment(i, k) {
  const j = db.jobs[i];
  if (lockd(j.pay[k]?.date)) { toast(lockMsg()); return; }
  const stage = j.stage, [x] = j.pay.splice(k, 1); if (!j.pay.length) { j.got = 0; [j.inv, ...(j.invs || [])].forEach((v) => { if (v) v.received = 0; }); } syncPaid(j); stepBack(j);
  const un = log("Deleted", (x.refund ? "refund " : "payment ") + rs(Math.abs(yv(x))), { p: titleOf(j), x: [longDay(x.date), x.mode, x.note].filter(Boolean).join(", "), r: { k: "pay", job: j.id, d: x } });
  commit();
  offerUndo(x.refund ? "Refund deleted" : "Payment deleted", () => { j.pay.splice(Math.min(k, j.pay.length), 0, x); syncPaid(j); j.stage = stage; un(); });
}
export function toInvoice(i) {
  const j = db.jobs[i];
  if (j.inv) { openI(i); return; }
  if (!j.q || !(calc(okDoc(j.q)).t > 0)) { toast("Add items first"); return; }
  const q = okDoc(j.q), t = q.tier || "High";
  ready(q, "Convert", () => {
    if (j.stage >= 4) { convert(i); return; }
    ask({ title: `Make the final invoice for ${rs(calc(q).t)}?`, text: `This marks the ${j.q.alt ? tierName(t) + " option" : "quotation"} as approved by the client and the lead as won. You can still edit the invoice and put in add-ons later.`, yes: "Yes, make the invoice",
      onYes: () => { j.stage = 4; j.lost = false; j.q.okTier = t; info(j).next = ""; convert(i); } });
  });
}

/* ---------- refunds, credit notes and write-offs ---------- */
export function newRefund(i, n = "") {
  const j = invView(db.jobs[i], n), max = r2(paid(j));
  openForm("Record a refund", <>
    <p className="m">{titleOf(j)}{n || db.jobs[i].invs?.length ? ", " + j.inv.no : ""}, {rs(max)} received</p>
    <div className="grid"><Inp n="amount" l="Amount paid back (₹)" t="number" min="1" step="any" def={overPaid(j) || ""} /><Inp n="date" l="Date" t="date" def={today()} /><Opt n="mode" l="Method" list={PAY_MODES.map((x) => [x, x])} val="Bank transfer" /></div>
    <Inp n="note" l="Reason (optional)" required={false} />
    <p className="m">If the work or the price came down, edit the invoice items too. Otherwise this money shows as due again.</p>
  </>, (d) => { addPayment(i, { ...d, amount: -d.amount, refund: true, towards: "Refund", inv: n }); log("Refunded", rs(+d.amount), { p: titleOf(j), x: d.note }); toast("Refund saved"); },
  (d) => (!(+d.amount > 0) ? "Enter the amount." : +d.amount > max ? `It can be ${rs(max)} at most.` : dateStop(d.date)));
}
const nextCredit = () => { let n = 0; db.jobs.forEach((j) => [j.inv, ...(j.invs || []), ...(j.voids || [])].forEach((v) => (v?.credits || []).forEach((c) => { const k = +String(c.no || "").replace(/\D/g, ""); if (k > n) n = k; }))); return "LS-CN-" + (n + 1); };
/** kind "credit": a numbered credit note. "off": the client will not pay this part, so it is written off as a loss. */
export function newCredit(i, kind, n = "") {
  const j = invView(db.jobs[i], n), max = dueIn(j), off = kind == "off";
  if (!max) { toast("Nothing is left to pay on this invoice"); return; }
  openForm(off ? "Write off" : "Credit note", <>
    <p className="m">{j.inv.no}, {rs(max)} left to pay</p>
    <Inp n="amt" l={"Reduce by (₹)" + (j.inv.noTax ? "" : ", including GST")} t="number" min="1" step="any" /><Inp n="why" l="Reason" />
    <p className="m">{off ? "The balance is closed as a loss. No credit note is made, and the invoice stays as it is." : "Makes a credit note against this invoice. The invoice itself does not change. To correct the invoice, edit its items instead."}</p>
  </>, (d) => {
    const T = calc(j.inv), g = off || !T.t ? 0 : r2((+d.amt * T.tax.reduce((a, x) => a + x[1], 0)) / T.t);
    const c = { id: newId("c"), no: off ? "" : nextCredit(), kind, date: today(), amt: r2(+d.amt), gst: g, why: d.why.trim() };
    (j.inv.credits ||= []).unshift(c); syncPaid(db.jobs[i]);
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
    <p className="m">A scanned bill is only a photo with a name and a date, so its cost is entered here.</p>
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
  confirmDelete({ title: "Delete bill?", text: `${short(b.name || b.what || b.v || "This bill")}${+b.a > 0 ? `, ${rs(b.a)}, will be removed from the bills and the money totals.` : " will be removed from the bills."}`, yes: "Delete bill", onYes: () => {
    const n = db.bills.indexOf(b); if (n < 0) return;
    const j = db.jobs[b.job], un = log("Deleted", "bill " + (+b.a > 0 ? rs(b.a) : short(b.name || "")), { p: j ? titleOf(j) : "Office", x: [b.v, b.billNo, longDay(b.date)].filter(Boolean).join(", "), r: { k: "bill", job: j?.id, d: b } });
    db.bills.splice(n, 1); ui.billSel = {};
    offerUndo("Bill deleted", () => { db.bills.splice(Math.min(n, db.bills.length), 0, b); un(); });
  } });
}

/** The Add project page. client: name to start with. */
export const newProject = (client) => go("/projects/new" + (typeof client == "string" && client ? "?client=" + encodeURIComponent(client) : ""));
export function wonLead(i) {
  const j = db.jobs[i], win = () => { j.stage = 4; j.lost = false; info(j).next = ""; log("Won", "lead " + short(j.name), { p: titleOf(j) }); commit(); party(); toast("It is a project now"); go("/projects/" + i); };
  if (j.q && calc(okDoc(j.q)).t > 0) { ready(j.q, "Approve", () => { j.q.okTier = okDoc(j.q).tier || "High"; win(); }); return; }
  ask({ title: `Make ${short(j.name)} a client?`, text: "There is no quotation with prices yet. The project opens now, and you can add the quotation later.", yes: "Yes, make a project", onYes: win });
}

/** A project for a client's profile, ready to be filled in. */
export function addProject(c, title) {
  const place = [c.address, c.city].filter(Boolean).join(", ");
  const j = { id: newJobId(), clientId: c.id, added: today(), name: c.name, phone: c.phone || "", place, title: title || c.name, stage: 4, got: 0, lines: [], disc: 0, task: [], todo: [],
    lead: { type: "Residential", space: title || c.name, source: "Other", budget: "", next: "", need: "" } };
  db.jobs.push(j);
  return j;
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

/** A bill without a photo. i: the project it belongs to; without it, the project is asked. */
export function newBill(i) {
  openForm("Type a bill", <>
    <Inp n="name" l="Bill name" /><Inp n="date" l="Bill date" t="date" def={today()} />
    {i == null && <Opt n="job" l="Project" list={[["-1", "Office"], ...jobOpts(isProject)]} />}
    <Inp n="a" l="Amount (₹, optional)" t="number" min="0" step="any" required={false} />
    <p className="m">With an amount, the bill counts in To pay and in the costs.</p>
  </>, (d) => { db.bills.push({ job: +(i ?? d.job), name: d.name.trim(), v: "", what: "", a: r2(+d.a || 0), due: "", date: d.date, scanned: today(), paid: false }); toast("Bill added"); },
  (d) => (!d.name.trim() ? "Enter the bill name." : !d.date ? "Choose the bill date." : d.date > today() ? "The bill date is in the future." : lockd(d.date) ? lockMsg() : ""));
}

export function newTask(i) {
  const list = jobOpts(live);
  if (!list.length) { toast("Approve a quotation first"); return; }
  openForm("Add task", <>
    <Opt n="job" l="Project" list={list} val={i} /><Inp n="t" l="Task" />
    <Assignee team={db.team} />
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
    <Opt n="job" l="Client" list={db.jobs.map((j, i) => [i, `${short(j.name)} · ${titleOf(j)}`])} val={typeof pre == "number" ? pre : undefined} />
    <Inp n="title" l="Title" def="Design proposal" />
  </>, (d) => {
    const j = db.jobs[+d.job];
    db.decks.push({ job: +d.job, title: d.title, client: j.name.replace("Sample: ", ""), place: j.place, designer: "", brief: j.lead?.need || "", materials: "Plywood: BWP IS-710 or MR 303, as specified in the quotation\nLaminate and finish: as approved from samples", floor: [], rooms: [], price: true, date: today() });
    go("/designs/" + (db.decks.length - 1));
  });
}

export function newSch(pre) {
  openForm("New work schedule", <>
    <Opt n="job" l="Client" list={db.jobs.map((j, i) => [i, `${short(j.name)} · ${titleOf(j)}`])} val={pre} />
    <Inp n="start" l="Start date" t="date" def={today()} />
    <Inp n="end" l="Handover date" t="date" def={today(45)} />
  </>, (d) => {
    const i = +d.job, j = db.jobs[i];
    if (d.end < d.start) { toast("Handover date must be after the start date"); return; }
    if (j.sch) { toast("This client already has a schedule"); go("/schedule/" + i); return; }
    j.sch = { start: d.start, end: d.end, tasks: [] };
    autoPlan(j); ui.sday = ui.schOpt = null;
    go("/schedule/" + i);
  });
}

export function openSch(i) {
  if (!db.jobs[i].sch) { newSch(i); return; }
  ui.sday = ui.schOpt = null; go("/schedule/" + i);
}
