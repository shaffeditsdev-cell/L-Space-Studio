// Light / dark theme, shared by the studio, the client portal and the sign-in pages.
// data-theme: the person's choice, remembered on this device (app.css reads it). data-mode: the theme in effect,
// light or dark, which switches on the flat brand palette. data-area: studio | client | auth.
import { useLayoutEffect, useSyncExternalStore } from "react";

const THEME_KEY = "ls-theme", root = document.documentElement;
const systemDark = matchMedia("(prefers-color-scheme: dark)");
const saved = () => { try { return localStorage.getItem(THEME_KEY); } catch { return null; } };
const mode = () => saved() || (systemDark.matches ? "dark" : "light");

function apply() {
  const t = saved();
  if (t) root.dataset.theme = t; else delete root.dataset.theme;
  root.dataset.mode = mode();
}

/** Turns the palette on while this area is on screen. */
export function useTheme(area) {
  useLayoutEffect(() => {
    apply();
    root.dataset.area = area;
    systemDark.addEventListener("change", apply);
    return () => { systemDark.removeEventListener("change", apply); delete root.dataset.mode; delete root.dataset.area; };
  }, [area]);
}

// Read from the page itself, so every theme button always agrees.
const watchMode = (cb) => { const o = new MutationObserver(cb); o.observe(root, { attributeFilter: ["data-mode"] }); return () => o.disconnect(); };
export const useDark = () => useSyncExternalStore(watchMode, () => root.dataset.mode == "dark");
export const flipTheme = () => { localStorage.setItem(THEME_KEY, mode() == "dark" ? "light" : "dark"); apply(); };

export function ThemeButton() {
  const dark = useDark();
  return <button className="ov-icon" onClick={flipTheme} aria-label={dark ? "Switch to light theme" : "Switch to dark theme"} title={dark ? "Light theme" : "Dark theme"}>
    <svg viewBox="0 0 24 24" aria-hidden="true">{dark
      ? <><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></>
      : <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" />}</svg>
  </button>;
}
