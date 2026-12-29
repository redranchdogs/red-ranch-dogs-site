import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
import { URL } from "node:url";
import { chromium } from "playwright";

const root = process.cwd();
const outputPath = path.join(root, "docs", "SEO_METADATA_REPORT.md");
const port = Number(process.env.SEO_QA_PORT || 5199);
const baseUrl = `http://127.0.0.1:${port}`;
const blockers = [];
const warnings = [];

function normalizePathname(value) {
  if (!value) return "/";
  return value.replace(/\/+$/, "") || "/";
}

function sitemapRoutes() {
  const sitemap = fs.readFileSync(path.join(root, "public", "sitemap.xml"), "utf8");
  return [...sitemap.matchAll(/<loc>https:\/\/www\.redranchdogs\.com([^<]*)<\/loc>/g)]
    .map((match) => normalizePathname(match[1] || "/"))
    .filter((route, index, routes) => routes.indexOf(route) === index);
}

function startPreview() {
  return spawn("npm", ["run", "preview", "--", "--host", "127.0.0.1", "--port", String(port), "--strictPort"], {
    cwd: root,
    env: process.env,
    stdio: ["ignore", "pipe", "pipe"],
  });
}

async function waitForPreview() {
  const started = Date.now();

  while (Date.now() - started < 20000) {
    try {
      const response = await fetch(baseUrl);
      if (response.ok) return;
    } catch {
      // Keep polling while Vite preview starts.
    }

    await delay(500);
  }

  throw new Error(`Vite preview did not start at ${baseUrl}`);
}

async function launchBrowser() {
  try {
    return await chromium.launch({ channel: "chrome", headless: true });
  } catch {
    return chromium.launch({ headless: true });
  }
}

async function checkArchiveRedirect() {
  const response = await fetch(`${baseUrl}/previous-litters?source=seo-check`, { redirect: "manual" });
  if (response.status !== 308 || response.headers.get("location") !== "/puppies/previous-litters?source=seo-check") {
    blockers.push("Legacy litter archive must redirect permanently and retain the query string");
  }
}

async function auditRoute(page, route) {
  const response = await page.goto(`${baseUrl}${route}`, { waitUntil: "domcontentloaded", timeout: 20000 });
  if (!response || response.request().redirectedFrom()) throw new Error("Sitemap URL did not serve a direct response");
  const status = response.status();

  await page.locator("header.premium-header").waitFor({ state: "attached", timeout: 5000 });
  await page.locator('main#main-content [aria-busy="true"]').first().waitFor({ state: "hidden", timeout: 10000 });
  const metadata = await page.evaluate((html) => {
    const served = new window.DOMParser().parseFromString(html, "text/html");
    const issues = [];
    // A client-side repair is too late for crawlers that only fetch HTML.
    function value(selector, attribute = "content") {
      const read = (doc) => {
        const tags = doc.head.querySelectorAll(selector);
        if (tags.length !== 1) return "";
        return (attribute ? tags[0].getAttribute(attribute) : tags[0].textContent)?.trim() || "";
      };
      const rendered = read(document);
      if (!rendered || read(served) !== rendered) issues.push(`Missing, duplicate or changed ${selector}`);
      return rendered;
    }
    const canonical = value('link[rel="canonical"]', "href");
    const title = value("title", null);
    const description = value('meta[name="description"]');
    const image = value('meta[property="og:image"]');
    const imageAlt = value('meta[property="og:image:alt"]');
    const expected = {
      "og:url": canonical, "og:image:secure_url": image, "twitter:image": image,
      "twitter:image:alt": imageAlt, "twitter:card": "summary_large_image",
      "og:title": title, "twitter:title": title,
      "og:description": description, "twitter:description": description
    };
    for (const [key, content] of Object.entries(expected)) {
      const attribute = key.startsWith("og:") ? "property" : "name";
      if (value(`meta[${attribute}="${key}"]`) !== content) issues.push(`Incorrect ${key}`);
    }
    value('meta[property="og:type"]');
    if (/noindex|none/i.test(value('meta[name="robots"]'))) issues.push("Page excludes indexing");
    const h1s = Array.from(document.querySelectorAll("h1"), (h) => h.textContent.trim().replace(/\s+/g, " "));
    if (h1s.length !== 1 || !h1s[0]) issues.push("Expected one nonempty H1");
    let level = 0;
    for (const heading of document.querySelectorAll("h1,h2,h3,h4,h5,h6")) {
      const next = Number(heading.tagName[1]);
      if (next > level + 1) issues.push(`Skipped heading level before H${next}`);
      level = next;
    }
    if (document.querySelector("img:not([alt])")) issues.push("Missing image alt attribute");
    const jsonLdCount = document.querySelectorAll('script[type="application/ld+json"]').length;
    return { title, description, canonical, image, h1s, jsonLdCount, issues };
  }, await response.text());

  const routeBlockers = metadata.issues;
  const routeWarnings = [];
  if (status !== 200) routeBlockers.push(`HTTP status ${status}`);
  if (metadata.canonical !== `https://www.redranchdogs.com${route}`) routeBlockers.push("Incorrect canonical URL");
  if (!metadata.image.startsWith("https://www.redranchdogs.com/images/") ||
    !fs.existsSync(path.join(root, "dist", new URL(metadata.image).pathname))) routeBlockers.push("Missing local share image");
  if (!metadata.jsonLdCount) routeBlockers.push("No JSON-LD structured data found");
  if (metadata.description.length < 45 || metadata.description.length > 170) {
    routeWarnings.push(`Meta description length is ${metadata.description.length}`);
  }
  if (metadata.title.length > 70) routeWarnings.push(`Title length is ${metadata.title.length}`);

  return {
    ...metadata,
    blockers: routeBlockers,
    route,
    status,
    warnings: routeWarnings,
  };
}

