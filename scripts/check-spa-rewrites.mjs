import assert from "node:assert/strict";
import fs from "node:fs";
import { URL } from "node:url";
import { canonicalRoutes, isRouteDocumentRedirect, routeDocument, routeUrl } from "./public-route-data.mjs";

const configPath = "vercel.json";
const config = JSON.parse(fs.readFileSync(configPath, "utf8"));
const sitemap = fs.readFileSync("public/sitemap.xml", "utf8");
const robots = fs.readFileSync("public/robots.txt", "utf8");
const sitemapUrls = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]);
const app = fs.readFileSync("src/App.jsx", "utf8");
const routeTable = app.match(/const routes = \{([\s\S]*?)\n\s*\};/);
assert(routeTable, "Could not read the site route table.");

const contentRedirects = config.redirects.filter((redirect) => !isRouteDocumentRedirect(redirect));
const legacyRedirects = contentRedirects.filter((redirect) => !redirect.has);
const aliasPaths = new Set(legacyRedirects.map((redirect) => redirect.source));
const canonicalPaths = new Set(canonicalRoutes);
const appPaths = [...routeTable[1].matchAll(/^\s*"(\/[^"]*)":/gm)].map((match) => match[1]);

assert.deepEqual(sitemapUrls, canonicalRoutes.map(routeUrl), "The sitemap must match the canonical public page list.");
assert(robots.split(/\r?\n/).includes(`Sitemap: ${routeUrl("/sitemap.xml")}`), "robots.txt must advertise the canonical sitemap.");
assert.equal(aliasPaths.size, legacyRedirects.length, "Duplicate legacy redirect source.");
for (const { source, destination, permanent } of legacyRedirects) {
  assert(!canonicalPaths.has(source), `${source} cannot be both a redirect and a canonical page.`);
  assert(canonicalPaths.has(destination), `${source} must redirect to a canonical public page in one hop.`);
  assert.equal(permanent, true, `${source} must be a permanent redirect.`);
}
for (const route of appPaths) {
  assert(canonicalPaths.has(route) || aliasPaths.has(route), `${route} needs a canonical page or redirect.`);
}

const publicPaths = [...canonicalPaths].sort();
const redirects = [
  ...contentRedirects,
  ...publicPaths.map((destination) => ({ source: routeDocument(destination), destination, permanent: true }))
];
const rewrites = [
  { source: "/images/litters/winnie-redford.webp", destination: "/api/retired-litter-media" },
  { source: "/api/(.*)", destination: "/api/$1" },
  { source: "/404", destination: "/404.html", statusCode: 404 },
  ...publicPaths.filter((route) => route !== "/").map((source) => ({ source, destination: routeDocument(source) }))
];

if (process.argv.includes("--write")) {
  config.trailingSlash = false;
  config.redirects = redirects;
  config.rewrites = rewrites;
  fs.writeFileSync(configPath, `${JSON.stringify(config, null, 2)}\n`);
} else {
  assert.equal(config.trailingSlash, false, "Canonical page URLs should omit a trailing slash.");
  assert.deepEqual(config.redirects, redirects, "Static document redirects are stale. Run node scripts/check-spa-rewrites.mjs --write.");
  assert.deepEqual(config.rewrites, rewrites, "Page rewrites are stale. Run node scripts/check-spa-rewrites.mjs --write.");
}

assert(redirects.length + rewrites.length + config.headers.length <= 1024, "Site route configuration exceeds 1,024 rules.");
console.log(`Verified ${canonicalRoutes.length} canonical page documents and ${legacyRedirects.length} direct legacy redirects. Unmatched paths have no SPA fallback.`);

const previewOrigin = process.env.ROUTE_STATUS_ORIGIN;
if (previewOrigin) {
  const expectedOrigin = new URL(previewOrigin).origin;
  const request = (route, method = "GET") => fetch(new URL(route, previewOrigin), {
    method,
    redirect: "manual",
    signal: globalThis.AbortSignal.timeout(10000)
  });
  const canonicalPattern = /<link\s+rel="canonical"\s+href="([^"]+)"/i;

  for (const route of canonicalRoutes) {
    const response = await request(route);
    assert.equal(response.status, 200, `${route} must return HTTP 200.`);
    assert.match(response.headers.get("content-type") || "", /^text\/html/, `${route} must serve HTML.`);
    const body = await response.text();
    assert.equal(body.match(canonicalPattern)?.[1], routeUrl(route), `${route} must have a self-canonical URL in the initial HTML.`);
    assert(!/noindex/i.test(response.headers.get("x-robots-tag") || ""), `${route} must be indexable.`);
  }

  const query = "?utm_source=route-check&test=one%26two";
  const redirectCases = [
    ...redirects.filter((route) => !route.has),
    { source: "/puppies/available/", destination: "/puppies/available" }
  ];
  for (const { source, destination } of redirectCases) {
    const response = await request(`${source}${query}`);
    assert.equal(response.status, 308, `${source} must return a permanent redirect.`);
    const location = new URL(response.headers.get("location"), previewOrigin);
    assert.equal(location.origin, expectedOrigin, `${source} must stay on the same host.`);
    assert.equal(location.pathname + location.search, destination + query, `${source} must redirect directly and preserve its query.`);
    await response.text();
  }

  const missingPaths = [
    "/404",
    "/missing-route-website-qa",
    "/puppies/missing-puppy-website-qa",
    "/puppies/missing-puppy-website-qa/index.html",
    "/litters/winnie-wyatt-spring-2026",
    "/litters/winnie-wyatt-spring-2026/past-puppies",
    "/winnie-redford",
    "/winnie-wyatt",
    "/assets/missing-website-qa.js",
    "/images/missing-website-qa.webp"
  ];
  for (const route of missingPaths) {
    for (const method of ["GET", "HEAD"]) {
      const response = await request(route, method);
      assert.equal(response.status, 404, `${method} ${route} must return HTTP 404.`);
      const body = await response.text();
      if (method === "HEAD") {
        assert.equal(body, "", `HEAD ${route} must have no response body.`);
      } else if (!route.startsWith("/assets/") && !route.startsWith("/images/")) {
        assert.match(body, /<meta\s+name="robots"\s+content="noindex\b/i, `${route} should serve a noindex error document.`);
        assert(!canonicalPattern.test(body), `${route} should not declare a canonical URL.`);
      }
    }
  }

  for (const method of ["GET", "HEAD"]) {
    const response = await request(rewrites[0].source, method);
    assert.equal(response.status, 410, `${method} on the retired pairing asset must still return HTTP 410.`);
    assert.equal(response.headers.get("cache-control"), "no-store");
    assert.equal(response.headers.get("x-robots-tag"), "noindex");
    assert.equal(await response.text(), method === "HEAD" ? "" : "Gone");
  }

  console.log(`Verified HTTP responses for ${canonicalRoutes.length} canonical pages, ${redirectCases.length} redirects, ${missingPaths.length} missing paths, and the retired asset at ${previewOrigin}.`);
}
