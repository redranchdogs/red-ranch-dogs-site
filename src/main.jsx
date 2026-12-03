import React from "react";
import { createRoot, hydrateRoot } from "react-dom/client";
import { Analytics } from "@vercel/analytics/react";
import App from "./App.jsx";
import "./styles.css";

const root = document.getElementById("root");
const path = window.location.pathname.replace(/\/$/, "") || "/";
const breedBrowserRoutes = new Set(["/puppies/available", "/puppies/current-litters", "/puppies/upcoming-litters"]);
const hasBreedFilter = breedBrowserRoutes.has(path) && new window.URLSearchParams(window.location.search).has("breed");
const app = (
  <React.StrictMode>
    <App />
    <Analytics />
  </React.StrictMode>
);

// Breed filters can change the initial view. Tracking parameters leave the markup intact.
if (root.dataset.renderedPath === path && !hasBreedFilter) {
  hydrateRoot(root, app);
} else {
  createRoot(root).render(app);
}
