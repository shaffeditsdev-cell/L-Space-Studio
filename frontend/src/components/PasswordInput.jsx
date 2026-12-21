// Password box with an eye button that shows or hides what was typed.
import { useState } from "react";

const Eye = ({ off }) => <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
  <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" />
  {off && <path d="M3 3l18 18" />}
</svg>;

export default function PasswordInput(props) {
  const [show, setShow] = useState(false);
  return <span className="pw">
    <input {...props} type={show ? "text" : "password"} autoCapitalize="off" autoCorrect="off" spellCheck={false} />
    <button type="button" className="pw-eye" onClick={() => setShow(!show)} aria-label={show ? "Hide password" : "Show password"} aria-pressed={show} title={show ? "Hide password" : "Show password"}>
      <Eye off={show} />
    </button>
  </span>;
}
