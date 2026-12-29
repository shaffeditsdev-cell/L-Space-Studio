// Business data and rules, ported unchanged from the original index.html.
import { db } from "../store/db.js";

export const STAGES = ["Lead", "Call done", "Site visit", "Quoted", "Approved", "Advance paid", "Mid payment paid", "Handed over"];

export const ITEMS = {
  "False ceiling alteration": { u: "lot", r: 10000, t: "False Ceiling alteration work for light fixing", d: "False ceiling alteration work for partition support\nDamaged 2x2 existing ceiling board replacing with new" },
  "Wooden partition": { u: "sqft", r: 800, t: "Wooden Partition with both side laminate finish include all necessary hardware", d: "Provide and install a full-height plywood partition.\nPartition framework fabricated using suitable support members for structural stability.\nBoth sides finished with approved laminate to match the interior theme.\nCut-outs and provisions for electrical points, switches or other services wherever required.\nAll necessary fixing hardware, screws, connectors and support accessories.\nExposed edges finished with matching edge band tape.\nComplete with materials, labor, fabrication, transportation and installation." },
  "Partition door": { u: "sqft", r: 950, t: "Partition door with tinted glass panel on both sides in laminate finish including all necessary door fittings", d: "Plywood partition door with laminate on both sides to match the partition design.\nDoor frame, auto closer, handle, tower bolt, door stopper and all necessary accessories.\nDoor size and opening direction as per site conditions and approved layout.\nPremium-quality hinges, screws, connectors and fixing accessories.\nExposed edges finished with matching edge band tape.\nComplete with materials, labor, fabrication, transportation and installation." },
  "Laminate replacement": { u: "sqft", r: 350, t: "Replacing of new laminate with existing laminates", d: "Removal of existing laminate from the designated surface.\nCleaning and preparation of the substrate.\nSupply and fixing of new half-white laminate of approved quality.\nProper cutting, pasting, alignment and edge finishing.\nSmooth, uniform and bubble-free finish.\nFinal cleaning and handover." },
  "Power point (8 module)": { u: "nos", r: 6500, t: "Add on power points in 8 module standard surface box", d: "Provide and lay power line with casing profile for 2 power points.\nNew 8-modular power point with 1-6A switch and 1-6A socket, 1-16A switch and 2-16A sockets - 2 nos.\nFixing, wiring, alignment and finishing of all switch and socket plates.\nTesting and commissioning of all power points and switches." },
  "Window film": { u: "sqft", r: 300, t: "Provide and Installing Window Film Stickers", d: "Cleaning and preparing the existing window glass.\nSupply of good-quality film as per approved design.\nCutting and fixing to the required glass dimensions.\nProper alignment and bubble-free application.\nUniform coverage and smooth edge finishing.\nFinal cleaning and removal of excess film." },
  "Logo sticker": { u: "sqft", r: 650, t: "Provide and install logo Eco solvent sticker on partition", d: "Cleaning and preparing the partition area.\nSupply of good-quality Eco solvent logo stickers as per approved design.\nCutting and fixing to the required dimensions.\nProper alignment and bubble-free application.\nUniform coverage and smooth edge finishing.\nFinal cleaning and removal of excess sticker material." },
};

