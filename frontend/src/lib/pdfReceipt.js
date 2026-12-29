// Payment receipt (one payment) and payment statement (all payments of a project) as PDF,
// in the same look as the quotation/invoice PDF (lib/pdfQuote.js).
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { addrText, ADDRESS, totals, m, r2, dmy, words, payments, okDoc, creditOf, invViews } from "./core.js";
import { getLogoBytes } from "./fx.js";
import ubuntuUrl from "../assets/fonts/Ubuntu-Regular.ttf?url";
import ubuntuBoldUrl from "../assets/fonts/Ubuntu-Bold.ttf?url";

async function setup() {
  const D = await PDFDocument.create(), F = await D.embedFont(StandardFonts.Helvetica), B = await D.embedFont(StandardFonts.HelveticaBold), img = await D.embedPng(await getLogoBytes());
  const hex = (h) => rgb(...[1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255));
  const c = { pink: hex("#ee3482"), ink: hex("#1e2424"), mute: hex("#626666"), hair: hex("#e2e3e3"), blush: hex("#fdebf3"), white: rgb(1, 1, 1) };
  const L = 48, R = 547;
  const clean = (s) => String(s ?? "").replace(/₹/g, "Rs. ").replace(/[–—]/g, "-").replace(/[’‘]/g, "'").replace(/[“”]/g, '"').replace(/[^\x20-\x7E\xA0-\xFF]/g, "");
  const o = { D, F, B, img, c, L, R, P: null, y: 0 };
  o.text = (s, x, yy, t = {}) => { s = clean(s); const f = t.b ? B : F, z = t.z || 9; o.P.drawText(s, { x: t.right ? x - f.widthOfTextAtSize(s, z) : x, y: yy, size: z, font: f, color: t.c || c.ink }); };
  o.wrap = (s, w, z = 9, f = F) => { const out = []; for (const p of String(s ?? "").split("\n").map(clean)) { let l = ""; for (const word of p.split(" ")) { const t = l ? l + " " + word : word; if (f.widthOfTextAtSize(t, z) > w && l) { out.push(l); l = word; } else l = t; } out.push(l); } return out; };
  o.box = (x, yy, w, h, col) => o.P.drawRectangle({ x, y: yy, width: w, height: h, color: col });
  o.rule = (yy, col = c.hair, t = 0.7) => o.P.drawLine({ start: { x: L, y: yy }, end: { x: R, y: yy }, color: col, thickness: t });
  o.label = (s, x, yy) => o.text(s, x, yy, { z: 7.5, c: c.mute });
  o.page = () => { o.P = D.addPage([595, 842]); o.box(0, 0, 10, 842, c.pink); o.rule(46); o.text("LSPACE  /  Interior design & construction", L, 32, { c: c.mute, z: 7.5 }); o.text("www.lspace.in  ·  7550221993  ·  " + D.getPageCount(), R, 32, { c: c.mute, z: 7.5, right: 1 }); o.y = 794; };
  o.need = (h) => { if (o.y - h < 60) o.page(); };
  o.head = (q, title) => {
    o.page();
    o.P.drawImage(img, { x: L - 4, y: 724, width: 80, height: (80 * img.height) / img.width });
    [ADDRESS, "+91 7550221993", "enquiries.lspace@gmail.com", ...(q.hideGstin ? [] : ["GSTIN 33AAJFL6780H1Z2"])].forEach((s, i) => o.text(s, R, 790 - i * 12, { right: 1, c: c.mute, z: 8.5 }));
    o.text(title, L, 684, { z: 34, b: 1, c: rgb(0, 0, 0) }); o.text(".", L + B.widthOfTextAtSize(title, 34), 684, { z: 34, b: 1, c: c.pink });
  };
  o.client = (q, yTop) => {
    o.label("Received from", L, yTop); let y = yTop - 16;
    o.text(q.client, L, y, { b: 1, z: 12 }); y -= 15;
    for (const l of o.wrap(addrText(q) + (q.gstin && !q.hideGstin ? "\nGSTIN " + q.gstin : ""), 290, 9)) { o.text(l, L, y, { c: c.mute }); y -= 12; }
    return y;
  };
  return o;
}

