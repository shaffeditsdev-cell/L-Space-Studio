// The work schedule as one upright A4 page: works along the bottom, dates up the side, phases on the left, payments at the foot.
// Drawn on a 595 x 842 point page and scaled up, so the screen, the image and the PDF are always the same picture.
import { ICON, schIcons } from "./icons.js";
import { logoImg } from "./fx.js";
import { today, m, tierName } from "./core.js";
import { dnum, dstr, dshort, overall, finished, normalise, phases, payPlan } from "./schedule.js";

export const PAGE = [595, 842];
const INK = "#1e2424", GREY = "#626666", PINK = "#ee3482", LINE = "#b9bcbc", TONE = { Done: "#595d5d", Now: PINK, Next: "#f597bd", Pending: "#000000" };
const FACE = 'Inter, Helvetica, Arial, "Liberation Sans", sans-serif', L0 = 28, R0 = 567;

export function drawSch(j, k = 3) {
  normalise(j.sch);
  const s = j.sch, ws = s.tasks, icons = schIcons(ws), c = document.createElement("canvas"); c.width = PAGE[0] * k; c.height = PAGE[1] * k;
  const x = c.getContext("2d"); x.scale(k, k); x.lineCap = x.lineJoin = "round";
  const font = (z, b) => { x.font = `${b ? 700 : 400} ${z}px ${FACE}`; }, wide = (t, z, b) => { font(z, b); return x.measureText(t).width; };
  const T = (px, y, z, b, col, t, al = "left") => { font(z, b); x.fillStyle = col; x.textAlign = al; x.fillText(String(t), px, y); };
  const V = (px, y, z, b, col, t) => { x.save(); x.translate(px, y); x.rotate(-Math.PI / 2); T(0, 0, z, b, col, t); x.restore(); };
  const B = (col, px, y, w, h, r = 0) => { if (w <= 0 || h <= 0) return; x.fillStyle = col; x.beginPath(); r = Math.min(r, w / 2, h / 2); r && x.roundRect ? x.roundRect(px, y, w, h, r) : x.rect(px, y, w, h); x.fill(); };
  const H = (col, w, a, y, b) => { x.strokeStyle = col; x.lineWidth = w; x.beginPath(); x.moveTo(a, y); x.lineTo(b, y); x.stroke(); };
  const I = (d, px, y, z, col, w) => { x.save(); x.translate(px, y); x.scale(z / 24, z / 24); x.strokeStyle = col; x.lineWidth = (w * 24) / z; x.stroke(new Path2D(d)); x.restore(); };
  const cut = (t, z, b, w) => { t = String(t); if (wide(t, z, b) <= w) return t; while (t && wide(t + "…", z, b) > w) t = t.slice(0, -1); return t.trimEnd() + "…"; };
  const wrap = (t, z, w) => { const out = [""]; for (let q of String(t).split(/\s+/).filter(Boolean)) { while (wide(q, z, 1) > w && q.length > 1) { let n = q.length - 1; while (n > 1 && wide(q.slice(0, n) + "-", z, 1) > w) n--; if (out.at(-1)) out.push(""); out[out.length - 1] = q.slice(0, n) + "-"; out.push(""); q = q.slice(n); } const l = out.at(-1), nx = l ? l + " " + q : q; if (l && wide(nx, z, 1) > w) out.push(q); else out[out.length - 1] = nx; } return out.filter((l, i) => l || !i); };
  const a = dnum(s.start), e = dnum(s.end), days = e - a + 1, now = dnum(today()), n = ws.length, full = (d) => dshort(d) + " " + dstr(d).slice(0, 4), F = (t) => dnum(t.from), E = (t) => dnum(t.to);
  const state = (t) => (t.done >= 100 ? "Done" : E(t) < now ? "Pending" : F(t) <= now ? "Now" : "Next"), name = (t) => String(t.name || "New work");
  B("#ffffff", 0, 0, ...PAGE);

  // Header
  B(INK, 0, 0, 595, 82);
  T(L0, 24, 8, 0, "#c9cbcb", "Your project timeline" + (j.schLabel ? " · " + tierName(j.schLabel) + " option" : ""));
  { const t = String(j.name || "").replace("Sample: ", ""); let z = 20; while (z > 12 && wide(t, z, 1) > 278) z -= 0.25; T(L0, 46, z, 1, "#ffffff", cut(t, z, 1, 278)); }
  wrap(j.place || "", 7.2, 290).slice(0, 2).forEach((l, i, all) => T(L0, 60 + i * 9.5, 7.2, 0, "#c9cbcb", i && all.length > 1 ? cut(l, 7.2, 0, 280) : l));
  [[324, "We start", full(a)], [414, "Handover", full(e)], [507, "Total", days == 1 ? "1 day" : days + " days"]].forEach(([px, l, v]) => { T(px, 34, 7.5, 0, "#c9cbcb", l); T(px, 49, 11, 1, "#ffffff", v); });

  // Progress and what the colours mean
  const pc = overall(s);
  T(L0, 105, 11, 1, INK, pc + "% completed"); B("#e9eaea", L0, 112, 150, 5, 2.5); if (pc) B(PINK, L0, 112, Math.max(5, (150 * Math.min(100, pc)) / 100), 5, 2.5);
  T(L0, 128, 7.5, 0, GREY, `${finished(s)} of ${n} works done`);
  { let px = R0; for (const q of ["Pending", "Next", "Now", "Done"]) { px -= wide(q, 8, 0); T(px, 117.8, 8, 0, INK, q); B(TONE[q], px - 11.6, 111.4, 7.2, 7.2, 3.6); px -= 27; } }

  // Payments sit at the foot; the timeline takes the height that is left
  const ph = phases(s), rows = j.noMoney ? 0 : ph.length, P = rows ? payPlan(j) : null, notes = P ? [P.moved && "Payments are set against the oldest unpaid phase first.", P.extra && "Received above project value: ₹" + m(P.extra) + "."].filter(Boolean).join(" ") : "";
  const rh = rows ? Math.min(27, Math.max(12, 280 / rows)) : 0, tTop = rows ? 776 - (62 + rh * rows + (notes ? 10 : 0)) : 780, X0 = 104, cw = (R0 - X0) / Math.max(1, n), t0 = 146, room = tTop - 16 - t0;
  // Names lie flat while they fit. With many works they turn upright, so every work keeps its name, dates and days.
  const flat = (() => { let z = Math.min(7.4, cw / 6.3); const w = ws.flatMap((t) => name(t).split(/\s+/)); while (z > 4 && w.some((q) => wide(q, z, 1) > cw - 3)) z -= 0.1; return z; })(), up = flat < (n > 12 ? 6 : 5.2);
  const one = cw < 17, z = up ? Math.min(7.4, one ? cw * 0.8 : cw / 2.3) : flat, lh = z + 1.6, isz = Math.min(15, cw * (up ? 0.66 : 0.5)), dates = (t) => dshort(F(t)) + (t.from == t.to ? "" : " to " + dshort(E(t)));
  const maxL = Math.min(one ? 165 : 125, room * 0.42), most = up && !one ? Math.max(1, Math.floor((cw - 1) / lh) - 1) : 4;
  const names = ws.map((t) => { if (one && up) return [cut(name(t), z, 1, maxL - wide("  " + dates(t), z, 0))]; const l = wrap(name(t), z, up ? maxL : cw - 2); return l.length > most ? [...l.slice(0, most - 1), cut(l.slice(most - 1).join(" "), z, 1, up ? maxL : cw - 2)] : l; });
  const nl = Math.max(1, ...names.map((l) => l.length)), len = up ? Math.max(0, ...ws.map((t, i) => (one ? wide(names[i][0], z, 1) + wide("  " + dates(t), z, 0) : Math.max(wide(dates(t), z, 0), ...names[i].map((l) => wide(l, z, 1)))))) : 0;
  const foot = isz + (up ? 13 + len : 8 + nl * lh + z * 3.6 + 4), dz = up ? Math.min(7.2, cw * 0.8) : Math.min(7.2, z + 0.4), flatDays = wide("888 days", dz, 1) < cw - 1, head = flatDays ? 13 : wide("888 days", dz, 1) + 8;
  const bot = t0 + Math.max(head + 20, room - foot), h = bot - t0 - head, Y = (d) => bot - ((d - a) / days) * h, band = (i) => (i % 2 ? "#eff0f0" : "#f8f9f9"), tint = (d) => { const i = ph.findIndex((q) => d <= q.t); return band(i < 0 ? ph.length : i); };
  const lines = ph.map((q) => Y(q.t + 1)), yEnd = Y(e + 1);
  B(band(ph.length ? ph.length - 1 : 0), X0, t0, R0 - X0, bot - t0);
  if (ph.length && ph[0].f > a) B("#ffffff", X0, Y(ph[0].f), R0 - X0, bot - Y(ph[0].f));
  ph.forEach((q, i) => B(band(i), X0, lines[i], R0 - X0, Y(q.f) - lines[i]));
  { const step = days <= 21 ? 7 : days <= 190 ? 14 : days <= 420 ? 30 : 90; let last = 1e9;
    for (let d = a; d <= e; d += step) { const y = Y(d); if (last - y < 11 || (y - yEnd < 11 && d > a)) continue; last = y; if (d > a) H("#e3e5e5", 0.5, X0, y, R0); T(X0 - 8, y + 2.6, 7.5, 0, GREY, dshort(d), "right"); } }
  H("#e3e5e5", 0.5, X0, yEnd, R0); T(X0 - 8, yEnd + 2.6, 7.5, 1, INK, dshort(e), "right");
  ph.forEach((q, i) => {
    const y1 = lines[i], g = Y(q.f) - y1, mid = y1 + g / 2;
    H(LINE, 0.8, X0, y1, R0); B(INK, 20, y1 + 0.8, 46, Math.max(1, g - 1.6), 4);
    if (g > 34) { T(43, mid - 6, 7.5, 1, "#ffffff", q.name, "center"); T(43, mid + 4, 6, 0, "#ffffff", dshort(q.f), "center"); if (q.t > q.f) T(43, mid + 12, 6, 0, "#ffffff", "to " + dshort(q.t), "center"); } else if (g > 9) T(43, mid + 2.5, 7, 1, "#ffffff", q.name, "center");
  });
  H(LINE, 0.8, X0, t0, R0); H(INK, 1, X0, bot, R0);
  ws.forEach((t, i) => {
    const px = X0 + cw * (i + 0.5), y1 = Y(E(t) + 1), bw = Math.min(30, cw * 0.64), g = Math.max(3, Y(F(t)) - y1), top = Y(F(t)) - g, nd = E(t) - F(t) + 1, lab = nd == 1 ? "1 day" : nd + " days", lw = wide(lab, dz, 1);
    const [bx, by, bbw, bbh] = flatDays ? [px - lw / 2 - 1, top - 3.2 - dz, lw + 2, dz + 1] : [px - dz * 0.5, top - 5 - lw, dz, lw + 2];
    B(TONE[state(t)], px - bw / 2, top, bw, g, 4);
    for (const v of [...lines, yEnd]) if (v > by - 0.5 && v < by + bbh + 0.5) B(tint(E(t)), bx, v - 1.2, bbw, 2.4); // a line behind a day count is hidden, so the count stays readable
    if (flatDays) T(px, top - 4, dz, 1, INK, lab, "center"); else V(px + dz * 0.36, top - 4, dz, 1, INK, lab);
    I(ICON[icons[i]], px - isz / 2, bot + 6, isz, INK, up ? 0.75 : 0.9);
    if (up) {
      const y = bot + isz + 11, put = (dx, b, col, l, off = 0) => V(px + dx, y + wide(l, z, b) + off, z, b, col, l);
      if (one) { const dt = dates(t); put(z * 0.36, 0, GREY, dt); put(z * 0.36, 1, INK, names[i][0], wide(dt + "  ", z, 0)); }
      else { const l = [...names[i].map((q) => [1, INK, q]), [0, GREY, dates(t)]], x1 = (-(l.length - 1) * lh) / 2 + z * 0.36; l.forEach(([b, col, q], n2) => put(x1 + n2 * lh, b, col, q)); }
    } else {
      let y = bot + 8 + isz + z; names[i].forEach((l, q) => T(px, y + q * lh, z, 1, INK, l, "center")); y += nl * lh + z * 0.5;
      T(px, y, z, 1, INK, dshort(F(t)), "center"); if (nd > 1) { T(px, y + z * 1.05, z * 0.75, 0, GREY, "to", "center"); T(px, y + z * 2.2, z, 1, INK, dshort(E(t)), "center"); }
    }
  });

  // Phase-wise payments
  if (P) {
    const X = [36, 92, 270, 357, 430, 515, 559], rs = (v) => (P.total ? "₹" + m(v) : "-"); let y = tTop + 12;
    T(L0, y, 10, 1, INK, "Phase-wise payments"); T(R0, y, 8.5, 1, INK, P.total ? "Project value ₹" + m(P.total) : "Project value to be confirmed", "right"); y += 8;
    B(INK, L0, y, R0 - L0, 18, 3); ["Phase", "Dates and when to release", "Share", "To release", "Received", "Balance", "Status"].forEach((l, i) => T(X[i], y + 11.8, 7, 1, "#ffffff", l, i > 1 ? "right" : "left")); y += 20;
    ph.forEach((q, i) => {
      const mid = y + rh / 2, when = q.t > q.f ? dshort(q.f) + " to " + dshort(q.t) : dshort(q.f), left = P.bal[i], st = P.state[i];
      if (i % 2 == 0) B("#f4f5f5", L0, y, R0 - L0, rh - 1);
      T(X[0], mid + 2.4, 7.8, 1, INK, q.name);
      if (rh > 20) { T(X[1], mid - 1.6, 7.6, 1, INK, when); T(X[1], mid + 7.4, 6.4, 0, GREY, P.when[i]); } else T(X[1], mid + 2.4, 7.2, 1, INK, when);
      T(X[2], mid + 2.4, 7.8, 0, GREY, P.pct[i] + "%", "right"); T(X[3], mid + 2.4, 7.8, 1, INK, rs(P.due[i]), "right"); T(X[4], mid + 2.4, 7.8, P.rec[i] ? 1 : 0, INK, P.rec[i] ? "₹" + m(P.rec[i]) : "-", "right");
      T(X[5], mid + 2.4, 7.8, 1, left ? PINK : INK, rs(left), "right"); T(X[6], mid + 2.4, 7.8, 1, st && st != "Paid" ? PINK : INK, st || "-", "right"); y += rh;
    });
    B("#fde6ef", L0, y, R0 - L0, 20);
    T(X[0], y + 12.8, 7.8, 1, INK, "Total"); T(X[2], y + 12.8, 7.8, 1, INK, P.sum + "%", "right"); T(X[3], y + 12.8, 7.8, 1, INK, rs(P.total), "right"); T(X[4], y + 12.8, 7.8, 1, INK, "₹" + m(P.got), "right"); T(X[5], y + 12.8, 7.8, 1, PINK, rs(P.balance), "right");
    if (notes) T(L0, y + 29, 6.6, 0, GREY, notes);
  }

  // Footer
  H("#e2e3e3", 0.6, L0, 786, R0);
  if (logoImg.complete && logoImg.naturalWidth) { const hh = 39.4, w = (hh * logoImg.naturalWidth) / logoImg.naturalHeight; x.drawImage(logoImg, L0, 790.6, w, hh); }
  T(80, 806, 6.6, 0, GREY, "Dates may change with site conditions, material availability,"); T(80, 815, 6.6, 0, GREY, "payments or design changes."); T(80, 826, 6.6, 0, GREY, "Updated " + full(now));
  { let px = R0; for (const [t, ic] of [["www.lspace.in", "globe"], ["+91 7550221993", "phone"]]) { px -= wide(t, 8.5, 1); T(px, 814, 8.5, 1, INK, t); B(PINK, px - 19, 804, 14, 14, 7); I(ICON[ic], px - 16.5, 806.5, 9, "#ffffff", 0.8); px -= 32; } }
  return c;
}

/** The same page as a PDF, A4 upright. */
export async function schPdfDoc(j) {
  const { PDFDocument } = await import("pdf-lib"), D = await PDFDocument.create(), p = D.addPage([595.28, 841.89]);
  p.drawImage(await D.embedPng(drawSch(j, 4).toDataURL("image/png")), { x: 0, y: 0, width: 595.28, height: 841.89 });
  return D;
}
