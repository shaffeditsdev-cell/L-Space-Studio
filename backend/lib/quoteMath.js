// Server copy of the quotation maths in frontend/src/lib/core.js (calc, paid, todo progress, schedule progress).
// Kept identical so the client portal shows the same numbers as the studio app. Change both together.
export const STAGES = ["Lead", "Call done", "Site visit", "Quoted", "Approved", "Advance paid", "Mid payment paid", "Handed over"];
export const SPLIT = [50, 40, 10];
export const r2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;

export function calc(q) {
  const all = (q.sections || []).flatMap((s) => s.items || []), sub = r2(all.reduce((a, x) => a + r2(x.qty * x.rate), 0));
  const d = r2(Math.min(sub, q.discType == "%" ? (sub * q.disc) / 100 : q.disc)), by = {};
  all.forEach((x) => (by[x.gst] = (by[x.gst] || 0) + r2(x.qty * x.rate)));
  const tax = [];
  for (const g in by) {
    if (!+g || !by[g]) continue;
    const base = r2(by[g] * (sub ? 1 - d / sub : 1));
    if (q.state == "33") { const h = r2((base * g) / 200); tax.push(["CGST " + g / 2 + "%", h, base], ["SGST " + g / 2 + "%", h, base]); }
    else tax.push(["IGST " + g + "%", r2((base * g) / 100), base]);
  }
  return { sub, d, tax, t: r2(sub - d + tax.reduce((a, x) => a + x[1], 0)) };
}
export const totals = (j) => { const d = j.inv || j.q; return d ? calc(d) : { t: 0 }; };
export const paid = (j) => j.inv && j.inv.received != null ? j.inv.received : j.got != null ? j.got : (totals(j).t * (j.stage >= 7 ? 100 : j.stage >= 6 ? 90 : j.stage >= 5 ? 50 : 0)) / 100;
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