const preview = startPreview();
let previewOutput = "";
preview.stdout.on("data", (chunk) => {
  previewOutput += chunk.toString();
});
preview.stderr.on("data", (chunk) => {
  previewOutput += chunk.toString();
});

const routes = sitemapRoutes();
const results = [];
let browser;

try {
  await waitForPreview();
  await checkArchiveRedirect();
  browser = await launchBrowser();
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await context.route("**/*", (route) => {
    const request = route.request();
    const local = new URL(request.url()).origin === baseUrl;
    return local && request.method() === "GET" ? route.continue() : route.abort();
  });
  const page = await context.newPage();
  const seen = { title: new Map(), description: new Map() };

  for (const route of routes) {
    try {
      const result = await auditRoute(page, route);
      for (const field of ["title", "description"]) {
        const key = result[field];
        if (seen[field].has(key)) result.blockers.push(`Duplicate ${field} with ${seen[field].get(key)}`);
        else seen[field].set(key, route);
      }
      results.push(result);
      result.blockers.forEach((blocker) => blockers.push(`${route}: ${blocker}`));
      result.warnings.forEach((warning) => warnings.push(`${route}: ${warning}`));
    } catch (error) {
      blockers.push(`${route}: ${error.message}`);
      results.push({
        blockers: [error.message],
        canonical: "",
        description: "",
        h1s: [],
        jsonLdCount: 0,
        route,
        status: 0,
        title: "",
        warnings: [],
      });
    }
  }

  await context.close();
} finally {
  if (browser) await browser.close();
  preview.kill("SIGTERM");
}

const generatedAt = new Date().toLocaleString("en-US", { timeZone: "America/Chicago" });
const report = [
  "# SEO Metadata Report",
  "",
  `Generated: ${generatedAt} Central`,
  "",
  `Status: **${blockers.length ? "FAIL" : "PASS"}**`,
  "",
  `Sitemap routes checked: ${routes.length}`,
  `Routes with blockers: ${results.filter((result) => result.blockers.length).length}`,
  `Routes with warnings: ${results.filter((result) => result.warnings.length).length}`,
  "",
  "## Blockers",
  "",
  blockers.length ? blockers.map((blocker) => `- ${blocker}`).join("\n") : "- None flagged.",
  "",
  "## Warnings",
  "",
  warnings.length ? warnings.slice(0, 120).map((warning) => `- ${warning}`).join("\n") : "- None flagged.",
  warnings.length > 120 ? `\n- ...and ${warnings.length - 120} more.` : "",
  "",
  "## Route Snapshot",
  "",
  "| Route | Status | Title | Description Length | H1 | JSON-LD | Canonical |",
  "| --- | ---: | --- | ---: | --- | ---: | --- |",
  ...results.map((result) => {
    const h1 = result.h1s?.[0] || "";
    return `| ${result.route} | ${result.status} | ${result.title || ""} | ${result.description?.length || 0} | ${h1} | ${result.jsonLdCount || 0} | ${result.canonical || ""} |`;
  }),
  "",
].join("\n");

fs.mkdirSync(path.dirname(outputPath), { recursive: true });
fs.writeFileSync(outputPath, report);

console.log(`SEO metadata report written to ${path.relative(root, outputPath)}`);
console.log(`Status: ${blockers.length ? "FAIL" : "PASS"}`);

if (previewOutput && process.env.SEO_QA_DEBUG) {
  console.log(previewOutput);
}

if (blockers.length) {
  blockers.slice(0, 20).forEach((blocker) => console.error(`- ${blocker}`));
  process.exit(1);
}
