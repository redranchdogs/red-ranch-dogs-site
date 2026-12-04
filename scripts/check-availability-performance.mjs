import assert from "node:assert/strict";
import { once } from "node:events";
import { readFile, stat } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, resolve, sep } from "node:path";
import { URL } from "node:url";
import { chromium } from "playwright";
import { resolveImageUrl } from "../src/imageVersions.js";

const path = "/puppies/available";
const dist = resolve("dist");
const interactionBudget = 200;
const originalPhotoBudget = 120 * 1024;
const mime = {
  ".html": "text/html", ".js": "text/javascript", ".css": "text/css",
  ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".svg": "image/svg+xml",
  ".webp": "image/webp", ".avif": "image/avif", ".woff2": "font/woff2"
};
const readData = async (name) => JSON.parse(await readFile(`src/data/${name}.json`, "utf8"));
const normalize = (value) => String(value ?? "").trim().toLowerCase();
const isPublic = (record) => !["hidden", "private"].includes(normalize(record.visibility));
const litters = (await readData("litters")).filter(isPublic);
const listedLitters = new Set(litters.filter((litter) => litter.featuredAvailable === true ||
  (normalize(litter.status) === "current litter" && litter.availableDisplayMode === "current-litters")).map(({ slug }) => slug));
const puppies = (await readData("puppies")).filter((puppy) => isPublic(puppy) &&
  normalize(puppy.status) === "available" && listedLitters.has(puppy.litterSlug));
const profileHref = (puppy) => `/puppies/${puppy.slug}`;
const photoPath = (puppy) => resolveImageUrl(puppy.mainPhoto || puppy.image);
const preferredBreed = puppies.find(photoPath)?.breedSlug || puppies[0]?.breedSlug || "goldendoodle-puppies";

const server = createServer(async (request, response) => {
  try {
    const pathname = decodeURIComponent(new URL(request.url, "http://localhost").pathname);
    const file = resolve(dist, `.${pathname === path ? `${path}/index.html` : pathname}`);
    if (request.method !== "GET" || !file.startsWith(`${dist}${sep}`)) {
      response.writeHead(404).end();
      return;
    }
    const body = await readFile(file);
    response.writeHead(200, { "Content-Type": mime[extname(file)] || "application/octet-stream" }).end(body);
  } catch {
    response.writeHead(404).end();
  }
});

function observePerformance() {
  const { PerformanceObserver, performance } = window;
  const timings = window.availabilityTimings = { event: [], paint: [], listShifts: [] };
  const list = ".available-puppy-browser, #root > main > ul";
  new PerformanceObserver((records) => {
    for (const entry of records.getEntries()) {
      if (!entry.hadRecentInput && entry.sources.some(({ node }) => node?.closest?.(list))) {
        timings.listShifts.push(entry.value);
      }
    }
  }).observe({ type: "layout-shift", buffered: true });
  new PerformanceObserver((records) => {
    for (const entry of records.getEntries()) {
      if (entry.interactionId) timings.event.push(entry.duration);
    }
  }).observe({ type: "event", durationThreshold: 16 });
  document.addEventListener("click", (event) => {
    if (!event.isTrusted || !event.target.closest('[role="tab"]')) return;
    window.requestAnimationFrame(() => window.requestAnimationFrame(() => {
      timings.paint.push(performance.now() - event.timeStamp);
    }));
  }, true);
}

function layoutFrames() {
  return Array.from(document.querySelectorAll(".available-litter-group, .available-puppy-card, .available-puppy-card img"), (element) => {
    const { x, y, width, height } = element.getBoundingClientRect();
    return [x, y + window.scrollY, width, height];
  });
}

