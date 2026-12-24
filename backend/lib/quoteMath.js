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
/** The project's value: its invoice or quotation, or else the value typed on its work schedule. */
export const totals = (j) => { const d = j.inv || j.q, T = d ? calc(d) : { t: 0 }; return T.t > 0 ? T : { ...T, t: +j.sch?.value || 0 }; };
export const paid = (j) => {
  const l = Array.isArray(j.pay) ? j.pay : [];
  if (l.length) return r2(l.reduce((a, p) => a + (+p.amount || 0), 0));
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
