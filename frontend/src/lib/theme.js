// Light / dark theme, remembered on this device. Used by the studio app and the client portal.
import { useSyncExternalStore } from "react";
const THEME_KEY = "ls-theme";
const systemDark = () => matchMedia("(prefers-color-scheme: dark)").matches;
// data-theme: the user's choice (the original CSS reads it). data-mode: the theme in effect, light or dark,
// so overview.css can lay the palette out without repeating each rule for "chosen" and "system" dark.
const applyTheme = (t) => {
  const root = document.documentElement;
  if (t) root.dataset.theme = t; else delete root.dataset.theme;
  root.dataset.mode = t || (systemDark() ? "dark" : "light");
};
applyTheme(localStorage.getItem(THEME_KEY));
matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => applyTheme(localStorage.getItem(THEME_KEY)));

// Read from the page itself, so every theme button always agrees.
const watchMode = (cb) => { const o = new MutationObserver(cb); o.observe(document.documentElement, { attributeFilter: ["data-mode"] }); return () => o.disconnect(); };
export const useDark = () => useSyncExternalStore(watchMode, () => document.documentElement.dataset.mode == "dark");
export const flipTheme = () => { const t = document.documentElement.dataset.mode == "dark" ? "light" : "dark"; localStorage.setItem(THEME_KEY, t); applyTheme(t); };