async function checkContent(page, breed) {
  const cards = await page.locator(".available-puppy-card").evaluateAll((elements) => elements.map((card) => ({
    href: card.querySelector("h3 a").getAttribute("href"),
    status: card.querySelector(".litter-puppy-status").textContent.trim().toLowerCase(),
    price: card.querySelector(".litter-puppy-price")?.lastChild.textContent || "",
    notes: Array.from(card.querySelectorAll(".puppy-listing-notes p"), (node) => node.textContent)
  })));
  const expected = puppies.filter((puppy) => puppy.breedSlug === breed).map((puppy) => {
    const note = puppy.personalityNote || puppy.description || "";
    return { href: profileHref(puppy), status: normalize(puppy.status), price: puppy.price || "",
      notes: [/personality notes (will|are)/i.test(note) ? "" : note, puppy.availabilityNote].filter(Boolean) };
  });
  const byHref = (a, b) => a.href.localeCompare(b.href);
  assert.deepEqual(cards.sort(byHref), expected.sort(byHref), "Rendered roster, status, price and descriptions match the local source records");
}

async function checkPhotos(page, origin, viewport) {
  const photos = page.locator(".available-puppy-card img");
  const firstRowSlots = viewport.width <= 760 ? 1 : 2;
  const initial = await photos.evaluateAll((images) => images.map((image) => ({
    href: image.closest("article").querySelector("h3 a").getAttribute("href"),
    src: image.getAttribute("src"),
    dimensions: [image.getAttribute("width"), image.getAttribute("height")],
    loading: image.loading,
    top: image.getBoundingClientRect().top,
    hasWebp: Boolean(image.closest("picture")?.querySelector('source[type="image/webp"][srcset]'))
  })));
  for (const [index, photo] of initial.entries()) {
    assert(photo.dimensions.every((dimension) => Number(dimension) > 0), `${photo.href} has explicit photo dimensions`);
    assert.equal(photo.src, photoPath(puppies.find((puppy) => profileHref(puppy) === photo.href)), `${photo.href} keeps its original fallback`);
    if (index === 0 || photo.top < viewport.height) assert.equal(photo.loading, "eager", `${photo.href} has eager above-fold loading`);
    if (index >= firstRowSlots && photo.top >= viewport.height) assert.equal(photo.loading, "lazy", `${photo.href} defers below-fold loading`);
    if (!photo.hasWebp && /^\/images\/.*\.(jpe?g|png)$/i.test(photo.src)) {
      const original = await stat(resolve(dist, `.${decodeURIComponent(photo.src)}`));
      assert(original.size <= originalPhotoBudget, `${photo.href} offers WebP for originals over 120 KiB`);
    }
  }
  return async () => {
    const chosen = await photos.evaluateAll((images) => Promise.all(images.map(async (image) => {
      image.loading = "eager";
      await image.decode();
      return image.currentSrc;
    })));
    let originals = 0;
    let variants = 0;
    for (const [index, source] of chosen.entries()) {
      const { hasWebp, href, src } = initial[index];
      if (!hasWebp) continue;
      const url = new URL(source);
      assert.equal(url.origin, origin, `${href} selects a local photo`);
      assert.equal(extname(url.pathname), ".webp", `${href} selects its WebP source`);
      const [original, variant] = await Promise.all([src, url.pathname].map((asset) => stat(resolve(dist, `.${decodeURIComponent(asset)}`))));
      assert(variant.size < original.size, `${href} WebP costs fewer bytes than its fallback`);
      originals += original.size;
      variants += variant.size;
    }
    return [originals, variants];
  };
}

