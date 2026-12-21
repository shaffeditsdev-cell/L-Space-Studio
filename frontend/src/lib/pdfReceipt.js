// Payment receipt (one payment) and payment statement (all payments of a project) as PDF,
// in the same look as the quotation/invoice PDF (lib/pdfQuote.js).
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { calc, m, r2, dmy, words, payments, jobSplit } from "./core.js";
import { getLogoBytes } from "./fx.js";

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
    ["Chintadripet, Chennai 600002", "+91 7550221993", "enquiries.lspace@gmail.com", ...(q.hideGstin ? [] : ["GSTIN 33AAJFL6780H1Z2"])].forEach((s, i) => o.text(s, R, 790 - i * 12, { right: 1, c: c.mute, z: 8.5 }));
    o.text(title, L, 684, { z: 34, b: 1, c: rgb(0, 0, 0) }); o.text(".", L + B.widthOfTextAtSize(title, 34), 684, { z: 34, b: 1, c: c.pink });
  };
  o.client = (q, yTop) => {
    o.label("Received from", L, yTop); let y = yTop - 16;
    o.text(q.client, L, y, { b: 1, z: 12 }); y -= 15;
    for (const l of o.wrap(q.addr + (q.gstin && !q.hideGstin ? "\nGSTIN " + q.gstin : ""), 290, 9)) { o.text(l, L, y, { c: c.mute }); y -= 12; }
    return y;
  };
  return o;
}

const docOf = (j) => j.inv || j.q || { client: j.name || "", addr: j.place || "", gstin: "", no: "" };
const refOf = (j) => { const q = docOf(j); return q.no ? (j.inv ? "Invoice " : "Quotation ") + q.no + (q.rev ? " R" + q.rev : "") : ""; };

/** Receipt for payment k of project j. */
export async function makeReceipt(j, k) {
  const o = await setup(), { L, R, c } = o, q = docOf(j), list = payments(j), p = list[k];
  const T = j.inv || j.q ? calc(j.inv || j.q) : { t: 0 };
  const upto = r2(list.slice(0, k + 1).reduce((a, x) => a + (+x.amount || 0), 0));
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
  const rows = [["Towards", p.towards || "-"], ...(p.ref ? [["Reference / UTR / cheque no", p.ref]] : []), ...(p.note ? [["Note", p.note]] : []), ["Project value", "Rs. " + m(T.t)], ["Received to date (incl. this)", "Rs. " + m(upto)], ["Balance due", "Rs. " + m(Math.max(0, r2(T.t - upto)))]];
  for (const [a, b] of rows) { o.rule(y + 10); o.text(a, L, y - 4, { c: c.mute }); const lines = o.wrap(b, 260, 9.5, o.B); lines.forEach((l, n) => o.text(l, R, y - 4 - n * 12, { right: 1, b: 1, z: 9.5 })); y -= 12 * lines.length + 12; }
  o.rule(y + 10); y -= 50;
  o.text("Thank you for your payment.", L, y, { c: c.mute }); o.text("Authorised signatory, LSPACE", R, y, { right: 1, b: 1 }); y -= 30;
  o.P.drawLine({ start: { x: R - 150, y }, end: { x: R, y }, color: c.ink, thickness: 0.6 });
  o.text("This is a computer-generated receipt.", L, 70, { z: 7.5, c: c.mute });
  return o.D;
}

/** Statement of every payment on project j, with the milestone split. */
export async function makeStatement(j) {
  const o = await setup(), { L, R, c } = o, q = docOf(j), list = payments(j).filter((p) => +p.amount);
  const T = j.inv || j.q ? calc(j.inv || j.q) : { t: 0 }, got = r2(list.reduce((a, x) => a + (+x.amount || 0), 0)), s = jobSplit(j);
  o.head(q, "Payment statement");
  [["Date", dmy(new Date().toLocaleDateString("en-CA"))], ["Against", refOf(j) || "-"], ["Payments", String(list.length)]].forEach(([a, b], i) => { const x = [L, 190, 400][i]; o.label(a, x, 655); o.text(b, x, 641, { z: 9.5, b: 1 }); });
  o.rule(620);
  o.box(360, 523, 187, 88, c.ink); o.label("Balance due", 376, 590);
  const bal = "Rs. " + m(Math.max(0, r2(T.t - got))); o.text(bal, 376, 556, { z: Math.min(20, 150 / o.B.widthOfTextAtSize(bal, 1)), b: 1, c: c.white }); o.box(376, 541, 28, 3, c.pink);
  let y = o.client(q, 600);
  o.y = Math.min(y, 505) - 10;
  [["Project value", T.t], ["Received", got]].forEach(([a, v]) => { o.text(a, L, o.y, { c: c.mute }); o.text("Rs. " + m(v), L + 220, o.y, { right: 1, b: 1 }); o.y -= 15; });
  o.y -= 10;
  o.box(L, o.y - 14, R - L, 24, c.blush); o.box(L, o.y - 14, 3, 24, c.pink);
  const cols = [[L + 12, "Date"], [L + 80, "Receipt no"], [L + 165, "Towards"], [L + 255, "Mode / reference"]];
  cols.forEach(([x, t]) => o.text(t, x, o.y - 6, { b: 1, z: 8.5 })); o.text("Amount", R - 10, o.y - 6, { b: 1, z: 8.5, right: 1 }); o.y -= 32;
  for (const p of list) {
    const mode = o.wrap([p.mode, p.ref].filter(Boolean).join(" · ") || "-", 160, 8.5);
    o.need(14 * mode.length + 8);
    o.text(dmy(p.date) || "Earlier", L + 12, o.y); o.text(p.no || "-", L + 80, o.y); o.text(p.towards || "-", L + 165, o.y);
    mode.forEach((l, n) => o.text(l, L + 255, o.y - n * 11)); o.text(m(+p.amount), R - 10, o.y, { right: 1, b: 1 });
    o.y -= 11 * mode.length + 6; o.rule(o.y + 4); o.y -= 10;
  }
  if (!list.length) { o.text("No payments recorded yet.", L + 12, o.y, { c: c.mute }); o.y -= 20; }
  o.need(110); o.y -= 10;
  o.label("Payment schedule", L, o.y); o.y -= 12;
  ["Advance", "Running", "Final"].forEach((n, i) => { const x = L + i * 169; o.box(x, o.y - 52, 161, 56, c.blush); o.text(s[i] + "%", x + 10, o.y - 16, { b: 1, z: 18, c: c.pink }); o.text("Rs. " + m((T.t * s[i]) / 100), x + 10, o.y - 31, { b: 1, z: 9.5 }); o.text(n, x + 10, o.y - 43, { z: 7.5, c: c.mute }); });
  o.y -= 80;
  o.text("This is a computer-generated statement.", L, Math.max(70, o.y), { z: 7.5, c: c.mute });
  return o.D;
}