const amtOf = (p) => r2((+p.amount || 0) + (+p.tds || 0)); // TDS kept back by the client counts as paid
const docOf = (j) => j.inv || okDoc(j.q) || { client: j.name || "", addr: j.place || "", gstin: "", no: "" };
const refOf = (j) => { const q = docOf(j); return q.no ? (j.inv ? "Invoice " : "Quotation ") + q.no + (q.rev ? " R" + q.rev : "") : ""; };

/** Receipt for payment k of project j. */
export async function makeReceipt(j, k) {
  const o = await setup(), { L, R, c } = o, q = docOf(j), list = payments(j), p = list[k];
  const T = totals(j);
  const upto = r2(list.slice(0, k + 1).reduce((a, x) => a + amtOf(x), 0));
  o.head(q, "Payment receipt");
  [["Receipt no", p.no || "-"], ["Date", dmy(p.date) || "-"], ["Mode", p.mode || "-"], ["Against", refOf(j) || "-"]].forEach(([a, b], i) => { const x = [L, 190, 300, 400][i]; o.label(a, x, 655); o.wrap(b, [130, 100, 90, 147][i], 9.5, o.B).slice(0, 2).forEach((l, n) => o.text(l, x, 641 - n * 11, { z: 9.5, b: 1 })); });
  o.rule(620);
  o.box(360, 523, 187, 88, c.ink); o.label("Amount received", 376, 590);
  const amt = "Rs. " + m(+p.amount || 0); o.text(amt, 376, 556, { z: Math.min(20, 150 / o.B.widthOfTextAtSize(amt, 1)), b: 1, c: c.white }); o.box(376, 541, 28, 3, c.pink);
  let y = o.client(q, 600);
  y = Math.min(y, 505) - 6;
  o.text("Project: " + (q.title || j.place || ""), L, y, { z: 10 }); y -= 26;
  o.label("Amount in words", L, y); y -= 13;
  for (const l of o.wrap(words(+p.amount || 0), R - L, 9.5, o.B)) { o.text(l, L, y, { b: 1, z: 9.5 }); y -= 13; }
  y -= 14;
  const rows = [["Towards", p.towards || "-"], ...(p.ref ? [["Reference / UTR / cheque no", p.ref]] : []), ...(+p.tds ? [["TDS deducted by you", "Rs. " + m(+p.tds)]] : []), ...(p.note ? [["Note", p.note]] : []), ["Project value", "Rs. " + m(T.t)], ["Received to date (incl. this)", "Rs. " + m(upto)], ["Balance due", "Rs. " + m(Math.max(0, r2(T.t - creditOf(j) - upto)))]];
  for (const [a, b] of rows) { o.rule(y + 10); o.text(a, L, y - 4, { c: c.mute }); const lines = o.wrap(b, 260, 9.5, o.B); lines.forEach((l, n) => o.text(l, R, y - 4 - n * 12, { right: 1, b: 1, z: 9.5 })); y -= 12 * lines.length + 12; }
  o.rule(y + 10); y -= 50;
  o.text("Thank you for your payment.", L, y, { c: c.mute }); o.text("Authorised signatory, LSPACE", R, y, { right: 1, b: 1 }); y -= 30;
  o.P.drawLine({ start: { x: R - 150, y }, end: { x: R, y }, color: c.ink, thickness: 0.6 });
  o.text("This is a computer-generated receipt.", L, 70, { z: 7.5, c: c.mute });
  return o.D;
}

/** Statement of Accounts for project j: same layout as LSPACE's accounting statement
 *  ("Xpressdent Thiruvallur's Statement.pdf"): Ubuntu 9pt, account summary, running-balance table. */
