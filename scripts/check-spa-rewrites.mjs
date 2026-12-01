import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const configPath = path.join(root, "vercel.json");
const config = JSON.parse(fs.readFileSync(configPath, "utf8"));
const sitemap = fs.readFileSync(path.join(root, "public/sitemap.xml"), "utf8");
const app = fs.readFileSync(path.join(root, "src/App.jsx"), "utf8");
const routeTable = app.match(/const routes = \{([\s\S]*?)\n\s*\};/);
if (!routeTable) throw new Error("Could not read the site route table.");

const sitemapPaths = [...sitemap.matchAll(/<loc>https:\/\/www\.redranchdogs\.com([^<]+)<\/loc>/g)].map((match) => match[1]);
const appPaths = [...routeTable[1].matchAll(/^\s*"(\/[^"]*)":/gm)].map((match) => match[1]);
const redirectPaths = config.redirects.map((route) => route.source).filter((source) => !source.includes(":") && !source.includes("("));
const paths = [...new Set([...sitemapPaths, ...appPaths, ...redirectPaths])]
  .filter((route) => route !== "/")
  .sort();
const rewrites = [
  { source: "/images/litters/winnie-redford.webp", destination: "/api/retired-litter-media" },
  { source: "/api/(.*)", destination: "/api/$1" },
  ...paths.map((source) => ({ source, destination: "/index.html" }))
];

if (process.argv.includes("--write")) {
  config.rewrites = rewrites;
  fs.writeFileSync(configPath, `${JSON.stringify(config, null, 2)}\n`);
  console.log(`Wrote ${paths.length} explicit SPA page rewrites.`);
} else {
  if (JSON.stringify(config.rewrites) !== JSON.stringify(rewrites)) {
    throw new Error("SPA rewrites are stale. Run node scripts/check-spa-rewrites.mjs --write and review the route changes.");
  }
  if (paths.length + config.redirects.length + config.headers.length > 1024) {
    throw new Error("Website route configuration exceeds Vercel's documented 1024 rewrite limit.");
  }
  console.log(`Verified ${paths.length} known SPA pages. Unknown paths have no index rewrite and return HTTP 404.`);
}
