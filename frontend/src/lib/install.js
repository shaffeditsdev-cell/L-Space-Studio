// "Install app": Chrome and Edge (desktop and Android) offer a real install prompt, which arrives
// once per page load as a "beforeinstallprompt" event. It is caught here at start-up, before any screen
// exists, and kept until someone presses the button. Safari has no prompt: there we show the steps instead.
import { useSyncExternalStore } from "react";

let deferred = null, installed = false;
const subs = new Set(), notify = () => subs.forEach((f) => f());
const standalone = () => matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;

addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); deferred = e; notify(); });
addEventListener("appinstalled", () => { deferred = null; installed = true; notify(); });

const ua = navigator.userAgent;
const isIOS = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const isMacSafari = !isIOS && /Macintosh/.test(ua) && /Safari\//.test(ua) && !/Chrome|Chromium|Edg|Firefox|OPR/.test(ua);

/** "prompt" (one-click install), "ios" or "mac-safari" (show the steps), or "" (installed already, or this browser cannot). */
function mode() {
  if (installed || standalone()) return "";
  if (deferred) return "prompt";
  if (isIOS) return "ios";
  if (isMacSafari) return "mac-safari";
  return "";
}
export const useInstall = () => useSyncExternalStore((cb) => { subs.add(cb); return () => subs.delete(cb); }, mode);

/** Opens the browser's own install window. Returns true when the person accepted. */
export async function promptInstall() {
  const e = deferred; if (!e) return false;
  deferred = null; notify(); // a prompt can be used once only
  e.prompt();
  const { outcome } = await e.userChoice;
  return outcome === "accepted";
}
