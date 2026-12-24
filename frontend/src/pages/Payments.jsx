// Billing › Payments: every payment a client has made, per project. Add a payment, download a receipt
// for it (e-bill) or a statement of all payments.
import { db, ui, useStore, commit } from "../store/db.js";
import { go } from "../lib/nav.js";
import { toast, saveFile } from "../lib/fx.js";
import { H2, Chip, JobTitle } from "../components/ui.jsx";
import { openForm, DeleteButton } from "../components/Sheet.jsx";
import { Inp, Opt } from "../components/formFields.jsx";
import { titleOf, totals, sum, m, r2, K, dmy, short, today, payments, jobSplit, splitNames, paid, PAY_MODES } from "../lib/core.js";
import { byClient } from "../lib/clients.js";
import { ClientGroup, dueNote } from "../components/ClientGroup.jsx";
import { addPayment, removePayment, openQ, openI } from "../store/actions.jsx";

export const BillingTabs = ({ at }) => <div className="seg">{[["/quotations", "Quotations"], ["/invoices", "Invoices"], ["/payments", "Payments"]].map(([p, t]) => <button key={p} className={at == p ? "on" : ""} onClick={() => go(p)}>{t}</button>)}</div>;

const docOf = (j) => j.inv || j.q;
const valueOf = (j) => totals(j).t;
const fileName = (s) => s.replace(/[^\p{L}\p{N} _-]/gu, "-") + ".pdf";

async function download(make, name) {
  try {
    const D = await make();
    const how = await saveFile(new Blob([await D.save()], { type: "application/pdf" }), fileName(name));
    toast(how == "saved" ? "PDF saved" : "PDF downloaded");
  } catch (e) { toast("The PDF was not made. Try again."); }
}
export const receiptPdf = (j, k) => download(async () => (await import("../lib/pdfReceipt.js")).makeReceipt(j, k), (payments(j)[k].no || "Receipt") + " " + short(docOf(j)?.client || j.name));
export const statementPdf = (j) => download(async () => (await import("../lib/pdfReceipt.js")).makeStatement(j), "Payments " + short(docOf(j)?.client || j.name));

/** "Add payment" form. Suggests the next milestone (or the balance). */
export function newPayment(i) {
  const j = db.jobs[i], t = valueOf(j), got = paid(j), s = jobSplit(j), bal = Math.max(0, r2(t - got));
  let k = 0; while (k < s.length - 1 && got >= (t * s.slice(0, k + 1).reduce((a, b) => a + b, 0)) / 100 - 0.5) k++;
  const names = splitNames(s.length);
  const next = Math.min(bal, r2((t * s.slice(0, k + 1).reduce((a, b) => a + b, 0)) / 100 - got)) || bal;
  openForm("Add payment", <>
    <p className="m">{short(docOf(j)?.client || j.name)} · {titleOf(j)}<br />Value ₹{m(t)} · received ₹{m(got)} · balance ₹{m(bal)}</p>
    <div className="grid">
      <Inp n="amount" l="Amount received (₹)" t="number" min="1" step="any" def={next > 0 ? next : ""} />
      <Inp n="date" l="Date" t="date" def={today()} />
      <Opt n="towards" l="Towards" list={[...names.map((n, x) => [n, `${n} (${s[x]}%)`]), ["Extra work", "Extra work"], ["Other", "Other"]]} val={names[k]} />
      <Opt n="mode" l="Paid by" list={PAY_MODES.map((x) => [x, x])} val="UPI" />
    </div>
    <Inp n="ref" l="Reference / UTR / cheque no (optional)" required={false} />
    <Inp n="note" l="Note (optional)" required={false} />
  </>, (d) => {
    const amount = +d.amount;
    if (!(amount > 0)) { toast("Enter the amount received"); return; }
    const e = addPayment(i, d);
    toast(`Payment ${e.no} saved`);
  });
}

