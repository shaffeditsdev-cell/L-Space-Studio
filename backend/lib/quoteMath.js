// Server copy of the quotation maths in frontend/src/lib/core.js (calc, paid, todo progress, schedule progress).
// Kept identical so the client portal shows the same numbers as the studio app. Change both together.
export const STAGES = ["Lead", "Call done", "Site visit", "Quoted", "Approved", "Advance paid", "Mid payment paid", "Handed over"];
export const SPLIT = [50, 40, 10];
export const splitOf = (q) => (q && Array.isArray(q.split) && q.split.length >= 1 ? q.split.map((v) => +v || 0) : SPLIT);
/** Names and notes for an n-part payment split (Advance … Final). */
export const splitName = (i, n) => (n == 1 ? "Full payment" : i == 0 ? "Advance" : i == n - 1 ? "Final" : n == 3 ? "Running" : "Running " + i);
export const splitNames = (n) => Array.from({ length: n }, (_, i) => splitName(i, n));

export const jobSplit = (j) => (!j ? SPLIT : j.inv || j.q ? splitOf(j.inv || j.q) : splitOf({ split: j.sch?.pay }));
export const r2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;

export const FEE_PCT = 9, FEE_GST = 18;
export function calc(q) {
  const all = (q.sections || []).flatMap((s) => s.items || []), sub = r2(all.reduce((a, x) => a + r2(x.qty * x.rate), 0));
  const d = r2(Math.min(sub, q.discType == "%" ? (sub * q.disc) / 100 : q.disc)), by = {};
  // Site Management & Handling Fee: q.fee % of the Sub Total (LSPACE standard 9%), a taxable service at 18% GST.
  const fee = r2((sub * (+q.fee || 0)) / 100);
  all.forEach((x) => (by[x.gst] = (by[x.gst] || 0) + r2(x.qty * x.rate)));
  const tax = [];
  if (q.noTax) return { sub, fee, d, tax, t: r2(sub + fee - d) };
  for (const g in by) {
    if (!+g && g != FEE_GST) continue;
    const base = r2(by[g] * (sub ? 1 - d / sub : 1) + (g == FEE_GST ? fee : 0));
    if (!base) continue;
    if (q.state == "33") { const h = r2((base * g) / 200); tax.push(["CGST " + g / 2 + "%", h, base], ["SGST " + g / 2 + "%", h, base]); }
    else tax.push(["IGST " + g + "%", r2((base * g) / 100), base]);
  }
  if (fee && !(FEE_GST in by)) { const h = r2((fee * FEE_GST) / 200); tax.push(...(q.state == "33" ? [["CGST " + FEE_GST / 2 + "%", h, fee], ["SGST " + FEE_GST / 2 + "%", h, fee]] : [["IGST " + FEE_GST + "%", r2((fee * FEE_GST) / 100), fee]])); }
  return { sub, fee, d, tax, t: r2(sub + fee - d + tax.reduce((a, x) => a + x[1], 0)) };
}
/* ---------- price options, payment plan (same code in frontend/src/lib/core.js and backend/lib/quoteMath.js) ---------- */
export const TIERS = ["High", "Mid", "Low"];
/** Work sections of one price option. The option on screen lives in q.sections, the others in q.alt. */
export const tierWork = (q, t) => (t == (q.tier || "High") ? q.sections : (q.alt && q.alt[t]) || []) || [];
export const tierNo = (q, t) => (t == (q.tier || "High") ? q.no : (q.nos && q.nos[t]) || q.no);
export const hasWork = (q, t) => tierWork(q, t).some((s) => (s.items || []).some((x) => x.qty * x.rate > 0));
/** Each price option has its own terms. The ones on screen live in q.terms, the others in q.altTerms (missing there: never changed, so still the same). */
export const tierTerms = (q, t) => (t == (q.tier || "High") ? q.terms : q.altTerms?.[t] ?? q.terms);
export const tierDoc = (q, t) => ({ ...q, tier: t, no: tierNo(q, t), sections: tierWork(q, t), terms: tierTerms(q, t) });
/** The quotation as it counts: the option the client approved, whatever option is open on screen. */
export const okDoc = (q) => { if (!q) return q; const cur = q.tier || "High", t = q.okTier || (hasWork(q, cur) ? cur : TIERS.find((x) => hasWork(q, x)) || cur); return t != cur ? tierDoc(q, t) : q; };
/* A project can have several invoices: j.inv is the first, j.invs holds the others, each with its own id. A payment with
 * p.inv belongs to that further invoice; every other payment belongs to the first. (Same code in frontend/src/lib/core.js and backend/lib/quoteMath.js.) */
