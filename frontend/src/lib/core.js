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
/** What a project is called everywhere: its quotation's name, or the name given when it was added, or its address. */
export const titleOf = (j) => j.q?.title || j.title || j.place || short(j.name);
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

/** Quotation options, as shown on the document and as pages in the client portal. */
export const OPTS = ["High", "Mid", "Low"];
/** Every quotation of a project: the main one (j.q, which sets the project's value) and the others (j.alts). */
export const quotesOf = (j) => [j.q, ...(j.alts || [])].filter(Boolean);
export const newQuoteId = () => "q" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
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

export function newQuote(i, demo) {
  const j = db.jobs[i];
  return {
    id: newQuoteId(), shown: false, opt: "", no: "LS-QT-DRAFT-" + (i + 1), rev: 0, date: today(), expiry: today(5), state: "33", client: j.name, addr: j.place, gstin: "",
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
/** The project's value: its invoice or quotation, or else the value typed on its work schedule. */
export function totals(j) { const d = j.inv || j.q, T = d ? calc(d) : { t: 0 }; return T.t > 0 ? T : { ...T, t: +j.sch?.value || 0 }; }
/** Changes the payment split of a quotation or invoice. "Phase N - X%" wording in its terms follows:
 *  "Phase 1 - 50% | Phase 2 - 40% | …" lines are rebuilt for any number of parts, single mentions are updated. */
export function setDocSplit(q, sp) {
  q.split = [...sp];
  q.terms = String(q.terms || "")
    .replace(/Phase\s*\d+\s*[-–]\s*\d+(?:\.\d+)?%(?:\s*\|\s*Phase\s*\d+\s*[-–]\s*\d+(?:\.\d+)?%)+/g, () => sp.map((p, n) => "Phase " + (n + 1) + " - " + p + "%").join(" | "))
    .replace(/(Phase\s*(\d+)\s*[-–]\s*)\d+(?:\.\d+)?%/g, (all, pre, n) => (sp[n - 1] != null ? pre + sp[n - 1] + "%" : all));
}
export const feeLabel = (q) => "Site Management & Handling Fee " + (+q.fee || 0) + "%";
export const sumRows = (q, T) => [["Sub Total", m(T.sub)], ...(T.fee ? [[feeLabel(q), m(T.fee)]] : []), ...(T.d ? [["Discount", "-" + m(T.d)]] : []), ...(T.d || T.fee ? [["Taxable Value", m(r2(T.sub + T.fee - T.d))]] : []), ...T.tax.map((x) => [x[0] + " on " + m(x[2]), m(x[1])]), ["Grand Total", m(T.t)]];
export const sectionTotal = (s) => s.items.reduce((v, x) => v + r2(x.qty * x.rate), 0);
export const paid = (j) => {
  const l = payments(j);
  if (l.length) return r2(l.reduce((a, p) => a + (+p.amount || 0), 0));
  const s = jobSplit(j);
  return j.inv && j.inv.received != null ? j.inv.received : j.got != null ? j.got : (totals(j).t * (j.stage >= 7 ? 100 : j.stage >= 6 ? s.slice(0, -1).reduce((a, b) => a + b, 0) : j.stage >= 5 ? s[0] : 0)) / 100;
};
export const termBlocks = (t) => t.split(/\n\s*\n/).map((b) => b.split("\n").filter((l) => l.trim())).filter((b) => b.length).map((b) => (b[0].endsWith(":") ? [b[0].slice(0, -1), b.slice(1)] : ["", b]));
export const snap = (q) => JSON.parse(JSON.stringify({ ...q, history: [] }));
export const tagOf = (j) => (j.stage >= 4 ? "Approved" : j.stage == 3 ? "Sent" : "Draft");
/** Tag of one quotation: the main one follows the project, the others are sent once the client can see them. */
export const tagFor = (j, q) => (q === j.q ? tagOf(j) : q.shown ? "Sent" : "Draft");
export const invTag = (j) => { const p = paid(j), t = totals(j).t; return p >= t - 0.5 ? "Paid" : p > 0 ? "Part paid" : "Unpaid"; };
export const invoiceFrom = (i) => {
  const j = db.jobs[i];
  return { ...snap(j.q), subject: j.q.subject.replace(/proposed estimated quote/i, "Invoice"), no: "LS-INV-DRAFT-" + (i + 1), rev: 0, date: today(), expiry: today(7), notes: "Thank you for your business. Please quote the invoice number with your payment.", bank: "", received: paid(j) };
};
export function freeze(i) { const j = db.jobs[i]; if (j && j.stage >= 4 && j.got == null) j.got = paid(j); }

/* ---------- jobs, tasks, leads ---------- */
export const todo = (j) => { if (!j.todo) j.todo = TASKS.map(([t, r], i) => ({ t, who: (db.team.find((p) => p.r == r) || { n: r }).n, due: today(i * 7 + 1), done: !!(j.task || [])[i] })); return j.todo; };
/** Shown as a project on every page: won ones, and any that belong to a client (People › Clients) or have a quotation. A plain enquiry stays under Leads. */
export const isProject = (j) => j.stage >= 4 || (!j.lost && !!(j.proj || j.clientId || j.q));
export const live = (j) => j.stage >= 4 && j.stage < 7;
export const pct = (j) => (j.stage >= 7 ? 100 : j.stage < 4 ? 0 : Math.round((todo(j).filter((t) => t.done).length / Math.max(1, todo(j).length)) * 100));
export const dueIn = (j) => (j.stage >= 4 ? Math.max(0, r2(totals(j).t - paid(j))) : 0);
export const spentOn = (i) => db.bills.filter((b) => b.job == i).reduce((s, b) => s + b.a, 0);
export const info = (j) => j.lead || (j.lead = { type: "Residential", space: j.place, source: "Referral", budget: "", next: j.stage < 4 ? today(1) : "", need: "" });
export const status = (j) => (j.stage >= 4 ? "Won" : j.lost ? "Lost" : j.stage == 3 ? (j.nego ? "Negotiation" : "Quoted") : LS[j.stage]);
export const isOpen = (j) => j.stage < 4 && !j.lost;
export const wa = (p) => { const d = String(p).replace(/\D/g, ""); return d.length == 10 ? "91" + d : d; };
export const when = (d) => (!d ? "No follow-up set" : d < today() ? "Overdue since " + dmy(d) : d == today() ? "Follow up today" : "Follow up " + dmy(d));
export const jobOpts = (f) => db.jobs.map((j, i) => ({ j, i })).filter((x) => f(x.j)).map((x) => [x.i, [short(x.j.name), titleOf(x.j)].filter((t, k, l) => t && l.indexOf(t) == k).join(" · ")]);