export async function makeStatement(j) {
  const [{ default: fontkit }, reg, bold] = await Promise.all([
    import("@pdf-lib/fontkit"),
    fetch(ubuntuUrl).then((r) => r.arrayBuffer()),
    fetch(ubuntuBoldUrl).then((r) => r.arrayBuffer()),
  ]);
  const D = await PDFDocument.create(); D.registerFontkit(fontkit);
  const F = await D.embedFont(reg, { subset: true }), B = await D.embedFont(bold, { subset: true }), img = await D.embedPng(await getLogoBytes());
  const hex = (h) => rgb(...[1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255));
  const ink = hex("#333333"), black = rgb(0, 0, 0), white = rgb(1, 1, 1), head = hex("#3b3d39"), zebra = hex("#f6f4f4"), sumBg = hex("#e7e7e7"), hair = hex("#dcdcdc"), foot = hex("#acacac");
  const W = 595.42, H = 841.69, ASC = 0.932, LH = 13.4;
  let P;
  // Positions below are measured from the top of the page, as in the template.
  const text = (s, x, top, o = {}) => { const f = o.b ? B : F, z = o.z || 9, t = String(s ?? ""); P.drawText(t, { x: o.right ? x - f.widthOfTextAtSize(t, z) : x, y: H - top - ASC * z, size: z, font: f, color: o.c || ink }); };
  const rect = (x0, y0, x1, y1, color) => P.drawRectangle({ x: x0, y: H - y1, width: x1 - x0, height: y1 - y0, color });
  const wrap = (s, w, f = F, z = 9) => String(s ?? "").split("\n").flatMap((p) => { const out = []; let l = ""; for (const word of p.split(" ")) { const t = l ? l + " " + word : word; if (l && f.widthOfTextAtSize(t, z) > w) { out.push(l); l = word; } else l = t; } out.push(l); return out; });
  const page = () => { P = D.addPage([W, H]); rect(39.6, 791.3, 566.6, 792, foot); };
  const rs = (v) => "₹ " + m(v), rs0 = (v) => "₹" + m(v);

  const q = docOf(j), T = totals(j), list = payments(j).filter((p) => amtOf(p));
  // One line for each invoice of the project (or the approved quotation), with its own payments and credit notes.
  const bills = invViews(j).map((v) => { const d = docOf(v); return { q: d, t: totals(v).t, no: d.no ? d.no + (d.rev ? " R" + d.rev : "") : "", date: d.date || "", list: payments(v).filter((p) => amtOf(p)), credits: (v.inv?.credits || []).filter((c) => !c.void) }; });
  const billFor = (p) => bills.find((b) => b.list.includes(p)) || bills[0], docDate = bills.map((b) => b.date).filter(Boolean).sort()[0] || "";
  // Transactions in date order: the invoice (or approved quotation), then each payment. Earlier entries without a date sit on the document date.
  const tx = [...bills.map((b) => ({ date: b.date, kind: "doc", b })), ...list.map((p) => ({ date: p.date || billFor(p).date, kind: "pay", p, b: billFor(p) })), ...bills.flatMap((b) => b.credits.map((c) => ({ date: c.date, kind: "credit", c, b })))].sort((a, b) => (a.date || "").localeCompare(b.date || "") || (a.kind == "doc" ? -1 : 1));
  const start = tx.length ? tx[0].date || docDate : docDate, end = new Date().toLocaleDateString("en-CA");
  const got = r2(list.reduce((a, p) => a + amtOf(p), 0)), due = r2(T.t - creditOf(j) - got);

  page();
  const lh = (img.height / img.width) * 180, lw = lh > 180 ? (180 * img.width) / img.height : 180;
  P.drawImage(img, { x: 46, y: H - 56 - Math.min(180, lh), width: lw, height: Math.min(180, lh) });
  [["LSPACE", 1], [ADDRESS], ["India"], ["+91 7550221993"], ["enquiries.lspace@gmail.com"], ["www.lspace.in"], ...(q.hideGstin ? [] : [["GSTIN 33AAJFL6780H1Z2"]])].forEach(([t, b], i) => text(t, 561, 110 + i * 13.6, { z: 10, b, right: 1 }));
  let y = 243; text("To", 46, y, { b: 1 }); y += 13.5; text(q.client || j.name || "", 46, y, { b: 1 }); y += 13.5;
  for (const l of [...(j.phone ? [j.phone] : []), ...wrap(addrText(q) || j.place || "", 220), ...(q.gstin && !q.hideGstin ? ["GSTIN " + q.gstin] : [])]) { text(l, 46, y); y += 13.5; }
  text("Statement of Accounts", 561, 271, { z: 16, b: 1, c: black, right: 1 });
  rect(384, 288.9, 560.6, 289.7, black); text(dmy(start) + " To " + dmy(end), 561, 295, { right: 1 }); rect(384, 306.9, 560.6, 307.7, black);
  rect(357.2, 322.3, 560.6, 342.2, sumBg); rect(357.2, 341.8, 560.6, 342.6, hair); text("Account Summary", 362, 328, { b: 1 });
  [["Opening Balance", 0, 350, 352], ["Invoiced Amount", T.t, 370, 373], ["Amount Received", got, 391, 392]].forEach(([k, v, a, b]) => { text(k, 361, a); text(rs(v), 560, b, { right: 1 }); });
  rect(357.2, 405.6, 560.4, 406.3, black); text("Balance Due", 361, 414); text(rs(due), 560, 416, { right: 1 });

  const COL = [45.6, 122.9, 195, 323.8, 390.7, 457.6, 560.6];
  const header = (top) => { rect(COL[0], top, COL[6], top + 19.5, head); const t = top + 5.9; text("Date", 49, t, { b: 1, c: white }); text("Transactions", 126, t, { b: 1, c: white }); text("Details", 198, t, { b: 1, c: white }); text("Amount", 388, t, { b: 1, c: white, right: 1 }); text("Payments", 455, t, { b: 1, c: white, right: 1 }); text("Balance", 558, t, { b: 1, c: white, right: 1 }); return top + 19.5; };
  y = header(458.1);
  let bal = 0, n = 0;
  const row = (date, trans, details, amount, pay) => {
    const tl = wrap(trans, 64), dl = wrap(details, 120), k = Math.max(1, tl.length, dl.length), h = k * LH + 12.3;
    if (y + h > 791.3) { page(); y = header(50.4); }
    rect(COL[0], y, COL[6], y + h, n++ % 2 ? zebra : white);
    const at = (c) => y + (h - c * LH) / 2 + 2.9;
    text(date, 49, at(1));
    tl.forEach((l, i) => text(l, 126, at(tl.length) + i * LH));
    dl.forEach((l, i) => text(l, 198, at(dl.length) + i * LH));
    if (amount != null) text(m(amount), 388, at(1), { right: 1 });
    if (pay != null) text(m(pay), 455, at(1), { right: 1 });
    text(m(bal), 558, at(1), { right: 1 });
    y += h;
  };
  row(dmy(start), "***Opening Balance***", "", 0, null);
  for (const t of tx) {
    if (t.kind == "doc") { const early = t.b.list.filter((p) => (p.date || t.b.date) < t.b.date); bal = r2(bal + t.b.t); row(dmy(t.date), j.inv ? "Invoice" : "Quotation", [t.b.no + (t.b.q.expiry ? " - due on " + dmy(t.b.q.expiry) : ""), ...(got && early.length ? [rs0(r2(early.reduce((a, p) => a + amtOf(p), 0))) + " from earlier payments"] : [])].join("\n"), t.b.t, null); }
    else if (t.kind == "credit") { bal = r2(bal - t.c.amt); row(dmy(t.date), t.c.no ? "Credit note" : "Adjustment", [t.c.no, "against " + t.b.no].filter(Boolean).join("\n"), -t.c.amt, null); }
    else if (t.p.refund) { bal = r2(bal - amtOf(t.p)); row(dmy(t.date), "Refund to you", "", null, amtOf(t.p)); }
    else { const p = t.p, early = (p.date || t.b.date) < t.b.date; bal = r2(bal - amtOf(p)); row(dmy(t.date), "Payment Received", [p.no || "", rs0(+p.amount) + (+p.tds ? " + TDS " + rs0(+p.tds) : "") + (early ? " in excess payments" : " for payment of " + t.b.no)].filter(Boolean).join("\n"), null, amtOf(p)); }
  }
  if (y + 30 > 791.3) { page(); y = 50.4; }
  rect(COL[0], y, COL[6], y + 0.8, hair); y += 8.6;
  text("Balance Due", 376, y, { b: 1 }); text(rs(r2(bal)), 557, y, { right: 1 });
  return D;
}