export const TERMS = [
  ["Payment structure", ["Phase 1 - 50% advance, payable upon confirmation of the Purchase Order (PO). Covers 3D design development, production drawings, material procurement, site mobilization and commencement of work.", "Phase 2 - 40% running payment, payable upon completion of approximately 50% of the project work. Covers ongoing material procurement, labour charges, fabrication, installation and execution expenses.", "Phase 3 - 10% final payment, payable upon 90% completion and prior to handover. Final finishing, snag rectification, handover and warranty activation are completed upon receipt.", "Any delay in payment may result in delays to procurement, execution and the completion timeline."]],
  ["Project scope and changes", ["The invoice covers only the listed work.", "Any additional work will be charged separately.", "Design changes after finalization may lead to extra charges and timeline extensions."]],
  ["Material and work execution", ["Material procurement will begin only after receiving the advance payment.", "Delay due to unforeseen circumstances (such as material shortages, weather conditions or client-side delays) will not be the contractor's responsibility."]],
  ["Warranty period", ["2 years of basic maintenance.", "10 years for manufacturing defects of BWP IS-710.", "5 years for manufacturing defects of MR 303."]],
  ["Project timelines", ["Interior works: approximately 30-60 days from the PO date, subject to site conditions and material availability.", "Civil works: duration determined by the scope and extent of work.", "Signage board: fabrication and installation within 10-15 days from the PO date.", "Signage and branding design is provided by the client. Design services from our end are charged separately."]],
  ["Note", ["Changes or additional work on site will be billed on actual measurements of the extra work executed.", "Timeline for civil work, if required, will vary with scope and scale.", "Budget for scaffolding work, if required, will vary with scope and scale.", "Electrical work will be charged additionally, based on client requirements.", "If material specifications change, the quotation may be revised.", "Customization or premium lamination/material will result in an additional charge.", "The quotation is based on current market rates. If material prices increase, the additional cost will be reflected in the final quotation.", "Deep cleaning is not included. If required, it costs Rs. 5,000 for site areas up to 500 sq. ft., inclusive of labour and materials."]],
];

/** The office address printed on every quotation, invoice, receipt, statement and presentation. */
export const ADDRESS = "Royapettah, Chennai, Tamil Nadu 600086";
export const GST = 18, SPLIT = [50, 40, 10];
/** Standard SAC code for LSPACE work (interior design services). Hidden on documents unless "Show HSN/SAC" is ticked. */
export const HSN = "998391";
export const PAY_MODES = ["UPI", "Bank transfer", "Cash", "Cheque", "Card", "Other"];
/** Payment split of a quotation/invoice (Advance, Running, Final %), 50/40/10 unless changed on the document. */
export const splitOf = (q) => (q && Array.isArray(q.split) && q.split.length >= 1 ? q.split.map((v) => +v || 0) : SPLIT);
/** Names and notes for an n-part payment split (Advance … Final). */
export const splitName = (i, n) => (n == 1 ? "Full payment" : i == 0 ? "Advance" : i == n - 1 ? "Final" : n == 3 ? "Running" : "Running " + i);
export const splitNames = (n) => Array.from({ length: n }, (_, i) => splitName(i, n));

export const jobSplit = (j) => (!j ? SPLIT : j.inv || j.q ? splitOf(j.inv || j.q) : splitOf({ split: j.sch?.pay }));
/** Payments recorded on the Payments page. */
export const payments = (j) => (Array.isArray(j.pay) ? j.pay : []);
export const TASKS = [["Final drawings", "Designer"], ["Material order", "Purchase"], ["Carpentry", "Site supervisor"], ["Finishing and handover", "Site supervisor"]];
export const UNITS = ["sqft", "rft", "nos", "lot", "sqm", "job"];
export const PHASES = ["On confirmation of order", "At about 50% completion", "At 90%, before handover"];
export const splitNote = (i, n) => (n == 3 ? PHASES[i] : i == 0 ? "On confirmation of order" : i == n - 1 ? "Before handover" : "During the work");
export const LS = ["New", "Contacted", "Site visit", "Quoted", "Negotiation", "Won", "Lost"];
export const SRC = ["Referral", "Instagram", "Meta ads", "Google", "Website", "Walk-in", "Other"];

/* ---------- formatting ---------- */
export const rs = (n) => "₹" + Math.round(n).toLocaleString("en-IN");
export const m = (n) => n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const r2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;
export const K = (n) => { const a = Math.abs(n); return (n < 0 ? "-" : "") + (a >= 1e5 ? "₹" + (a / 1e5).toFixed(2) + "L" : rs(a)); };
export const today = (n = 0) => new Date(Date.now() + n * 864e5).toLocaleDateString("en-CA");
export const dmy = (s) => (s ? s.split("-").reverse().join("/") : "");
export const short = (s) => String(s).replace("Sample: ", "");
export const sum = (l, f) => l.reduce((s, x) => s + f(x), 0);
export const inRs = (v) => "₹" + v.toLocaleString("en-IN", { minimumFractionDigits: v % 1 ? 2 : 0, maximumFractionDigits: 2 });

