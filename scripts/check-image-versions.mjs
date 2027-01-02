import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { spawn } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { checkDeferredContent } from "./check-deferred-content.mjs";
import { chromium } from "playwright";
import { imageVersions, resolveImageReferences, resolveImageUrl } from "../src/imageVersions.js";

const entries = Object.entries(imageVersions);
const ids = [8603, 8607, 8609, 8614, 8615, 8620, 8630, 8634, 8667, 8669, 8688, 8691, 8693, 8789, 8790, 8793, 8804, 8805];
const whitleyCovers = { sutton: "0689", liberty: "0720", crosby: "0782", astor: "0804", macy: "0728" };
const whitleyPaths = Object.entries(whitleyCovers).map(([name, id]) =>
  `/images/puppies/2026-12-22-week-6/whitley-wyatt/whitley-${name}-week-6-img-${id}.jpg`
);
const dec30Paths = [
  "/images/puppies/2026-12-30-week-2/mabel-bram/mabel-cole-week-2-img-0972.jpg",
  "/images/puppies/2026-12-30-week-2/mabel-bram/mabel-cole-week-2-img-0977.jpg",
  "/images/puppies/2026-12-30-week-2/mabel-bram/mabel-cole-week-2-img-0979.jpg",
  "/images/puppies/2026-12-30-week-2/mabel-bram/mabel-dean-week-2-img-0960.jpg",
  "/images/puppies/2026-12-30-week-2/mabel-bram/mabel-dean-week-2-img-0969.jpg",
  "/images/puppies/2026-12-30-week-4/luna-rose-sundance/luna-rose-buttercup-week-4-img-0906.jpg",
  "/images/puppies/2026-12-30-week-4/luna-rose-sundance/luna-rose-buttercup-week-4-img-0908.jpg",
  "/images/puppies/2026-12-30-week-4/luna-rose-sundance/luna-rose-buttercup-week-4-img-0911.jpg",
  "/images/puppies/2026-12-30-week-4/luna-rose-sundance/luna-rose-buttercup-week-4-img-0914.jpg",
  "/images/puppies/2026-12-30-week-4/luna-rose-sundance/luna-rose-buttercup-week-4-img-0915.jpg",
  "/images/puppies/2026-12-30-week-4/luna-rose-sundance/luna-rose-fezzik-week-4-img-0868.jpg",
  "/images/puppies/2026-12-30-week-4/luna-rose-sundance/luna-rose-fezzik-week-4-img-0870.jpg",
  "/images/puppies/2026-12-30-week-4/luna-rose-sundance/luna-rose-fezzik-week-4-img-0872.jpg",
  "/images/puppies/2026-12-30-week-4/luna-rose-sundance/luna-rose-inigo-week-4-img-0900.jpg",
  "/images/puppies/2026-12-30-week-4/luna-rose-sundance/luna-rose-inigo-week-4-img-0901.jpg",
  "/images/puppies/2026-12-30-week-4/luna-rose-sundance/luna-rose-valerie-week-4-img-0924.jpg",
  "/images/puppies/2026-12-30-week-4/luna-rose-sundance/luna-rose-valerie-week-4-img-0925.jpg",
  "/images/puppies/2026-12-30-week-4/luna-rose-sundance/luna-rose-valerie-week-4-img-0935.jpg",
  "/images/puppies/2026-12-30-week-4/luna-rose-sundance/luna-rose-westley-week-4-img-0877.jpg",
  "/images/puppies/2026-12-30-week-4/luna-rose-sundance/luna-rose-westley-week-4-img-0882.jpg",
  "/images/puppies/2026-12-30-week-4/luna-rose-sundance/luna-rose-westley-week-4-img-0888.jpg",
  "/images/puppies/2026-12-30-week-4/luna-rose-sundance/luna-rose-westley-week-4-img-0892.jpg"
];
const jpegAliasPaths = new Set([...whitleyPaths, ...dec30Paths]);
assert.equal(entries.length, 21 + jpegAliasPaths.size);
for (const source of whitleyPaths) assert(imageVersions[source], `Missing Whitley cover: ${source}`);
for (const source of dec30Paths) assert(imageVersions[source], `Missing December 30 replacement: ${source}`);
const legacyWaylon = "/images/studs/waylon-jennings-mini-goldendoodle-stud-red-ranch-dogs.jpg";
const puppyEntries = entries.filter(([source]) => source.startsWith("/images/puppies/") && !jpegAliasPaths.has(source));
assert.deepEqual(puppyEntries.map(([source]) => Number(source.match(/img-(\d+)\.webp$/)?.[1])).sort((a, b) => a - b), ids);
const sourceData = ["puppies", "litters", "parents", "previousLitters"].map((name) => JSON.parse(readFileSync(`src/data/${name}.json`, "utf8")));
const sourceText = JSON.stringify(sourceData);
const resolvedText = JSON.stringify(resolveImageReferences(sourceData));
const hash = (bytes) => createHash("sha256").update(bytes).digest("hex");
for (const [source, alias] of entries) {
  assert(sourceText.includes(source), `Canonical path must be referenced: ${source}`);
  assert(!resolvedText.includes(source), `Rendered data must use the alias: ${source}`);
  assert(resolvedText.includes(alias), `Missing rendered alias: ${alias}`);
  const canonical = readFileSync(path.join("public", source === legacyWaylon ? "/images/studs/waylon-jennings-red-ranch-dogs.webp" : source));
  const versioned = readFileSync(path.join("public", alias));
  assert.deepEqual(versioned, canonical, `Canonical and versioned image bytes differ: ${source}`);
  assert(alias.endsWith(`-v${hash(canonical).slice(0, 12)}${jpegAliasPaths.has(source) ? ".jpg" : ".webp"}`), `Alias must identify its content: ${alias}`);
  if (source.includes("/mabel-bram/")) {
    for (const url of [source, alias]) assert(!existsSync(path.join("dist", url)), "Held media must stay offline");
    continue;
  }
  assert.deepEqual(readFileSync(path.join("dist", source)), readFileSync(path.join("public", source)), `Built canonical image differs: ${source}`);
  assert.deepEqual(readFileSync(path.join("dist", alias)), canonical, `Built versioned image differs: ${alias}`);
}
// Previously published aliases must keep their original bytes for cached bundles.
const retainedAliases = [
  "/images/puppies/2026-11-10/daisy/betty-lou-week-2-img-8804-v7275460802a8.webp",
  "/images/puppies/2026-11-10/daisy/betty-lou-week-2-img-8805-vea135463a706.webp",
  "/images/puppies/2026-11-10/evie/columbo-week-4-img-8688-va89daf9a89de.webp",
  "/images/puppies/2026-11-10/evie/columbo-week-4-img-8691-v548c7ddb1f5e.webp",
  "/images/puppies/2026-11-10/evie/columbo-week-4-img-8693-vf0e98505ed44.webp",
  "/images/puppies/2026-11-10/daisy/grinch-week-2-img-8789-vf4d87a3c6510.webp",
  "/images/puppies/2026-11-10/daisy/grinch-week-2-img-8790-v286fbf3f1513.webp",
  "/images/puppies/2026-11-10/daisy/grinch-week-2-img-8793-v742b5c91b2d3.webp",
  "/images/puppies/2026-11-10/lulu/merryweather-week-4-img-8620-v22bc5cfc539c.webp",
  "/images/puppies/2026-11-10/evie/evie-orange-collar-boy-week-4-img-8667-vb21127a129bf.webp",
  "/images/puppies/2026-11-10/evie/evie-orange-collar-boy-week-4-img-8669-v40f5237d9349.webp"
];
for (const alias of retainedAliases) {
  const bytes = readFileSync(path.join("public", alias));
  assert(alias.endsWith(`-v${hash(bytes).slice(0, 12)}.webp`), `Prior alias bytes changed: ${alias}`);
  assert.deepEqual(readFileSync(path.join("dist", alias)), bytes, `Prior alias missing from build: ${alias}`);
}
const unchanged = "/images/puppies/2026-11-10/beatrix/twain-week-6-img-8818.webp";
assert.equal(resolveImageUrl(unchanged), unchanged);
for (const value of ["toString", "constructor", "__proto__", "Reserved", "", null, 0]) assert.equal(resolveImageUrl(value), value);
assert.deepEqual(resolveImageReferences({ text: "Reserved", image: unchanged }), { text: "Reserved", image: unchanged });
assert.equal(resolveImageUrl(entries[0][0]), entries[0][1], "Link-preview image resolution must use the same alias map.");
for (const slug of ["columbo", "merryweather"]) {
  const preview = readFileSync(`dist/puppies/${slug}/index.html`, "utf8");
  assert(preview.includes('property="og:image" content="https://www.redranchdogs.com/images/seed/red-ranch-dogs-link-preview.png"'), "Existing puppy link previews must retain the site logo.");
}
const port = Number(process.env.IMAGE_VERSION_PORT || 5397);
const base = `http://127.0.0.1:${port}`;
const server = spawn(process.execPath, ["node_modules/vite/bin/vite.js", "preview", "--host", "127.0.0.1", "--port", String(port), "--strictPort"], { stdio: "ignore" });
let browser;
try {
  let ready = false;
  for (let attempt = 0; attempt < 60; attempt += 1) {
    try { if ((await fetch(base)).ok) { ready = true; break; } } catch { /* Wait for the local preview. */ }
    await delay(250);
  }
  assert(ready, "Image version preview server did not become ready.");
  browser = await chromium.launch({ headless: true });
  await checkDeferredContent(browser, base, sourceData[0]);
  const routes = ["/parents/mabel", "/puppies/columbo", "/puppies/merryweather", "/puppies/posy", "/puppies/evie-orange-collar-boy", "/litters/daisy-waylon-october-2026", "/parents/waylon-jennings", "/parents/studs", "/georgia-waylon-may-2026", "/whitley-waylon-april-2026", "/june-waylon"];
  routes.push("/litters/whitley-wyatt-november-2026", ...Object.keys(whitleyCovers).map((name) => `/puppies/whitley-${name}`));
  routes.push(
    "/litters/luna-rose-sundance-december-2026",
    "/puppies/luna-rose-fezzik",
    "/puppies/luna-rose-westley",
    "/puppies/luna-rose-inigo",
    "/puppies/luna-rose-buttercup",
    "/puppies/luna-rose-valerie"
  );
  for (const width of [390, 1440]) {
    const page = await browser.newPage({ viewport: { width, height: 844 } });
    // The prerendered fallback has a main element before React renders the image galleries.
    const mounted = page.locator(".premium-header");
    const found = new Set();
    const held = sourceData[0].filter(row => row.litterSlug === "mabel-bram-december-2026");
    assert.equal(held.length, 5);
    for (const route of ["/litters/mabel-bram-december-2026", ...held.map(p => "/puppies/" + p.slug)]) {
      assert.equal((await page.goto(base + route)).status(), 404, "Held profiles must be unavailable");
    }
    for (const route of routes) {
      await page.goto(`${base}${route}`);
      await mounted.waitFor();
      await page.locator('.puppy-weekly-photo-list[aria-busy="true"]').waitFor({ state: "hidden" });
      assert.equal(await page.getByText("Photos couldn’t load.", { exact: true }).count(), 0);
      const sources = await page.locator("img").evaluateAll((images) => images.map((image) => image.getAttribute("src")));
      for (const [source, alias] of entries) {
        assert(!sources.includes(source), `Stale canonical image rendered on ${route}`);
        if (sources.includes(alias)) found.add(alias);
      }
    }
    assert.deepEqual(found, new Set(entries.filter(([src]) => !src.includes("/mabel-bram/")).map(([, alias]) => alias)), `Every approved alias must render at ${width}px.`);
    await page.goto(`${base}/june-waylon`);
    await mounted.waitFor();
    assert(await page.locator(`img[src="${imageVersions["/images/studs/waylon-jennings-red-ranch-dogs.webp"]}"]`).count(), "Historical pairing must show the new individual Waylon portrait.");
    await page.goto(`${base}/parents/waylon-jennings`);
    await mounted.waitFor();
    assert.equal(await page.locator(".parent-gallery-section img").count(), 1, "Waylon gallery must not duplicate the replacement portrait.");
    await page.goto(`${base}/puppies/twain`);
    await mounted.waitFor();
    assert(await page.locator(`img[src="${unchanged}"]`).count(), "Twain's unchanged primary image must render.");
    // Test the built site, where responsive candidates replace the original
    // download while the approved source remains available to the lightbox.
    for (const [route, selector] of [
      ["/", "#home-hero img"],
      ["/puppies/goldendoodle-puppies", ".breed-program-media img"],
      ["/litters/whitley-wyatt-november-2026", ".litter-parent-portrait img"],
      ["/puppies/whitley-sutton", ".puppy-profile-photo img"]
    ]) {
      await page.goto(base + route);
      const photo = page.locator(selector).first();
      const hero = await photo.evaluate(async img => {
        await img.decode();
        const source = [...(img.closest("picture")?.querySelectorAll("source") || [])]
          .find(item => window.matchMedia(item.media).matches) || img;
        const hints = [...document.querySelectorAll('link[rel="preload"][as="image"]')]
          .filter(link => !link.media || window.matchMedia(link.media).matches);
        return {
          url: img.currentSrc,
          ready: img.hasAttribute("width") && img.hasAttribute("height") && img.loading !== "lazy",
          priority: img.fetchPriority,
          matched: hints.length === 1 && hints[0].imageSrcset === source.srcset && hints[0].imageSizes === source.sizes,
          requests: window.performance.getEntriesByName(img.currentSrc).length
        };
      });
      assert.match(hero.url, /\.(webp|avif)$/);
      assert(hero.ready && hero.matched && hero.priority === "high", `Hero and preload must agree: ${route} at ${width}px`);
      assert.equal(hero.requests, 1, `One hero request: ${route} at ${width}px`);
    }
    const weekly = page.locator(".puppy-weekly-photo-group img");
    await weekly.first().waitFor();
    const puppy = sourceData[0].find(item => item.slug === "whitley-sutton");
    const expected = resolveImageReferences(puppy.weeklyPhotos.flatMap(group => group.photos));
    assert.deepEqual(await weekly.evaluateAll(images => images.map(img => img.getAttribute("src"))), expected);
    assert(await weekly.evaluateAll(images => images.every(img => img.loading === "lazy" && img.width && img.height)));
    await weekly.first().click();
    const fullSize = page.locator(".photo-lightbox-stage img");
    await fullSize.waitFor();
    assert.equal(await fullSize.getAttribute("src"), expected[0], "Lightbox must retain the full-size original");
    await page.close();
  }
} finally {
  await browser?.close();
  if (server.exitCode === null) {
    const exited = new Promise((resolve) => server.once("exit", resolve));
    server.kill("SIGTERM");
    await Promise.race([exited, delay(3000)]);
    if (server.exitCode === null) server.kill("SIGKILL");
  }
}
console.log(`Image versions passed: ${entries.length} mappings, canonical/alias/build bytes, mobile and desktop rendered URLs, unchanged Twain, and generated link previews.`);
