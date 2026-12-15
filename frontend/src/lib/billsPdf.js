// Scanned bills -> one compressed PDF for the auditor: a summary page (list + totals), then one page per bill
// with its details and photo. Photos are re-compressed (JPEG, about 1400 px) so 20+ bills stay a small file.
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

const W = 595.28, H = 841.89, M = 40; // A4 in points
const ink = rgb(0.12, 0.14, 0.14), mute = rgb(0.42, 0.45, 0.45), pink = rgb(0.93, 0.2, 0.51), line = rgb(0.86, 0.87, 0.87);
const safe = (s) => String(s ?? "").replace(/₹/g, "Rs.").replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/[\u2013\u2014]/g, "-").replace(/[^\x20-\x7E\xA0-\xFF]/g, "?");
const money = (v) => "Rs. " + (Number(v) || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const dmy = (iso) => (/^\d{4}-\d{2}-\d{2}$/.test(iso || "") ? iso.slice(8, 10) + "-" + iso.slice(5, 7) + "-" + iso.slice(0, 4) : "");

/** The photo as a small JPEG (bytes + size), or null when it cannot be loaded. */
async function photo(url) {
  try {
    const r = await fetch(url, { credentials: "same-origin" });
    if (!r.ok) return null;
    const img = await createImageBitmap(await r.blob());
    const k = Math.min(1, 1400 / Math.max(img.width, img.height)), c = document.createElement("canvas");
    c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
    const x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
    const blob = await new Promise((ok) => c.toBlob(ok, "image/jpeg", 0.6));
    return { bytes: new Uint8Array(await blob.arrayBuffer()), w: c.width, h: c.height };
  } catch { return null; }
}

/**
 * bills: [{ name, v (vendor), what, billNo, date, due, subtotal, gst, a (total), paid, gstin, img, project }]
 * title: e.g. "Bills 01-12-2026 to 15-12-2026". onProgress(done, total) while photos are added.
 */
export async function billsPdf(bills, { title = "Bills", onProgress } = {}) {
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica), bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  pdf.setTitle(safe("LSPACE " + title)); pdf.setAuthor("LSPACE Studio"); pdf.setCreator("LSPACE Studio");
  const fit = (s, f, size, max) => { s = safe(s); if (f.widthOfTextAtSize(s, size) <= max) return s; while (s && f.widthOfTextAtSize(s + "...", size) > max) s = s.slice(0, -1); return s + "..."; };

  /* ---------- summary ---------- */
  const total = bills.reduce((s, b) => s + (Number(b.a) || 0), 0), gst = bills.reduce((s, b) => s + (Number(b.gst) || 0), 0);
  const paid = bills.filter((b) => b.paid).reduce((s, b) => s + (Number(b.a) || 0), 0);
  const cols = [["#", 20], ["Date", 58], ["Bill name", 118], ["Vendor", 100], ["Bill no", 58], ["GST", 52], ["Total", 72], ["Status", 37]];
  let p = null, y = 0;
  const head = () => {
    p = pdf.addPage([W, H]); y = H - M;
    p.drawText("LSPACE", { x: M, y, size: 11, font: bold, color: pink });
    p.drawText(fit(title, bold, 18, W - 2 * M), { x: M, y: y - 26, size: 18, font: bold, color: ink }); y -= 48;
  };
  head();
  for (const [t, v] of [["Bills", String(bills.length)], ["Total", money(total)], ["GST", money(gst)], ["Paid", money(paid)], ["To pay", money(total - paid)]]) {
    p.drawText(t, { x: M, y, size: 10, font, color: mute }); p.drawText(safe(v), { x: M + 70, y, size: 10, font: bold, color: ink }); y -= 15;
  }
  y -= 12;
  const row = (cells, f, color) => { let x = M; cells.forEach((c, i) => { p.drawText(fit(c, f, 8.5, cols[i][1] - 4), { x, y, size: 8.5, font: f, color }); x += cols[i][1]; }); y -= 15; };
  const tableHead = () => { row(cols.map((c) => c[0]), bold, mute); p.drawLine({ start: { x: M, y: y + 10 }, end: { x: W - M, y: y + 10 }, thickness: 0.6, color: line }); };
  tableHead();
  bills.forEach((b, i) => {
    if (y < M + 20) { head(); tableHead(); }
    row([String(i + 1), dmy(b.date || b.due), b.name || b.v, b.v, b.billNo || "-", money(b.gst).replace("Rs. ", ""), money(b.a).replace("Rs. ", ""), b.paid ? "Paid" : "To pay"], font, ink);
  });

  /* ---------- one page per bill ---------- */
  for (let i = 0; i < bills.length; i++) {
    const b = bills[i];
    onProgress?.(i, bills.length);
    const pg = pdf.addPage([W, H]); let yy = H - M;
    pg.drawText(fit(`${i + 1}. ${b.name || b.v}`, bold, 15, W - 2 * M - 70), { x: M, y: yy, size: 15, font: bold, color: ink });
    pg.drawText(b.paid ? "PAID" : "TO PAY", { x: W - M - 60, y: yy, size: 11, font: bold, color: b.paid ? rgb(0.1, 0.55, 0.3) : pink });
    yy -= 22;
    const facts = [["Vendor", b.v], ["What for", b.what], ["Bill no", b.billNo], ["Bill date", dmy(b.date)], ["Due date", dmy(b.due)], ["Project", b.project], ["Vendor GSTIN", b.gstin],
      ["Before GST", b.subtotal ? money(b.subtotal) : ""], ["GST", b.gst ? money(b.gst) : ""], ["Total", money(b.a)]].filter(([, v]) => v);
    facts.forEach(([k, v], n) => {
      const x = M + (n % 2) * ((W - 2 * M) / 2), yr = yy - Math.floor(n / 2) * 14;
      pg.drawText(k, { x, y: yr, size: 9, font, color: mute });
      pg.drawText(fit(v, bold, 9, (W - 2 * M) / 2 - 80), { x: x + 72, y: yr, size: 9, font: bold, color: ink });
    });
    yy -= Math.ceil(facts.length / 2) * 14 + 10;
    const ph = b.img ? await photo(b.img) : null;
    if (ph) {
      const jpg = await pdf.embedJpg(ph.bytes);
      const k = Math.min((W - 2 * M) / ph.w, (yy - M) / ph.h);
      pg.drawImage(jpg, { x: M + (W - 2 * M - ph.w * k) / 2, y: yy - ph.h * k, width: ph.w * k, height: ph.h * k });
    } else pg.drawText("Photo not available", { x: M, y: yy - 14, size: 10, font, color: mute });
  }
  onProgress?.(bills.length, bills.length);
  return new Blob([await pdf.save({ useObjectStreams: true })], { type: "application/pdf" });
}