export function words(n) {
  const a = "Zero One Two Three Four Five Six Seven Eight Nine Ten Eleven Twelve Thirteen Fourteen Fifteen Sixteen Seventeen Eighteen Nineteen".split(" "),
    b = "x x Twenty Thirty Forty Fifty Sixty Seventy Eighty Ninety".split(" ");
  const w = (n) => n < 20 ? a[n] : n < 100 ? b[(n / 10) | 0] + (n % 10 ? "-" + a[n % 10] : "") : n < 1000 ? a[(n / 100) | 0] + " Hundred" + (n % 100 ? " " + w(n % 100) : "") : [[1e7, "Crore"], [1e5, "Lakh"], [1e3, "Thousand"]].filter((u) => n >= u[0]).slice(0, 1).map((u) => w((n / u[0]) | 0) + " " + u[1] + (n % u[0] ? " " + w(n % u[0]) : ""))[0];
  const r = Math.floor(n), p = Math.round((n - r) * 100);
  return "Indian Rupee " + w(r) + (p ? " and " + w(p) + " Paise" : "") + " Only";
}

/** Measurement text ("13x7, 12x7x2") to total quantity. */
export function measure(v) {
  let s = 0;
  for (const row of v.split(/[\n,+]/)) { const p = row.trim().split(/\s*[x×*]\s*/i).map(Number); if (row.trim() && p.every((n) => n > 0)) s += p.reduce((a, b) => a * b, 1); }
  return r2(s);
}
/** Rectangles for the little measurement plan drawing. */
export function planBoxes(v) {
  const r = String(v).split(/[\n,+]/).map((t) => t.trim().split(/\s*[x×*]\s*/i).map(Number)).filter((p) => p.length > 1 && p.every((n) => n > 0));
  if (!r.length) return [];
  const k = 110 / Math.max(...r.map((p) => Math.max(p[0], p[1])));
  return r.map((p) => ({ w: p[0] * k, h: p[1] * k, label: `${p[0]}×${p[1]}${p[2] ? " ×" + p[2] : ""}` }));
}

/* ---------- quotations and invoices ---------- */
export const item = (k, qty) => { const x = db.lib[k]; return { title: x.t, desc: x.d, unit: x.u, qty, rate: x.r, gst: 18, hsn: HSN, meas: "" }; };

/** Lines of a description or of the terms, numbered: [{ n, t }]. Numbers restart after a heading (n is null), which is
 *  a line ending in ":" or one followed by a typed "1.". A number, dash or dot typed by hand is not printed twice. */
export function points(text) {
  const TYPED = /^\(?(\d{1,2})[.)](?!\d)\s*(\S.*)$/;
  const l = String(text || "").split("\n").map((t) => t.replace(/\s+/g, " ").trim().replace(/^[-–•*·]\s*/, "")).filter(Boolean).map((t) => ({ t, typed: t.match(TYPED) }));
  let n = 0;
  return l.map(({ t, typed }, k) => {
    if (typed) { n = +typed[1]; return { n, t: typed[2] }; }
    if (/:$/.test(t) || (l[k + 1]?.typed && +l[k + 1].typed[1] == 1)) { n = 0; return { n: null, t }; }
    return { n: ++n, t };
  });
}

const clientRec = (j) => (j.clientId && db.clients.find((c) => c.id === j.clientId)) || null;
export function newQuote(i, demo) {
  const j = db.jobs[i];
  return {
    no: "LS-QT-DRAFT-" + (i + 1), rev: 0, date: today(), expiry: today(5), state: "33", client: j.name, addr: j.place, gstin: "",
    phone: j.phone || clientRec(j)?.phone || "", email: clientRec(j)?.email || "", ...(j.title && j.title != j.place && (j.type || j.lead?.type) == "Commercial" ? { site: j.title } : {}),
    ...(j.title ? { title: j.title } : {}), subject: "Proposed estimated quote including all the scopes for " + (j.place || titleOf(j)),
    sections: demo ? [{ name: "Carpentry work", items: Object.keys(ITEMS).map((k, n) => item(k, [1, 172, 21, 90, 3, 120, 12][n])) }] : [{ name: "Carpentry work", items: [] }],
    discType: "%", disc: 0, fee: FEE_PCT, split: [...SPLIT], noTax: false, hideGstin: false, showHsn: false,
    notes: "We truly appreciate the opportunity to work with you and look forward to doing business together. Please review the terms and conditions on the page below.",
    terms: TERMS.map(([h, l]) => h + ":\n" + l.map((t) => "- " + t).join("\n")).join("\n\n"),
    history: [],
  };
}

