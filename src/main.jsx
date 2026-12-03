import React from "react";
import { createRoot, hydrateRoot } from "react-dom/client";
import { Analytics } from "@vercel/analytics/react";
import App from "./App.jsx";
import "./styles.css";

const root = document.getElementById("root");
const path = window.location.pathname.replace(/\/$/, "") || "/";
const app = (
  <React.StrictMode>
    <App />
    <Analytics />
  </React.StrictMode>
);

// Filtered and prefilled URLs can render a different initial view.
if (root.dataset.renderedPath === path && !window.location.search) {
  hydrateRoot(root, app);
} else {
  createRoot(root).render(app);
}
