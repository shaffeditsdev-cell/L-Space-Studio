import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import App from "./App.jsx";
import { loadMe } from "./lib/auth.js";
import "./lib/install.js"; // catch the browser's install offer as early as possible
import "./styles/app.css";
import "./styles/portal.css";

loadMe();

// Installable app (desktop, phone, iPad). Only in the built site, so local development is never cached.
if (import.meta.env.PROD && "serviceWorker" in navigator) addEventListener("load", () => navigator.serviceWorker.register("/sw.js").catch(() => {}));

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </React.StrictMode>
);