export const FEE_PCT = 9, FEE_GST = 18;
export function calc(q) {
  const all = q.sections.flatMap((s) => s.items), sub = r2(all.reduce((a, x) => a + r2(x.qty * x.rate), 0));
  const d = r2(Math.min(sub, q.discType == "%" ? (sub * q.disc) / 100 : q.disc)), by = {};
  // Site Management & Handling Fee: q.fee % of the Sub Total (LSPACE standard 9%), a taxable service at 18% GST.
  const fee = r2((sub * (+q.fee || 0)) / 100);
  all.forEach((x) => (by[x.gst] = (by[x.gst] || 0) + r2(x.qty * x.rate)));
  const tax = [];
  // "Charge GST" switched off on this document: no CGST/SGST/IGST at all.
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
/** The project's value: its invoices together, the value typed on Edit project (setValue), its quotation, or else the value typed on its work schedule. */
export function totals(j) { if (j.invs?.length) return { ...totals(invView(j)), t: r2(sum(invViews(j), (v) => totals(v).t)) }; const d = j.inv || okDoc(j.q), T = d ? calc(d) : { t: 0 }; return !j.inv && +j.setValue > 0 ? { ...T, t: +j.setValue } : T.t > 0 ? T : { ...T, t: +j.sch?.value || 0 }; }
/* ---------- price options, payment plan (same code in frontend/src/lib/core.js and backend/lib/quoteMath.js) ---------- */
export const TIERS = ["High", "Mid", "Low"];
/** The name people see. "Low" is shown as Standard everywhere; saved data keeps the word Low, so older quotations and shared copies still match. */
export const tierName = (t) => (t === "Low" ? "Standard" : t);
/** Work sections of one price option. The option on screen lives in q.sections, the others in q.alt. */
export const tierWork = (q, t) => (t == (q.tier || "High") ? q.sections : (q.alt && q.alt[t]) || []) || [];
export const tierNo = (q, t) => (t == (q.tier || "High") ? q.no : (q.nos && q.nos[t]) || q.no);
export const hasWork = (q, t) => tierWork(q, t).some((s) => (s.items || []).some((x) => x.qty * x.rate > 0));
/** Each price option has its own terms. The ones on screen live in q.terms, the others in q.altTerms (missing there: never changed, so still the same). */
export const tierTerms = (q, t) => (t == (q.tier || "High") ? q.terms : q.altTerms?.[t] ?? q.terms);
export const tierDoc = (q, t) => ({ ...q, tier: t, no: tierNo(q, t), sections: tierWork(q, t), terms: tierTerms(q, t) });
/** The quotation as it counts: the option the client approved, whatever option is open on screen.
 *  With none approved, an empty option left open never hides the prices of the others. */
export const okDoc = (q) => { if (!q) return q; const cur = q.tier || "High", t = q.okTier || (hasWork(q, cur) ? cur : TIERS.find((x) => hasWork(q, x)) || cur); return t != cur ? tierDoc(q, t) : q; };
/** Credit notes and write-offs that reduce what is left to pay on the invoice. */
export const creditOf = (j) => j.invs?.length ? r2(sum(invViews(j), creditOf)) : r2(((j.inv && j.inv.credits) || []).reduce((a, c) => a + (c.void ? 0 : +c.amt || 0), 0));
/** The payment plan. A part that was fully paid keeps its amount (inv.fix), so later changes go to the parts still open.
 *  The parts always make the exact total. Money fills them in order. */
export function planRows(j) {
  j = invView(j); // with several invoices each has its own plan; the project's is the first one's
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
/** The option printed on a quotation: "" when it has only one price and nobody named it. */
export const optOf = (q) => (q && (q.opt || (q.tier && q.tier != "High") || TIERS.filter((t) => hasWork(q, t)).length > 1) ? q.tier || "High" : "");
/** Changes the payment split of a quotation or invoice. "Phase N - X%" wording in its terms follows:
 *  "Phase 1 - 50% | Phase 2 - 40% | …" lines are rebuilt for any number of parts, single mentions are updated. */
export function setDocSplit(q, sp) {
  q.split = [...sp];
  const follow = (terms) => String(terms || "")
    .replace(/Phase\s*\d+\s*[-–]\s*\d+(?:\.\d+)?%(?:\s*\|\s*Phase\s*\d+\s*[-–]\s*\d+(?:\.\d+)?%)+/g, () => sp.map((p, n) => "Phase " + (n + 1) + " - " + p + "%").join(" | "))
    .replace(/(Phase\s*(\d+)\s*[-–]\s*)\d+(?:\.\d+)?%/g, (all, pre, n) => (sp[n - 1] != null ? pre + sp[n - 1] + "%" : all));
  q.terms = follow(q.terms); // the split is the same for every option, so the terms of the others follow too
  if (q.altTerms) q.altTerms = Object.fromEntries(Object.entries(q.altTerms).map(([t, v]) => [t, follow(v)]));
}
/** Changes the terms of the option on screen only: the other options keep the words they had. */
export function setTerms(q, v) {
  const cur = q.tier || "High", was = q.terms;
  q.altTerms = Object.fromEntries(TIERS.filter((t) => t != cur).map((t) => [t, q.altTerms?.[t] ?? was]));
  q.terms = v;
}
/** The clinic, shop or site name printed big under the client, and the address below it. Until one is typed (q.site),
 *  the first line of an address of two lines or more counts as the name, unless it reads like a door number. */
export function siteOf(q) {
  if (q.site != null) return { name: q.site, addr: q.addr || "" };
  const l = String(q.addr || "").split("\n").map((t) => t.trim()).filter(Boolean);
  if (l.length < 2 || /^(\d|#|no\b|door\b|plot\b|flat\b|old\b|new\s*no\b)/i.test(l[0])) return { name: "", addr: q.addr || "" };
  return { name: l[0].replace(/\s*,\s*$/, ""), addr: l.slice(1).join("\n") };
}
export const addrText = (q) => { const s = siteOf(q); return [s.name, s.addr].filter(Boolean).join("\n"); };
export const contactText = (q) => [q.phone && "Phone " + q.phone, q.email].filter(Boolean).join("  ·  ");
/** Moves item b of section a so that it stands before item k of section to (k = its length: at the end). Returns its new index. */
export function moveItem(sections, a, b, to, k) {
  const [x] = sections[a].items.splice(b, 1); if (!x) return -1;
  const at = Math.min(sections[to].items.length, a == to && k > b ? k - 1 : k);
  sections[to].items.splice(at, 0, x); return at;
}
export function moveSection(sections, a, to) { const [s] = sections.splice(a, 1); sections.splice(to, 0, s); }
export const feeLabel = (q) => "Site Management & Handling Fee " + (+q.fee || 0) + "%";
export const sumRows = (q, T) => [["Sub Total", m(T.sub)], ...(T.fee ? [[feeLabel(q), m(T.fee)]] : []), ...(T.d ? [["Discount", "-" + m(T.d)]] : []), ...(!q.noTax ? [["Taxable Value", m(r2(T.sub + T.fee - T.d))]] : []), ...T.tax.map((x) => [x[0] + " on " + m(x[2]), m(x[1])]), ["Grand Total", m(T.t)]];
export const sectionTotal = (s) => s.items.reduce((v, x) => v + r2(x.qty * x.rate), 0);
export const paid = (j) => {
  const l = payments(j);
  if (l.length) return r2(l.reduce((a, p) => a + (+p.amount || 0) + (+p.tds || 0), 0)); // TDS the client kept back counts as paid
  if (j.only) return 0; // the project's payments are all on its other invoices
  if (j.invs?.length) return r2(sum(invViews(j), paid));
  const s = jobSplit(j);
  return j.inv && j.inv.received != null ? j.inv.received : j.got != null ? j.got : (totals(j).t * (j.stage >= 7 ? 100 : j.stage >= 6 ? s.slice(0, -1).reduce((a, b) => a + b, 0) : j.stage >= 5 ? s[0] : 0)) / 100;
};
export const termBlocks = (t) => t.split(/\n\s*\n/).map((b) => b.split("\n").filter((l) => l.trim())).filter((b) => b.length).map((b) => (b[0].endsWith(":") ? [b[0].slice(0, -1), b.slice(1)] : ["", b]));
export const snap = (q) => JSON.parse(JSON.stringify({ ...q, history: [] }));
export const tagOf = (j) => (j.stage >= 4 ? "Approved" : j.stage == 3 ? "Sent" : "Draft");
export const invTag = (j) => { const p = paid(j), t = r2(totals(j).t - creditOf(j)); return p >= t - 0.5 ? "Paid" : p > 0 ? "Part paid" : "Unpaid"; };
/** Terms without the "Phase 1 - 50%" lines: the payment plan is for tracking and is never printed on an invoice. */
export const noPhases = (t) => String(t || "").split("\n").filter((l) => !/phase\s*\d+\s*[-–]\s*\d+(\.\d+)?\s*%/i.test(l)).join("\n").replace(/Payment structure:/i, "Payment:");
/** Checks an Indian GST number, including its last check character. */
export const gstOK = (g) => {
  g = String(g || "").trim().toUpperCase();
  if (!/^\d\d[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(g)) return false;
  const A = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  let t = 0;
  for (let i = 0; i < 14; i++) { const v = A.indexOf(g[i]) * (i % 2 ? 2 : 1); t += Math.floor(v / 36) + (v % 36); }
  return A[(36 - (t % 36)) % 36] == g[14];
};
/* A project can hold further quotations in j.more, each with its own id and status (st). j.q stays the main one.
 * Each quotation gets its own invoice (inv.src: which one it came from, empty for the main one). On older invoices, further quotations
 * were added as sections marked "from"; splitInvoice in store/actions.jsx takes those out again. */
export const quotesOf = (j) => [...(j.q ? [{ q: j.q, x: "" }] : []), ...(j.more || []).map((q) => ({ q, x: q.id }))];
export const quoteTag = (j, x) => (x ? (j.more || []).find((q) => q.id == x)?.st || "Draft" : tagOf(j));
/** Quotations of the same work saved one per price option (one High, one Mid, one Low) belong together and show as one.
 *  Not joined: a different name, an option already taken, nothing in it yet, or two that are both approved or invoiced (extra work).
 *  Returns [{ l: [{ q, x, st }], slots: { High: { q, x, st } … } }]. Nothing saved is changed. */
export function quoteGroups(j) {
  const out = [], name = (q) => String(q.title || titleOf(j)).trim().toLowerCase(), won = (r) => r.st == "Approved" || inInvoice(j, r.x);
  for (const { q, x } of quotesOf(j)) {
    const r = { q, x, st: quoteTag(j, x) }, mine = TIERS.filter((t) => hasWork(q, t));
    let g = mine.length && out.find((o) => Object.keys(o.slots).length && name(o.l[0].q) == name(q) && !mine.some((t) => o.slots[t]) && !(won(r) && o.l.some(won)));
    if (!g) out.push((g = { l: [], slots: {} }));
    g.l.push(r); mine.forEach((t) => { g.slots[t] = r; });
  }
  return out;
}
export const groupOf = (j, x) => quoteGroups(j).find((g) => g.l.some((r) => r.x == x));
/** The approved or invoiced quotation that x is another price option of, if any. */
export const rivalOf = (j, x) => groupOf(j, x)?.l.find((r) => r.x != x && (r.st == "Approved" || inInvoice(j, r.x)));
/** The invoice quotation x is on: "" is the first, else its id. null: not invoiced yet. */
export const invoiceOf = (j, x) => { const on = (v) => (v.src || "") == x || v.sections.some((s) => s.from == (x || "main")); return j.inv && on(j.inv) ? "" : (j.invs || []).find(on)?.id ?? null; };
export const inInvoice = (j, x) => invoiceOf(j, x) != null;
/** Quotations that were added to invoice v, which could each have their own: "main" or an id. */
export const mergedIn = (v) => [...new Set((v?.sections || []).map((s) => s.from).filter(Boolean))].filter((f) => (f == "main" ? "" : f) != (v.src || ""));
const invNo = (i) => { const j = db.jobs[i], used = new Set([j.inv, ...(j.invs || []), ...(j.voids || [])].filter(Boolean).map((v) => v.no)), base = "LS-INV-DRAFT-" + (i + 1); let n = 2; if (!used.has(base)) return base; while (used.has(base + "-" + n)) n++; return base + "-" + n; };
export const invoiceFrom = (i, x = "") => {
  const j = db.jobs[i];
  // A copy of the approved option only: the other price options, the payment phases in the terms and the quotation's own status stay behind.
  const { tier, alt, altTerms, nos, okTier, sentTier, id, st, opt, shown, ...q } = snap(okDoc(x ? j.more.find((k) => k.id == x) : j.q));
  return { ...q, ...(x && { src: x }), terms: noPhases(q.terms), subject: String(q.subject || "").replace(/proposed estimated quote/i, "Invoice"), no: invNo(i), rev: 0, date: today(), expiry: today(7), notes: "Thank you for your business. Please quote the invoice number with your payment.", bank: "", received: paid(j) };
};
export function freeze(i) { const j = db.jobs[i]; if (j && j.stage >= 4 && j.got == null) j.got = paid(j); }

/* ---------- jobs, tasks, leads ---------- */
export const todo = (j) => { if (!j.todo) j.todo = TASKS.map(([t, r], i) => ({ t, who: (db.team.find((p) => p.r == r) || { n: r }).n, due: today(i * 7 + 1), done: !!(j.task || [])[i] })); return j.todo; };
/** Shown under Projects: won ones, and any not lost that were started as a project (proj), belong to a client or have a quotation.
 *  Those not approved yet are listed under Leads as well. */
export const isProject = (j) => j.stage >= 4 || (!j.lost && !!(j.proj || j.clientId || j.q));
export const live = (j) => j.stage >= 4 && j.stage < 7;
export const pct = (j) => (j.stage >= 7 ? 100 : j.stage < 4 ? 0 : Math.round((todo(j).filter((t) => t.done).length / Math.max(1, todo(j).length)) * 100));
export const dueIn = (j) => (j.invs?.length ? r2(sum(invViews(j), dueIn)) : j.stage >= 4 ? Math.max(0, r2(totals(j).t - creditOf(j) - paid(j))) : 0);
export const titleOf = (j) => j.title || j.q?.title || j.place || short(j.name) || "Project";
/** Everything spent on project i: its bills plus costs typed without a bill. A bill marked as "already entered" is not counted twice. */
export const spentOn = (i) => r2(db.bills.filter((b) => b.job == i && !b.cid).reduce((s, b) => s + (+b.a || 0), 0) + (db.jobs[i]?.costs || []).reduce((s, c) => s + (+c.amt || 0), 0));
export const info = (j) => j.lead || (j.lead = { type: "Residential", space: j.place, source: "Referral", budget: "", next: j.stage < 4 ? today(1) : "", need: "" });
export const status = (j) => (j.stage >= 4 ? "Won" : j.lost ? "Lost" : j.stage == 3 ? (j.nego ? "Negotiation" : "Quoted") : LS[j.stage]);
export const isOpen = (j) => j.stage < 4 && !j.lost && !j.proj;
export const wa = (p) => { const d = String(p).replace(/\D/g, ""); return d.length == 10 ? "91" + d : d; };
export const when = (d) => (!d ? "No follow-up set" : d < today() ? "Overdue since " + dmy(d) : d == today() ? "Follow up today" : "Follow up " + dmy(d));
export const jobOpts = (f) => db.jobs.map((j, i) => ({ j, i })).filter((x) => f(x.j)).map((x) => [x.i, [short(x.j.name), titleOf(x.j)].filter((t, k, l) => t && l.indexOf(t) == k).join(" · ")]);

