// Neutral "not found" page. It says nothing about why, or what exists at this address.
// inline: just the card, for use inside a workspace frame.
import { useEffect } from "react";
import { Link } from "react-router-dom";
import { logoUrl } from "../lib/fx.js";

export default function NotFound({ inline }) {
  useEffect(() => { if (!inline) document.title = "Page not found · L-Space Studio"; }, [inline]);
  const card = <div className="card" style={{ textAlign: "center" }}>
    {!inline && <img src={logoUrl} alt="L-Space" width="52" height="52" style={{ borderRadius: 14 }} />}
    <b className="n" style={{ fontSize: 48, margin: "8px 0 0" }}>404</b>
    <h2 style={{ marginTop: 4 }}>Page not found</h2>
    <p className="m">The page you are looking for does not exist.</p>
    <p><Link className="btn" to="/">Go to home page</Link></p>
  </div>;
  return inline ? card : <main className="auth">{card}</main>;
}