let browser;
try {
  await readFile(`${dist}${path}/index.html`);
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const origin = `http://127.0.0.1:${server.address().port}`;
  browser = await chromium.launch({ headless: true });
  const staticPage = await browser.newPage({ javaScriptEnabled: false, serviceWorkers: "block" });
  await staticPage.route("**/*", (route) => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
  assert((await staticPage.goto(`${origin}${path}`)).ok(), "The availability route serves its built HTML");
  const links = await staticPage.locator('#root a[href^="/puppies/"]').evaluateAll((anchors) => anchors.map((a) => a.getAttribute("href")));
  assert.deepEqual(links.sort(), puppies.map(profileHref).sort(), "HTML lists every public available puppy without JavaScript");
  await staticPage.close();

  for (const { deviceScaleFactor, ...viewport } of [{ width: 390, height: 844, deviceScaleFactor: 2 }, { width: 1440, height: 900, deviceScaleFactor: 1 }]) {
    const page = await browser.newPage({ viewport, deviceScaleFactor, serviceWorkers: "block", reducedMotion: "reduce" });
    let releaseImages;
    const imagesBlocked = new Promise((resolve) => { releaseImages = resolve; });
    await page.route("**/*", async (route) => {
      const request = route.request();
      const url = new URL(request.url());
      if (url.origin !== origin || url.pathname.startsWith("/_vercel/") || request.method() !== "GET") return route.abort();
      if (request.resourceType() === "image") await imagesBlocked;
      return route.continue();
    });
    await page.addInitScript(observePerformance);
    try {
      await page.goto(`${origin}${path}?breed=${preferredBreed}`, { waitUntil: "domcontentloaded" });
      await page.locator(".available-puppy-browser").waitFor();
      await page.evaluate(() => document.fonts.ready);
      await checkContent(page, preferredBreed);
      const checkDecoded = await checkPhotos(page, origin, viewport);
      const before = await page.evaluate(layoutFrames);
      releaseImages();
      const [originalBytes, selectedBytes] = await checkDecoded();
      await page.waitForLoadState("load");
      await page.evaluate(() => new Promise((resolve) => window.requestAnimationFrame(() => window.requestAnimationFrame(resolve))));
      const after = await page.evaluate(layoutFrames);
      assert.equal(after.length, before.length);
      const maxMovement = Math.max(0, ...after.flatMap((box, index) => box.map((value, axis) => Math.abs(value - before[index][axis]))));
      assert(maxMovement <= 0.5, `Image decoding moved a puppy card, photo or litter group by ${maxMovement.toFixed(2)} px (budget 0.5 px)`);
      const shifts = await page.evaluate(() => window.availabilityTimings.listShifts);
      assert.deepEqual(shifts, [], "Puppy list and photos contribute zero measured layout shift");

      const tabs = await page.getByRole("tab").all();
      let clicks = 0;
      for (const tab of [...tabs, page.locator(`#available-puppy-tab-${preferredBreed}`)]) {
        if (await tab.getAttribute("aria-selected") === "true") continue;
        await tab.click();
        assert.equal(await tab.getAttribute("aria-selected"), "true");
        await checkContent(page, (await tab.getAttribute("id")).replace("available-puppy-tab-", ""));
        clicks += 1;
      }
      assert(clicks >= 2, "Measure at least two real breed changes");
      await page.waitForFunction((count) => window.availabilityTimings.paint.length === count, clicks);
      const { event, paint } = await page.evaluate(() => window.availabilityTimings);
      const longestEvent = Math.max(0, ...event);
      const longestPaint = Math.max(...paint);
      assert(longestEvent < interactionBudget && longestPaint < interactionBudget,
        `Availability interaction budget is <${interactionBudget} ms. Event Timing ${longestEvent} ms, paint proxy ${longestPaint.toFixed(1)} ms`);
      console.log(`${viewport.width}x${viewport.height} @ ${deviceScaleFactor}x: list/image layout shift 0, ${before.length} boxes moved at most ${maxMovement.toFixed(2)} px, ` +
        `longest Event Timing ${event.length ? `${longestEvent} ms` : "below reporting threshold"}, ` +
        `longest click-to-paint proxy ${longestPaint.toFixed(1)} ms, WebP ${selectedBytes}/${originalBytes} original bytes.`);
    } finally {
      releaseImages();
      await page.close();
    }
  }
  console.log(`Availability performance budget passed for ${puppies.length} prerendered puppy profiles. Lab interaction timings are an INP proxy.`);
} finally {
  await browser?.close();
  if (server.listening) await new Promise((resolve) => server.close(resolve));
}
