// iPhone-style wheel date picker, ported from the original. One shared dialog, opened by every <DateIn>.
import { today } from "../lib/core.js";

const H = 40, M = "January February March April May June July August September October November December".split(" "), pad = (n) => String(n).padStart(2, "0");
export const dateLabel = (v) => (v ? +v.slice(8) + " " + M[+v.slice(5, 7) - 1].slice(0, 3) + " " + v.slice(0, 4) : "Choose date");

/** Sets an input's value so React and native listeners both see the change. */
export function setNativeValue(el, v) {
  const proto = el.tagName == "TEXTAREA" ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, "value").set.call(el, v);
}

let api = null;
function build() {
  const dp = document.createElement("div");
  dp.id = "dp"; dp.hidden = true;
  dp.innerHTML = `<div role="dialog" aria-modal="true" aria-label="Choose date"><div class="dph"><button type="button" data-a="cancel">Cancel</button><b aria-live="polite"></b><button type="button" class="p" data-a="done">Done</button></div><div class="wheels"><i class="band"></i>${["Day", "Month", "Year"].map((n) => `<div class="wheel" tabindex="0" role="listbox" aria-label="${n}"></div>`).join("")}</div><button type="button" data-a="today">Today</button></div>`;
  document.body.appendChild(dp);
  const [day, mon, yr] = dp.querySelectorAll(".wheel"), title = dp.querySelector("b");
  let target = null, opener = null, Y0 = 2024;
  const at = (w) => Math.max(0, Math.min(w.children.length - 1, Math.round(w.scrollTop / H)));
  const fill = (w, list) => (w.innerHTML = list.map((x) => `<div role="option">${x}</div>`).join(""));
  const go = (w, i, smooth) => w.scrollTo({ top: Math.max(0, Math.min(w.children.length - 1, i)) * H, behavior: smooth ? "smooth" : "auto" });
  const value = () => `${Y0 + at(yr)}-${pad(at(mon) + 1)}-${pad(Math.min(at(day) + 1, new Date(Date.UTC(Y0 + at(yr), at(mon) + 1, 0)).getUTCDate()))}`;
  function paint() {
    const n = new Date(Date.UTC(Y0 + at(yr), at(mon) + 1, 0)).getUTCDate();
    if (day.children.length != n) { const i = Math.min(at(day), n - 1); fill(day, Array.from({ length: n }, (_, k) => k + 1)); go(day, i); }
    for (const w of [day, mon, yr]) { const i = at(w); [...w.children].forEach((c, k) => { c.setAttribute("aria-selected", k == i); c.className = k == i ? "sel" : Math.abs(k - i) == 1 ? "near" : ""; }); }
    title.textContent = dateLabel(value());
  }
  function set(v) { const [y, m, d] = v.split("-").map(Number); go(yr, y - Y0); go(mon, m - 1); fill(day, Array.from({ length: new Date(Date.UTC(y, m, 0)).getUTCDate() }, (_, k) => k + 1)); go(day, d - 1); paint(); }
  function open(input, btn) {
    target = input; opener = btn;
    const v = input.value || today(), y = +v.slice(0, 4);
    Y0 = Math.min(2024, y);
    fill(yr, Array.from({ length: Math.max(2036, y + 3) - Y0 }, (_, k) => Y0 + k)); fill(mon, M); fill(day, [1]);
    dp.hidden = false; set(v); day.focus({ preventScroll: true });
  }
  function close() { dp.hidden = true; opener?.isConnected && opener.focus({ preventScroll: true }); }
  for (const w of [day, mon, yr]) {
    let acc = 0, last = 0, drag = null, moved = false;
    w.addEventListener("scroll", () => requestAnimationFrame(paint));
    w.addEventListener("wheel", (e) => { e.preventDefault(); acc += e.deltaMode ? e.deltaY * 40 : e.deltaY; const t = Date.now(); if (Math.abs(acc) < 30 || t - last < 70) return; const from = t - last < 250 && w.goal != null ? w.goal : at(w); w.goal = Math.max(0, Math.min(w.children.length - 1, from + Math.sign(acc))); go(w, w.goal, true); acc = 0; last = t; }, { passive: false });
    w.addEventListener("pointerdown", (e) => { moved = false; if (e.pointerType != "mouse") return; drag = { y: e.clientY, top: w.scrollTop }; w.style.scrollSnapType = "none"; w.setPointerCapture(e.pointerId); });
    w.addEventListener("pointermove", (e) => { if (!drag) return; if (Math.abs(e.clientY - drag.y) > 4) moved = true; w.scrollTop = drag.top + drag.y - e.clientY; });
    const up = (e) => { if (!drag) return; drag = null; const i = at(w); w.style.scrollSnapType = ""; go(w, i, true); if (!moved) { const r = w.getBoundingClientRect(), k = at(w) + Math.round((e.clientY - r.top - r.height / 2) / H); go(w, k, true); } };
    w.addEventListener("pointerup", up); w.addEventListener("pointercancel", up);
    w.addEventListener("click", (e) => { if (e.pointerType != "mouse" && e.target.parentNode === w) go(w, [...w.children].indexOf(e.target), true); });
    w.addEventListener("keydown", (e) => { const d = { ArrowUp: -1, ArrowDown: 1, PageUp: -5, PageDown: 5 }[e.key]; if (d) { e.preventDefault(); go(w, at(w) + d); } });
  }
  dp.addEventListener("click", (e) => {
    const a = e.target.dataset?.a;
    if (a == "today") set(today());
    else if (a == "cancel" || e.target === dp) close();
    else if (a == "done") {
      const v = value(), t = target;
      close();
      if (t?.isConnected) { setNativeValue(t, v); t.dispatchEvent(new Event("input", { bubbles: true })); t.dispatchEvent(new Event("change", { bubbles: true })); }
    }
  });
  dp.addEventListener("keydown", (e) => { if (e.key == "Escape") close(); if (e.key == "Enter" && e.target.classList.contains("wheel")) dp.querySelector('[data-a="done"]').click(); });
  return { open };
}

export function openDatePicker(input, btn) {
  if (!api) api = build();
  api.open(input, btn);
}