function JobPayments({ j, i }) {
  const t = valueOf(j), list = payments(j), got = paid(j), bal = Math.max(0, r2(t - got)), pc = t ? Math.min(100, Math.round((got / t) * 100)) : 0;
  const open = ui.payOpen == j.id;
  return <div className="card pay-job">
    <button className="pay-head" onClick={() => { ui.payOpen = open ? "" : j.id; commit(); }} aria-expanded={open}>
      <span className="row" style={{ flexWrap: "nowrap", alignItems: "flex-start" }}><JobTitle>{titleOf(j)}</JobTitle><span className={"tag " + (bal <= 0.5 ? "Approved" : got > 0 ? "Sent" : "")}>{bal <= 0.5 ? "Paid" : got > 0 ? "Part paid" : "Unpaid"}</span></span>
      <small>{docOf(j)?.no || "No quotation yet, value from the work schedule"}</small>
      <span className="pay-bar" aria-hidden="true"><i style={{ width: pc + "%" }} /></span>
      <span className="row pay-nums"><span><small>Received</small><b>₹{m(got)}</b></span><span><small>Balance</small><b>₹{m(bal)}</b></span><span><small>Value</small><b>₹{m(t)}</b></span></span>
    </button>
    {open && <div className="pay-body">
      <p className="row"><button className="p" onClick={() => newPayment(i)}>+ Add payment</button><button onClick={() => statementPdf(j)} disabled={!list.length}>Download statement</button></p>
      {list.length ? list.map((p, k) => <div key={k} className="line pay-line">
        <span><b>₹{m(+p.amount || 0)}</b><small> {p.date ? dmy(p.date) : "Earlier"} · {p.towards || "Payment"}{p.mode ? " · " + p.mode : ""}{p.ref ? " · " + p.ref : ""}</small>{p.note && <small className="pay-note">{p.note}</small>}</span>
        <span className="pay-acts">{p.no && <button onClick={() => receiptPdf(j, k)}>Receipt</button>}<DeleteButton small onClick={() => removePayment(i, k)}>Delete</DeleteButton></span>
      </div>) : <p className="m">No payments recorded yet.</p>}
      <p className="row"><button onClick={() => (j.inv ? openI(i) : openQ(i))}>Open {j.inv ? "invoice" : "quotation"}</button></p>
    </div>}
  </div>;
}

export function PaymentList() {
  const { jobs } = useStore();
  const all = jobs.map((j, i) => ({ j, i })).filter((x) => x.j.stage >= 4 && (docOf(x.j) || valueOf(x.j) > 0 || paid(x.j) > 0));
  const f = ui.payF || "Due";
  const shown = all.filter(({ j }) => { const bal = valueOf(j) - paid(j); return f == "All" || (f == "Due" ? bal > 0.5 : bal <= 0.5); });
  const tot = all.reduce((a, { j }) => a + valueOf(j), 0), got = all.reduce((a, { j }) => a + paid(j), 0);
  // The latest payments of each client, newest first; a project's full list opens with its card.
  const recent = byClient(all.map((x) => ({ ...x, l: payments(x.j).map((p, k) => ({ p, k })).filter((y) => y.p.no) })).filter((x) => x.l.length))
    .map((g) => ({ ...g, l: g.items.flatMap((x) => x.l.map((y) => ({ ...y, j: x.j }))).sort((a, c) => (c.p.date || "").localeCompare(a.p.date || "") || c.p.no.localeCompare(a.p.no)).slice(0, 5) }));
  return <>
    <BillingTabs at="/payments" />
    <H2 style={{ marginTop: 0 }}>Payments</H2>
    <div className="pay-tiles">
      <div className="card tile"><small>Billed</small><b>{K(tot)}</b></div>
      <div className="card tile"><small>Received</small><b>{K(got)}</b></div>
      <div className="card tile"><small>Balance due</small><b>{K(Math.max(0, r2(tot - got)))}</b></div>
    </div>
    <div className="chips">{["Due", "Paid", "All"].map((x) => <Chip key={x} on={f == x} onClick={() => { ui.payF = x; commit(); }}>{x}</Chip>)}</div>
    {shown.length ? byClient(shown).map((g) => <ClientGroup key={g.id} g={g} note={dueNote(sum(g.items, ({ j }) => Math.max(0, r2(valueOf(j) - paid(j)))))}>{g.items.map(({ j, i }) => <JobPayments key={j.id || i} j={j} i={i} />)}</ClientGroup>) : <p className="m">{all.length ? "Nothing here." : "Payments show here once a quotation is approved."}</p>}
    {recent.length > 0 && <><H2>Latest payments</H2>{recent.map((g) => <ClientGroup key={g.id} g={g}><div className="card">{g.l.map(({ p, k, j }) => <div key={p.no} className="line pay-line"><span><b>₹{m(+p.amount)}</b><small>{dmy(p.date)} · {titleOf(j)}{p.towards ? " · " + p.towards : ""} · {p.no}</small></span><span className="pay-acts"><button onClick={() => receiptPdf(j, k)}>Receipt</button></span></div>)}</div></ClientGroup>)}</>}
  </>;
}
