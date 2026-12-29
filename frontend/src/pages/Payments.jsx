// Project › Billing › Payments: every payment a client has made, per project. Add a payment, download a receipt
// for it (e-bill) or a statement of all payments.
import { db, ui, useStore, commit } from "../store/db.js";
import { go } from "../lib/nav.js";
import { toast } from "../lib/fx.js";
import { openViewer } from "../components/Viewer.jsx";
import { H2, Chip, JobTitle } from "../components/ui.jsx";
import { openForm, openSheet, closeSheet, DeleteButton } from "../components/Sheet.jsx";
import { ToProjects } from "../components/ClientGroup.jsx";
import { Inp, Opt } from "../components/formFields.jsx";
import { m, r2, rs, K, dmy, short, today, payments, jobSplit, splitNames, paid, totals, creditOf, okDoc, planRows, dueIn, titleOf, PAY_MODES, invView, invViews, payFor } from "../lib/core.js";
import { yv, nextPay, expText } from "../lib/biz.js";
import { addPayment, removePayment, newRefund, dateStop, openQ, openI } from "../store/actions.jsx";

export const BillingTabs = ({ at }) => <><ToProjects /><div className="seg">{[["/quotations", "Quotations"], ["/invoices", "Invoices"], ["/payments", "Payments"]].map(([p, t]) => <button key={p} className={at == p ? "on" : ""} onClick={() => go(p)}>{t}</button>)}</div></>;

const docOf = (j) => j.inv || okDoc(j.q);
/** What the client has to pay in all: the invoice (or approved quotation) less credit notes and write-offs. */
const valueOf = (j) => r2(totals(j).t - creditOf(j));
const fileName = (s) => s.replace(/[^\p{L}\p{N} _-]/gu, "-") + ".pdf";

/** Opens the PDF full screen, with Download on it. */
const show = (make, name) => openViewer({ title: name, name: fileName(name), load: make });
export const receiptPdf = (p0, n) => { const p = payments(p0)[n], j = invView(p0, payFor(p0, p)), k = payments(j).indexOf(p); return show(async () => (await import("../lib/pdfReceipt.js")).makeReceipt(j, k), (payments(j)[k].no || "Receipt") + " " + short(docOf(j)?.client || j.name)); };
export const statementPdf = (j) => show(async () => (await import("../lib/pdfReceipt.js")).makeStatement(j), "Payments " + short(docOf(j)?.client || j.name));

/** With several invoices on a project: asks which one, unless only one fits. then("") is the first. */
export function pickInvoice(i, title, fits, then) {
  const l = invViews(db.jobs[i]).map((v, k) => ({ v, n: k ? v.inv.id : "" })), ok = l.filter((x) => fits(x.v));
  if (l.length < 2 || ok.length == 1) { then((ok[0] || l[0]).n); return; }
  openSheet(() => <>
    <div className="row"><h2 style={{ margin: 0 }}>{title}</h2><button onClick={closeSheet}>Close</button></div>
    <div className="list card">{(ok.length ? ok : l).map(({ v, n }) => <button key={n} onClick={() => then(n)}><span>{v.inv.title || titleOf(v)}<small style={{ display: "block" }}>{v.inv.no}</small></span><small>{dueIn(v) > 0 ? rs(dueIn(v)) + " left" : "Paid"}</small></button>)}</div>
  </>, title);
}
/** "Add payment" form. Suggests the next milestone (or the balance). n: the invoice it is for, "" for the first. */
export function newPayment(i, n) {
  if (n == null) { pickInvoice(i, "Payment for which invoice?", (v) => dueIn(v) > 0.5, (x) => newPayment(i, x)); return; }
  const j = invView(db.jobs[i], n), t = valueOf(j), got = paid(j), s = jobSplit(j), bal = Math.max(0, r2(t - got));
  const rows = planRows(j), k = Math.max(0, rows.findIndex((r) => r.left > 0.5));
  const names = splitNames(s.length);
  const next = Math.min(bal, rows[k]?.left || 0) || bal;
  openForm("Add payment", <>
    <p className="m">{short(docOf(j)?.client || j.name)} · {db.jobs[i].invs?.length ? `${j.inv.title || titleOf(j)}, ${j.inv.no}` : titleOf(j)}<br />Value ₹{m(t)} · received ₹{m(got)} · balance ₹{m(bal)}</p>
    <div className="grid">
      <Inp n="amount" l="Amount received (₹)" t="number" min="1" step="any" def={next > 0 ? next : ""} />
      <Inp n="tds" l="TDS deducted by the client (₹, optional)" t="number" min="0" step="any" required={false} />
      <Inp n="date" l="Date" t="date" def={today()} />
      <Opt n="towards" l="Towards" list={[...names.map((n, x) => [n, `${n} (${s[x]}%)`]), ["Extra work", "Extra work"], ["Other", "Other"]]} val={names[k]} />
      <Opt n="mode" l="Paid by" list={PAY_MODES.map((x) => [x, x])} val="UPI" />
    </div>
    <Inp n="ref" l="Reference / UTR / cheque no (optional)" required={false} />
    <Inp n="note" l="Note (optional)" required={false} />
  </>, (d) => {
    const e = addPayment(i, { ...d, inv: n });
    toast(`Payment ${e.no} saved`);
  }, (d) => (!(+d.amount > 0) ? "Enter the amount received." : t > 0 && r2(+d.amount + (+d.tds || 0)) > bal + 0.5 ? `Only ${rs(bal)} is left to pay. For extra work, add it to the invoice first.` : dateStop(d.date)));
}

