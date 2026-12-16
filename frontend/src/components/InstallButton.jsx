// "Install app" button for the sidebar and the phone Menu. Hidden when the app is installed already,
// or in browsers that cannot install it (such as Firefox).
import { useInstall, promptInstall } from "../lib/install.js";
import { openSheet, closeSheet } from "./Sheet.jsx";
import { toast } from "../lib/fx.js";

const STEPS = {
  ios: ["Tap the Share button (the square with an arrow) in Safari.", "Scroll down and tap Add to Home Screen.", "Tap Add. L-Space Studio is now on your home screen."],
  "mac-safari": ["In the menu bar, choose File, then Add to Dock.", "Click Add. L-Space Studio opens in its own window from the Dock."],
};
function Steps({ how }) {
  return <>
    <h2 style={{ marginTop: 0 }}>Install L-Space Studio</h2>
    <ol className="inst-steps">{STEPS[how].map((s) => <li key={s}>{s}</li>)}</ol>
    <p className="row"><span /><button className="p" onClick={closeSheet}>OK</button></p>
  </>;
}

export function InstallButton({ className = "", onBefore }) {
  const how = useInstall();
  if (!how) return null;
  const go = async () => {
    onBefore?.();
    if (how == "prompt") { if (await promptInstall()) toast("Installed. Open L-Space Studio from your apps"); }
    else openSheet(() => <Steps how={how} />, "Install L-Space Studio");
  };
  return <button className={"inst " + className} onClick={go}>
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12M7 10l5 5 5-5M5 21h14" /></svg>Install app
  </button>;
}