export const payFor = (j, p) => (p.inv && (j.invs || []).some((v) => v.id == p.inv) ? p.inv : "");
/** The project as if n ("" is the first) were its only invoice, for reading only. With one invoice it is the project itself. */
export function invView(j, n = "") {
  if (!j.invs?.length) return j;
  const v = n ? j.invs.find((x) => x.id == n) : j.inv; if (!v) return invView(j);
  const list = Array.isArray(j.pay) ? j.pay : [];
  return { ...j, inv: v, invs: undefined, pay: list.filter((p) => payFor(j, p) == n), only: list.length > 0, ...(n && { sch: undefined, got: 0 }) };
}
export const invViews = (j) => (j.invs?.length ? ["", ...j.invs.map((v) => v.id)].map((n) => invView(j, n)) : [j]);
/** Credit notes and write-offs that reduce what is left to pay on the invoice. */
export const creditOf = (j) => r2(((j.inv && j.inv.credits) || []).reduce((a, c) => a + (c.void ? 0 : +c.amt || 0), 0));
/** The payment plan. A part that was fully paid keeps its amount (inv.fix), so later changes go to the parts still open.
 *  The parts always make the exact total. Money fills them in order. */
export function planRows(j) {
  j = invView(j);
  const T = Math.max(0, r2(totals(j).t - creditOf(j))), h = jobSplit(j), fix = (j.inv && j.inv.fix) || [], G = Math.max(0, r2(paid(j)));
  let cum = 0, used = 0;
  const a = h.map((_, i) => { if (fix[i] == null) return null; cum = r2(cum + fix[i]); if (G < cum) return null; const v = Math.min(fix[i], r2(Math.max(0, T - used))); used = r2(used + v); return v; });
  const pin = a.map((v) => v != null), open = h.map((_, i) => i).filter((i) => !pin[i] && h[i] > 0), S = open.reduce((t, i) => t + h[i], 0), full = Math.abs(h.reduce((t, x) => t + x, 0) - 100) < 0.001;
  for (const i of open) a[i] = r2(full ? ((T - used) * h[i]) / S : (T * h[i]) / 100);
  const amt = a.map((v) => v ?? 0);
  if (full && amt.length) { const z = open.length ? open[open.length - 1] : amt.length - 1, d = r2(T - amt.reduce((t, v) => t + v, 0)); if (d) { amt[z] = r2(amt[z] + d); pin[z] = false; } }
  let pool = G;
  return h.map((share, i) => { const got = Math.min(pool, amt[i]), left = r2(Math.max(0, amt[i] - got)); pool = r2(pool - got); return { i, name: splitName(i, h.length), share, amt: amt[i], got: r2(got), left, lock: pin[i], state: amt[i] > 0 && left <= 0.5 ? "Paid" : got > 0 ? "Part paid" : "To pay" }; });
}
/** The project's value: its invoice or quotation, or else the value typed on its work schedule. */
export const totals = (j) => { const d = j.inv || okDoc(j.q), T = d ? calc(d) : { t: 0 }; return !j.inv && +j.setValue > 0 ? { ...T, t: +j.setValue } : T.t > 0 ? T : { ...T, t: +j.sch?.value || 0 }; };
export const paid = (j) => {
  const l = Array.isArray(j.pay) ? j.pay : [];
  if (l.length) return r2(l.reduce((a, p) => a + (+p.amount || 0) + (+p.tds || 0), 0)); // TDS the client kept back counts as paid
  if (j.only) return 0; // the project's payments are all on its other invoices
  const s = jobSplit(j);
  return j.inv && j.inv.received != null ? j.inv.received : j.got != null ? j.got : (totals(j).t * (j.stage >= 7 ? 100 : j.stage >= 6 ? s.slice(0, -1).reduce((a, b) => a + b, 0) : j.stage >= 5 ? s[0] : 0)) / 100;
};
export const pct = (j) => { const l = j.todo || []; return j.stage >= 7 ? 100 : j.stage < 4 ? 0 : Math.round((l.filter((t) => t.done).length / Math.max(1, l.length)) * 100); };

const DAY = 864e5, dnum = (s) => Math.round(Date.parse(s + "T00:00:00Z") / DAY);
export function overall(s) {
  const l = s.tasks || [];
  if (s.mode == "own" && s.own != null) return s.own;
  if (!l.length) return 0;
  let w = 0, d = 0;
  for (const t of l) { const n = s.mode == "days" ? dnum(t.to) - dnum(t.from) + 1 : 1; w += n; d += n * t.done; }
  return Math.floor(d / w);
}
