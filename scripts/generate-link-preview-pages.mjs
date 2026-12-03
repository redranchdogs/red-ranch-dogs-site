import fs from "node:fs";
import path from "node:path";
import { URL } from "node:url";
import React from "react";
import { renderToString } from "react-dom/server";
import { Analytics } from "@vercel/analytics/react";
import { createServer } from "vite";

const root = process.cwd();
const dist = path.join(root, "dist");
const template = fs.readFileSync(path.join(dist, "index.html"), "utf8");
const sitemap = fs.readFileSync(path.join(root, "public/sitemap.xml"), "utf8");
const sitemapUrls = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(([, url]) => url);
const sitemapUrlsByPath = new Map(sitemapUrls.map((url) => [new URL(url).pathname, url]));
if (!sitemapUrls.length || sitemapUrlsByPath.size !== sitemapUrls.length) {
  throw new Error("Prerendering requires a non-empty sitemap with unique paths.");
}
const routes = [...new Set([...sitemapUrlsByPath.keys(), "/previous-litters", "/stud-services/our-studs"])];
// The host also serves index.html for unresolved paths. Keep that body empty.
// Forms and the live waitlist continue initializing only in the browser.
const clientOnly = new Set(["/", "/apply", "/contact", "/guardian-program/application", "/process/waitlist"]);
const rootPlaceholder = '<div id="root"></div>';
if (!template.includes(rootPlaceholder) || !template.includes("</head>")) {
  throw new Error("The built HTML is missing the prerender mount or head.");
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[character]);
}

function headFor(meta) {
  const social = {
    "og:title": meta.title,
    "og:description": meta.description,
    "og:url": meta.canonical,
    "og:type": meta.type,
    "og:image": meta.socialImage,
    "og:image:secure_url": meta.socialImage,
    "og:image:alt": meta.socialImageAlt
  };
  const named = {
    description: meta.description,
    robots: meta.robots,
    "twitter:card": "summary_large_image",
    "twitter:title": meta.title,
    "twitter:description": meta.description,
    "twitter:image": meta.socialImage,
    "twitter:image:alt": meta.socialImageAlt
  };
  const tags = (attribute, values) => Object.entries(values)
    .map(([key, value]) => `<meta ${attribute}="${key}" content="${escapeHtml(value)}" />`);
  const schema = JSON.stringify(meta.schema).replace(/</g, "\\u003c");
  return [
    `<title>${escapeHtml(meta.title)}</title>`,
    `<link rel="canonical" href="${escapeHtml(meta.canonical)}" />`,
    ...tags("name", named),
    ...tags("property", social),
    `<script type="application/ld+json" data-schema="red-ranch-dogs-schema">${schema}</script>`
  ].join("\n    ");
}

const originalRouteTags = /\s*<meta\s+(?:name="(?:description|robots|twitter:[^"]+)"|property="og:(?!locale"|site_name")[^"]+")[^>]*>|\s*<title>[^<]*<\/title>/gi;
const baseHtml = template
  .replace(originalRouteTags, "")
  .replace(/\s*<link rel="canonical"[^>]*>/g, "")
  .replace(/\s*<script type="application\/ld\+json" data-schema="red-ranch-dogs-schema">[^<]*<\/script>/g, "");
const server = await createServer({ root, server: { middlewareMode: true, watch: null, ws: false }, appType: "custom", mode: "production" });
try {
  const { default: App, metadataForRoute } = await server.ssrLoadModule("/src/App.jsx");
  for (const route of routes) {
    const meta = metadataForRoute(route);
    if (!meta.canonical || !meta.title || !meta.description) throw new Error(`Missing public metadata for ${route}`);
    const sitemapUrl = sitemapUrlsByPath.get(route);
    if (sitemapUrl && meta.canonical !== sitemapUrl) {
      throw new Error(`Sitemap URL ${sitemapUrl} has a different canonical: ${meta.canonical}`);
    }
    let html = baseHtml.replace("</head>", () => `  ${headFor(meta)}\n  </head>`);
    if (!clientOnly.has(route)) {
      const page = React.createElement(
        React.StrictMode,
        null,
        React.createElement(App, { initialPath: route }),
        React.createElement(Analytics)
      );
      const body = renderToString(page);
      html = html.replace(rootPlaceholder, () => `<div id="root" data-rendered-path="${escapeHtml(route)}">${body}</div>`);
    }
    const directory = path.join(dist, route);
    fs.mkdirSync(directory, { recursive: true });
    fs.writeFileSync(path.join(directory, "index.html"), html);
  }
} finally {
  await server.close();
}

console.log(`Generated metadata for ${routes.length} routes and rendered ${routes.filter((route) => !clientOnly.has(route)).length} public pages in dist/.`);