/** Every payment and refund on a project, with receipts. */
export function PayLines({ j, i }) {
  const list = payments(j);
  return list.length ? list.map((p, k) => <PayLine key={k} j={j} i={i} p={p} k={k} />) : <p className="m">No payments recorded yet.</p>;
}
const PayLine = ({ j, i, p, k }) => <div className="line pay-line">
        <span><b className={p.refund ? "bad" : ""}>₹{m(yv(p))}</b><small> {j.invs?.length ? invView(j, payFor(j, p)).inv.no + " · " : ""}{p.date ? dmy(p.date) : "Earlier"}{+p.tds ? ` · includes TDS ₹${m(+p.tds)}` : ""} · {p.towards || "Payment"}{p.mode ? " · " + p.mode : ""}{p.ref ? " · " + p.ref : ""}</small>{p.note && <small className="pay-note">{p.note}</small>}</span>
        <span className="pay-acts">{p.no && <button onClick={() => receiptPdf(j, k)}>Receipt</button>}<DeleteButton small onClick={() => removePayment(i, k)}>Delete</DeleteButton></span>
      </div>;

function JobPayments({ j, i }) {
  const t = valueOf(j), list = payments(j), got = paid(j), bal = Math.max(0, r2(t - got)), pc = t ? Math.min(100, Math.round((got / t) * 100)) : 0;
  const open = ui.payOpen == j.id;
  return <div className="card pay-job">
    <button className="pay-head" onClick={() => { ui.payOpen = open ? "" : j.id; commit(); }} aria-expanded={open}>
      <span className="row" style={{ flexWrap: "nowrap", alignItems: "flex-start" }}><JobTitle>{titleOf(j)}</JobTitle><span className={"tag " + (bal <= 0.5 ? "Approved" : got > 0 ? "Sent" : "")}>{bal <= 0.5 ? "Paid" : got > 0 ? "Part paid" : "Unpaid"}</span></span>
      <small>{short(docOf(j)?.client || j.name)} · {j.invs?.length ? j.invs.length + 1 + " invoices" : docOf(j)?.no || "No quotation yet, value from the work schedule"}{bal > 0.5 && j.inv ? " · " + expText(nextPay(j)) : ""}</small>
      <span className="pay-bar" aria-hidden="true"><i style={{ width: pc + "%" }} /></span>
      <span className="row pay-nums"><span><small>Received</small><b>₹{m(got)}</b></span><span><small>Balance</small><b>₹{m(bal)}</b></span><span><small>Value</small><b>₹{m(t)}</b></span></span>
    </button>
    {open && <div className="pay-body">
      <p className="row"><button className="p" onClick={() => newPayment(i)}>+ Add payment</button><button onClick={() => statementPdf(j)} disabled={!list.length}>Statement</button>{got > 0 && list.length > 0 && <button onClick={() => pickInvoice(i, "Refund on which invoice?", (v) => paid(v) > 0, (n) => newRefund(i, n))}>Refund</button>}</p>
      <PayLines j={j} i={i} />
      <p className="row">{j.invs?.length ? invViews(j).map((v, k) => <button key={v.inv.no + k} onClick={() => openI(i, false, k ? v.inv.id : "")}>Open {v.inv.no}</button>) : <button onClick={() => (j.inv ? openI(i) : openQ(i))}>Open {j.inv ? "invoice" : "quotation"}</button>}</p>
    </div>}
  </div>;
}

export function PaymentList() {
  const { jobs } = useStore();
  const all = jobs.map((j, i) => ({ j, i })).filter((x) => x.j.stage >= 4 && (docOf(x.j) || valueOf(x.j) > 0 || paid(x.j) > 0)).reverse();
  const f = ui.payF || "Due";
  const shown = all.filter(({ j }) => { const bal = dueIn(j); return f == "All" || (f == "Due" ? bal > 0.5 : bal <= 0.5); });
  const tot = all.reduce((a, { j }) => a + valueOf(j), 0), got = all.reduce((a, { j }) => a + paid(j), 0);
  const recent = all.flatMap(({ j, i }) => payments(j).map((p, k) => ({ p, k, j, i }))).filter((x) => x.p.no).sort((a, b) => (b.p.date || "").localeCompare(a.p.date || "")).slice(0, 5);
  return <>
    <BillingTabs at="/payments" />
    <H2 style={{ marginTop: 0 }}>Payments</H2>
    <div className="pay-tiles">
      <div className="card tile"><small>Billed</small><b>{K(tot)}</b></div>
      <div className="card tile"><small>Received</small><b>{K(got)}</b></div>
      <div className="card tile"><small>Balance due</small><b>{K(Math.max(0, r2(tot - got)))}</b></div>
    </div>
    <div className="chips">{["Due", "Paid", "All"].map((x) => <Chip key={x} on={f == x} onClick={() => { ui.payF = x; commit(); }}>{x}</Chip>)}</div>
    {shown.length ? shown.map(({ j, i }) => <JobPayments key={j.id || i} j={j} i={i} />) : <p className="m">{all.length ? "Nothing here." : "Payments show here once a quotation is approved."}</p>}
    {recent.length > 0 && <><H2>Latest payments</H2><div className="card">{recent.map(({ p, k, j }) => <div key={p.no} className="line pay-line"><span><b>₹{m(yv(p))}</b><small>{dmy(p.date)} · {short(docOf(j)?.client || j.name)} · {p.no}</small></span><span className="pay-acts"><button onClick={() => receiptPdf(j, k)}>Receipt</button></span></div>)}</div></>}
  </>;
}
