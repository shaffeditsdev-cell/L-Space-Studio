// The #toast status line shared by every area.
import { useEffect, useState } from "react";
import { onToast } from "../lib/fx.js";

export function Toast() {
  const [t, setT] = useState("");
  useEffect(() => onToast(setT), []);
  return <div id="toast" role="status">{t}</div>;
}
