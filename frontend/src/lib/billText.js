// The free bill reader's second half: turns the text read off a bill photo (OCR) into bill fields.
// Rules for Indian bills: GSTIN (with its check digit), CGST/SGST/IGST, day/month/year dates,
// amounts like 1,10,000.00. Pure functions, no browser needed (tested in Node).

const MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12 };
const MON = "(jan|feb|mar|apr|may|jun|jul|aug|sept?|oct|nov|dec)[a-z]*";
const pad = (n) => String(n).padStart(2, "0");

/* ---------- dates ---------- */
function ymd(y, m, d) {
  y = +y; m = +m; d = +d;
  if (y < 100) y += 2000;
  if (y < 2015 || y > 2040 || m < 1 || m > 12 || d < 1 || d > 31) return "";
  const t = new Date(Date.UTC(y, m - 1, d));
  return t.getUTCMonth() === m - 1 ? `${y}-${pad(m)}-${pad(d)}` : "";
}
/** Every date written on a line, as YYYY-MM-DD. Numbers are read day first (Indian style). */
export function datesIn(line) {
  const out = [];
  for (const m of line.matchAll(/\b(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})\b/g)) out.push(ymd(m[1], m[2], m[3]));
  for (const m of line.matchAll(/\b(\d{1,2})\s*[-/.]\s*(\d{1,2})\s*[-/.]\s*(\d{4}|\d{2})\b/g)) {
    let [d, mo] = [+m[1], +m[2]];
    if (mo > 12 && d <= 12) [d, mo] = [mo, d];
    out.push(ymd(m[3], mo, d));
  }
  for (const m of line.matchAll(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?[\\s\\-/.,]*${MON}[\\s\\-/.,']*(\\d{4}|\\d{2})\\b`, "gi"))) out.push(ymd(m[3], MONTHS[m[2].toLowerCase()], m[1]));
  for (const m of line.matchAll(new RegExp(`\\b${MON}\\s+(\\d{1,2})(?:st|nd|rd|th)?,?\\s+(\\d{4})\\b`, "gi"))) out.push(ymd(m[3], MONTHS[m[1].toLowerCase()], m[2]));
  return out.filter(Boolean);
}
const DATE_TEXT = new RegExp(`\\b\\d{1,4}\\s*[-/.]\\s*\\d{1,2}\\s*[-/.]\\s*\\d{2,4}\\b|\\b\\d{1,2}(?:st|nd|rd|th)?[\\s\\-/.,]*${MON}[\\s\\-/.,']*\\d{2,4}\\b`, "gi");

/* ---------- GSTIN ---------- */
const CH = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";
export function gstinValid(g) {
  if (!/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(g)) return false;
  let sum = 0;
  for (let i = 0; i < 14; i++) { const p = CH.indexOf(g[i]) * (i % 2 ? 2 : 1); sum += Math.floor(p / 36) + (p % 36); }
  return CH[(36 - (sum % 36)) % 36] === g[14];
}
const TO_DIGIT = { O: "0", D: "0", Q: "0", I: "1", L: "1", T: "1", Z: "2", S: "5", B: "8", G: "6" };
const TO_LETTER = { 0: "O", 1: "I", 2: "Z", 5: "S", 8: "B", 6: "G", 4: "A" };
/** Repairs the usual OCR mix-ups (O/0, I/1, S/5, B/8, Z/2) using where digits and letters must be. */
function fixGstin(t) {
  const shape = "DDLLLLLDDDDLAZA";
  let s = "";
  for (let i = 0; i < 15; i++) {
    const c = t[i], k = shape[i];
    s += k === "D" ? TO_DIGIT[c] || c : k === "L" ? TO_LETTER[c] || c : k === "Z" ? (c === "2" ? "Z" : c) : c;
  }
  return s;
}
const BUYER = /bill(ed)?\s*to|buyer|customer|consignee|ship(ped)?\s*to|recipient|party|purchaser|client/i;
function findGstins(lines) {
  const found = [];
  lines.forEach((line, i) => {
    const up = line.toUpperCase().replace(/GSTIN|GST\s*NO|GST\s*NUMBER|GST/g, " ").replace(/(?<=[A-Z0-9])[\]|!](?=\s?[A-Z0-9])/g, "1");
    // 15 characters, sometimes broken by a stray space
    const joined = up.replace(/[^A-Z0-9 ]/g, " ");
    const add = (g, repaired) => { if (!found.some((f) => f.g === g)) found.push({ g, i, repaired, buyer: BUYER.test(line) || (i > 0 && BUYER.test(lines[i - 1])) }); };
    for (const m of joined.matchAll(/(?=([A-Z0-9](?: ?[A-Z0-9]){14}))/g)) {
      const raw = m[1].replace(/ /g, "");
      if (raw.length !== 15 || !/\d/.test(raw.slice(0, 2))) continue;
      const g = fixGstin(raw);
      if (gstinValid(g)) add(g, false);
    }
    // One extra character read in ("...B17Z4" for "...B1Z4"): the check digit tells which one.
    if (!found.some((f) => f.i === i)) for (const m of joined.matchAll(/(?=(\d{2}[A-Z0-9]{14}))/g)) {
      for (let k = 2; k < 16; k++) { const g = fixGstin(m[1].slice(0, k) + m[1].slice(k + 1)); if (gstinValid(g)) { add(g, true); break; } }
    }
  });
  return found;
}

/* ---------- amounts ---------- */
function toNumber(t) {
  t = t.replace(/,/g, "");
  const parts = t.split(".");
  if (parts.length > 2) t = parts.slice(0, -1).join("") + "." + parts[parts.length - 1]; // 11.210.00 -> 11210.00
  else if (parts.length === 2 && parts[1].length === 3) t = parts.join(""); // 11.210 -> 11210 (a comma read as a dot)
  const n = Number(t);
  return Number.isFinite(n) ? n : NaN;
}
/** Money amounts on a line (left to right), skipping dates, GSTINs, percentages, phone numbers and quantities like "x 4". */
export function amountsIn(line) {
  const clean = line
    .replace(DATE_TEXT, " ")
    .replace(/\b[0-9A-Z]{15}\b/g, " ")
    .replace(/\d+(?:\.\d+)?\s*%/g, " ")
    .replace(/(?:^|\s)[x×*@]\s*\d+(?:\.\d+)?(?![\d,.])/gi, " ")
    .replace(/\b\d+(?:\.\d+)?\s*(?:nos?|pcs?|pieces?|sq\.?\s*ft|sqft|kgs?|mtrs?|m|ltrs?|bags?|units?|qty|sheets?)\b/gi, " ");
  const out = [];
  for (const m of clean.matchAll(/\d[\d,.]*\d|\d/g)) {
    const digits = m[0].replace(/\D/g, "");
    if (digits.length >= 10) continue; // phone or account number
    const n = toNumber(m[0]);
    if (Number.isFinite(n) && n > 0 && n < 1e8) out.push(Math.round(n * 100) / 100);
  }
  return out;
}
const lastAmount = (lines, i) => {
  const a = amountsIn(lines[i]);
  if (a.length) return a[a.length - 1];
  const b = lines[i + 1] && !/[a-z]{3}/i.test(lines[i + 1]) ? amountsIn(lines[i + 1]) : []; // label and amount on separate lines
  return b.length ? b[b.length - 1] : 0;
};

/* ---------- the whole bill ---------- */
const TOTAL = [
  /grand\s*total|net\s*(amount|payable|total|value)|amount\s*payable|total\s*payable|invoice\s*(total|value|amount)|bill\s*amount|total\s*amount\s*(after|incl)/i,
  /total\s*amount|total\s*(rs|inr|₹)|balance\s*due/i,
  /\btotal\b/i,
];
const NOT_TOTAL = /sub\s*-?\s*total|total\s*(qty|quantity|items?|nos|pcs)|taxable|total\s*(tax|gst|cgst|sgst|igst)|tax\s*amount|before\s*tax|in\s*words|rupees\s+\w+\s+only/i;
const SUBTOTAL = /sub\s*-?\s*total|taxable\s*(value|amount|amt)?|total\s*before\s*tax|amount\s*before\s*tax|gross\s*(amount|total)|total\s*value\s*of\s*goods/i;
const TAX_TOTAL = /total\s*(tax|gst)(?!\s*in)|gst\s*amount|tax\s*amount|total\s*tax\s*amount/i;
const NOT_VENDOR = /tax\s*invoice|invoice|bill\s*of\s*supply|cash\s*memo|cash\s*bill|estimate|quotation|receipt|original|duplicate|triplicate|gstin|gst|phone|ph\s*[:.]|mob|tel|email|e-mail|@|www\.|\.com|address|\bto\b|bill\s*to|date|state|code|pin|road|street|nagar|chennai|bangalore|bengaluru|mumbai|delhi|hyderabad|kochi|india|^\W*\d/i;
const COMPANY = /traders|trading|enterprises?|hardwares?|stores?|agenc(y|ies)|pvt|private|ltd|limited|llp|&\s*co\b|industries|company|corporation|mart|centre|center|suppliers?|electricals?|electronics|paints?|glass|plywoods?|ply\b|steels?|timbers?|marbles?|granites?|tiles|sanitary|interiors?|furnitures?|lightings?|decor|associates|solutions|depot|emporium|works|sons\b|brothers|bros\b/i;
const NOT_ITEM = /road|street|nagar|lane|main|cross|floor|building|chennai|bangalore|bengaluru|mumbai|delhi|hyderabad|kochi|\b\d{6}\b|\bnet\b|amount|payable|round|total|tax|gst|cgst|sgst|igst|round|invoice|bill\s*no|date|gstin|phone|mob|email|bank|ifsc|a\/c|account|signature|authori[sz]ed|thank|terms|rupees|amount\s*in\s*words|discount|balance|paid|cash|upi|description|particulars|hsn|qty|rate|amount$/i;

/** Removes OCR junk around a name: stray symbols, and lone letters before it ("2 ) Chai Sutta" -> "Chai Sutta"). */
function cleanName(l) {
  const w = l.replace(/[^A-Za-z0-9&().,'\- ]/g, " ").replace(/\s+/g, " ").trim().split(" ");
  while (w.length > 1 && (!/[A-Za-z]{2}/.test(w[0]) || (/^[a-z]{1,2}$/.test(w[0]) && /^[A-Z]/.test(w[1] || "")))) w.shift();
  return w.join(" ").replace(/^[^A-Za-z0-9]+|[^A-Za-z0-9.)]+$/g, "").replace(/\)$/, (m) => (/\(/.test(w.join(" ")) ? m : ""));
}
/** The name part of an item line: number columns dropped, kept only if it is made of real words. */
function itemName(l, strong = false) {
  const words = cleanName(l).split(" ");
  while (words.length && !/^\d+(\.\d+)?[x×]\d+/i.test(words[words.length - 1]) && /^([\d,.₹%/@x×*\-]+|rs\.?|inr|nos?\.?|pcs?\.?|kgs?|sqft|mtrs?)$/i.test(words[words.length - 1])) words.pop();
  const name = words.join(" ").replace(/^[\d.)\-\s]+/, "").replace(/[.,\-\s]+$/, "").trim();
  const toks = name.split(" ").filter(Boolean);
  const real = toks.filter((t) => /[a-z]/i.test(t) && /[aeiouy]/i.test(t) && t.replace(/[^a-z]/gi, "").length >= 3);
  const word = toks.some((t) => /^[A-Za-z][a-z]{3,}/.test(t) || /^[A-Z]{4,}$/.test(t));
  // Junk from a dotted line ("A VA EAP IIE SE") has no real word; short names ("MCB 32A") need a priced line.
  if (!word && !(strong && /[A-Za-z]{2,}/.test(name) && toks.length <= 4)) return "";
  return name;
}

/** Two readings of the same bill (different page modes) -> one: the first wins, the second fills gaps. */
export function mergeBills(a, b) {
  const adds = (x) => x.total && x.subtotal && Math.abs(x.subtotal + x.gst - x.total) <= Math.max(2, x.total * 0.002);
  const r = { ...a };
  if (!adds(a) && adds(b)) Object.assign(r, { subtotal: b.subtotal, gst: b.gst, total: b.total }); // the reading whose numbers add up
  for (const k of ["vendor", "billNo", "date", "due", "gstin"]) if (!r[k] && b[k]) r[k] = b[k];
  for (const k of ["subtotal", "gst", "total"]) if (!r[k] && b[k]) r[k] = b[k];
  if ((b.what || "").split(", ").length > (r.what || "").split(", ").filter(Boolean).length) r.what = b.what;
  r.unsure = [...new Set([...(a.unsure || []).filter((k) => !r[k] || k === "what" || k === "vendor"), ...(r.what ? ["what"] : [])])];
  r.isBill = a.isBill || b.isBill;
  return r;
}

/** Text read off a bill -> { vendor, billNo, date, due, subtotal, gst, total, gstin, what, unsure[], isBill } */
export function parseBill(text) {
  const lines = String(text || "").split(/\r?\n/).map((l) => l.replace(/[|]/g, " ").replace(/\s+/g, " ").trim()).filter((l) => l.length > 1);
  const r = { vendor: "", billNo: "", date: "", due: "", subtotal: 0, gst: 0, total: 0, gstin: "", what: "", unsure: [], isBill: true };

  // GSTIN: the seller's is the first one that is not next to "Bill to / Buyer".
  const gs = findGstins(lines);
  const seller = gs.find((g) => !g.buyer); // never the buyer's (LSPACE's) own GSTIN
  if (seller) r.gstin = seller.g;

  // Bill number
  for (const l of lines) {
    const m = l.match(/(?:invoice|inv|bill|receipt|memo|voucher)\s*(?:n[o0aeu]|number|num|#)\s*\.?\s*[:.\-]?\s*#?\s*([A-Z0-9][A-Z0-9/\-]{0,24}(?: \d[\d/\-]*)?)/i)
      || l.match(/(?:invoice|bill)\s*#\s*([A-Z0-9][A-Z0-9/\-]{0,24})/i);
    if (m && /\d/.test(m[1]) && !/^\d{1,2}[/-]\d{1,2}[/-]\d{2,4}$/.test(m[1])) { r.billNo = m[1].replace(/[-/]+$/, ""); break; }
  }

  // Dates: the due date is on a "due / pay by" line; the bill date on a "date" line, else the first date.
  const dueLine = (l) => /due|pay(ment)?\s*by|valid\s*till|expiry/i.test(l);
  for (const l of lines) if (dueLine(l)) { const d = datesIn(l)[0]; if (d) { r.due = d; break; } }
  for (const l of lines) if (/date|dt\b|dated/i.test(l) && !dueLine(l)) { const d = datesIn(l)[0]; if (d) { r.date = d; break; } }
  if (!r.date) for (const l of lines) if (!dueLine(l)) { const d = datesIn(l)[0]; if (d) { r.date = d; break; } }

  // Total: the strongest "total" label wins; among equals, the largest amount.
  for (const re of TOTAL) {
    const vals = [];
    lines.forEach((l, i) => { if (re.test(l) && !NOT_TOTAL.test(l)) { const v = lastAmount(lines, i); if (v) vals.push(v); } });
    if (vals.length) { r.total = Math.max(...vals); break; }
  }
  // Subtotal / taxable value
  lines.forEach((l, i) => { if (!r.subtotal && SUBTOTAL.test(l) && !/total\s*tax/i.test(l)) r.subtotal = lastAmount(lines, i); });

  // GST: a "total tax" line, else CGST + SGST (+UTGST), else IGST, else a plain "GST" line.
  lines.forEach((l, i) => { if (!r.gst && TAX_TOTAL.test(l)) r.gst = lastAmount(lines, i); });
  if (!r.gst) {
    const part = (re) => { let s = 0; const seen = new Set(); lines.forEach((l, i) => { if (re.test(l) && !/total|taxable/i.test(l)) { const v = lastAmount(lines, i); if (v && !seen.has(v + ":" + l)) { seen.add(v + ":" + l); s += v; } } }); return s; };
    const c = part(/\bc\s*gst\b/i), s = part(/\b(s|ut)\s*gst\b/i), ig = part(/\bi\s*gst\b/i);
    r.gst = c || s ? Math.round((c + s) * 100) / 100 : ig;
    if (!r.gst) lines.forEach((l, i) => { if (!r.gst && /\bgst\b(?!\s*(in|no|number|:?\s*[0-9]{2}[A-Z]))/i.test(l) && !/gstin/i.test(l)) r.gst = lastAmount(lines, i); });
  }

  // Make the three numbers agree.
  const near = (a, b) => Math.abs(a - b) <= Math.max(2, b * 0.002);
  const unsure = new Set();
  if (r.total && r.gst >= r.total) { r.gst = 0; unsure.add("gst"); }
  if (r.total && r.subtotal > r.total) { r.subtotal = 0; unsure.add("subtotal"); }
  if (r.total && r.gst && !r.subtotal) {
    const want = r.total - r.gst, printed = lines.flatMap(amountsIn).filter((v) => Math.abs(v - want) <= 1).sort((a, b) => Math.abs(a - want) - Math.abs(b - want));
    r.subtotal = printed.length ? printed[0] : Math.round(want * 100) / 100; // e.g. 298.30 + 14.92 GST, rounded off to 313
  }
  else if (r.total && r.subtotal && !r.gst && r.total > r.subtotal) r.gst = Math.round((r.total - r.subtotal) * 100) / 100;
  else if (r.total && !r.gst && !r.subtotal) r.subtotal = r.total; // no tax on the bill (bill of supply, cash bill)
  else if (!r.total && r.subtotal) { r.total = Math.round((r.subtotal + r.gst) * 100) / 100; unsure.add("total"); }
  if (r.total && r.subtotal && r.gst && !near(r.subtotal + r.gst, r.total)) {
    // The total is the most clearly printed figure: when only part of the tax was read (CGST without SGST), trust it.
    if (r.total > r.subtotal && r.total - r.subtotal < r.subtotal) r.gst = Math.round((r.total - r.subtotal) * 100) / 100;
    unsure.add("gst");
  }

  // Vendor: near the top, looks like a business name.
  let best = null;
  lines.slice(0, 8).map(cleanName).forEach((l, i) => {
    const letters = (l.match(/[a-z]/gi) || []).length;
    if (l.length < 3 || l.length > 60 || letters / l.length < 0.6 || NOT_VENDOR.test(l) && !COMPANY.test(l)) return;
    if (/invoice|gstin|bill\s*to|phone|date/i.test(l)) return;
    const score = (COMPANY.test(l) ? 4 : 0) + (l === l.toUpperCase() ? 2 : 0) + (8 - i) * 0.5;
    if (!best || score > best.score) best = { l, score, company: COMPANY.test(l) };
  });
  if (best) r.vendor = cleanName(best.l);
  if (!best || !best.company) unsure.add("vendor");

  // What was bought: words from the item lines (lines with a name and an amount).
  // Items come after the table heading (Description / Particulars / Item) and stop at the totals.
  const head = lines.findIndex((l) => /description|particulars|\bit[e3]m|product|\bqty\b/i.test(l));
  const tail = lines.findIndex((l, i) => i > head && (SUBTOTAL.test(l) || TOTAL.some((re) => re.test(l)) || /\b[cs]\s*gst\b|igst/i.test(l)));
  const body = lines.slice(head + 1, tail > head ? tail : undefined);
  const items = [];
  body.forEach((l, i) => {
    if (items.length >= 3 || NOT_ITEM.test(l)) return;
    const amts = amountsIn(l);
    if (!amts.length || !(amts.length >= 2 || /\d\.\d\d\b/.test(l))) return; // an item line ends in prices
    let name = itemName(l, amts.length >= 2 && /\d\.\d\d\b/.test(l));
    // a long name wrapped onto the next line ("Lotus Biscoff" / "Shake")
    const next = body[i + 1];
    if (name && next && !amountsIn(next).length && !NOT_ITEM.test(next)) { const more = itemName(next); if (more && more.split(" ").length <= 3) name += " " + more; }
    if (name && name !== r.vendor) items.push(name);
  });
  r.what = items.join(", ").slice(0, 120);

  for (const k of ["billNo", "date", "total", "gstin"]) if (!r[k]) unsure.add(k);
  if (seller && seller.repaired) unsure.add("gstin");
  if (r.what) unsure.add("what");
  r.unsure = [...unsure];
  r.isBill = !!(r.total || r.gstin || lines.some((l) => /invoice|bill|receipt|gst|total/i.test(l)));
  return r;
}
