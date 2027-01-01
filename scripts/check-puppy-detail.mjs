import assert from "node:assert/strict";
import fs from "node:fs";
import { spawn } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
import { URL } from "node:url";
import { chromium } from "playwright";
import { listsOnAvailablePuppyPages, publicPuppyPrice } from "../src/litterCardAvailability.js";
import { displayLitters, isSelectedPuppy } from "../src/litterDisplay.js";
import { resolveImageUrl } from "../src/imageVersions.js";

const dataFile = "src/data/puppies.json";
const before = fs.readFileSync(dataFile);
const puppies = JSON.parse(before.toString("utf8")).filter((p) => !["private", "hidden"].includes(String(p.visibility || "public").toLowerCase()));
const publicRecord = (p) => !["private", "hidden"].includes(String(p.visibility || "public").trim().toLowerCase());
const sourceLitters = JSON.parse(fs.readFileSync("src/data/litters.json", "utf8")).filter(publicRecord);
const litters = displayLitters(sourceLitters, puppies);
const archives = JSON.parse(fs.readFileSync("src/data/previousLitters.json", "utf8")).filter(publicRecord);
const expectedLitterHref = (puppy) => litters.some((litter) => litter.slug === puppy.litterSlug)
  ? `/litters/${puppy.litterSlug}`
  : archives.find((archive) => archive.href === `/${puppy.litterSlug}`)?.href || "";
const statuses = new Set();
const sampled = puppies.filter((p) => {
  const key = String(p.status || "").trim().toLowerCase();
  if (["penn", "columbo", "sherlock"].includes(p.slug) || p.litterSlug === "beatrix-enzo-planned-2026" && key === "available" && !statuses.has("beatrix")) {
    if (p.litterSlug === "beatrix-enzo-planned-2026") statuses.add("beatrix");
    statuses.add(key); return true;
  }
  if (!statuses.has(key)) { statuses.add(key); return true; }
  return false;
});
const port = Number(process.env.PUPPY_DETAIL_PORT || 5338);
const base = process.env.PUPPY_DETAIL_BASE_URL || `http://127.0.0.1:${port}`;
const server = process.env.PUPPY_DETAIL_BASE_URL ? null : spawn(process.execPath, ["node_modules/vite/bin/vite.js", "--host", "127.0.0.1", "--port", String(port), "--strictPort"], { stdio: "ignore" });
const screenshotDir = process.env.PUPPY_DETAIL_SCREENSHOT_DIR;
if (screenshotDir) fs.mkdirSync(screenshotDir, { recursive: true });
let browser;
const errors = [];
let checked = 0;
async function assertStickyUnreachable(page, reason) {
  const bar = page.locator(".sticky-mobile-cta");
  await bar.waitFor({ state: "hidden" });
  assert.equal(await bar.getByRole("link").count(), 0, `${reason}: hidden links are outside the accessibility tree`);
  assert(await bar.locator("a").evaluateAll((links) => links.every((link) => {
    link.focus({ preventScroll: true });
    return document.activeElement !== link;
  })), `${reason}: hidden links cannot take keyboard focus`);
}

try {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    try { if ((await fetch(base)).ok) break; } catch { /* Wait for test server. */ }
    if (attempt === 59) throw new Error("Puppy detail test server did not become ready.");
    await delay(250);
  }
  browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ serviceWorkers: "block" });
  const allowedOrigin = new URL(base).origin;
  await context.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== allowedOrigin || !["GET", "HEAD"].includes(route.request().method()) || /^\/(?:api|_vercel)\//.test(url.pathname)) {
      return route.abort();
    }
    return route.continue();
  });
  for (const width of [320, 390, 430, 768, 980, 981, 1440]) {
    const page = await context.newPage();
    await page.setViewportSize({ width, height: 900 });
    page.on("pageerror", (error) => errors.push(error.message));
    const checkSet = width === 390 ? puppies : sampled;
    for (const puppy of checkSet) {
      await page.goto(`${base}/puppies/${puppy.slug}`);
      const card = page.locator(".puppy-profile-card");
      await card.waitFor();
      await page.evaluate(() => document.fonts.ready);
      assert.equal(await page.locator("h1").count(), 1, `${puppy.slug}: one h1`);
      assert.equal(await card.locator("h1").innerText(), puppy.name);
      const status = puppy.status || "Status to be announced";
      const normalized = status.trim().toLowerCase();
      const isAvailable = normalized === "available";
      const selected = ["reserved", "matched", "selected", "sold", "gone home"].includes(normalized);
      const primaryLabel = selected ? "Photos and pickup help" : isAvailable ? `Apply for ${puppy.name}` : "See available puppies";
      const primaryHref = selected ? "/process/pickup-and-delivery#photos-and-pickup" : isAvailable ? `/apply?interest=${encodeURIComponent(puppy.slug)}` : "/puppies/available";
      assert.equal(await card.locator(".litter-puppy-status").textContent(), ["reserved", "matched"].includes(normalized) ? "Reserved" : normalized === "available" ? "Available" : status);
      assert.equal(await card.locator(".puppy-profile-primary").textContent(), primaryLabel);
      assert.equal(await card.locator(".puppy-profile-primary").getAttribute("href"), primaryHref);
      assert.equal(await page.locator(".sticky-mobile-cta .primary").getAttribute("href"), primaryHref);
      assert.equal(await page.locator(".sticky-mobile-cta .primary").textContent(), primaryLabel);
      if (!isAvailable) {
        assert.equal(await card.locator('a[href^="/apply"]').count(), 0, "Returning families do not enter the application");
        assert.equal(await card.locator('a[href="/puppies/available"]').count(), 1, "Prospective family has a separate link");
      }
      const photo = puppy.mainPhoto || puppy.image;
      if (photo) {
        const img = card.locator("img");
        assert.equal(await img.getAttribute("alt"), `${puppy.name} - ${puppy.breed || "Breed to be announced"}`);
        await img.evaluate(/** @param {HTMLImageElement} el */ (el) => el.decode());
        assert.equal(await img.evaluate((el) => window.getComputedStyle(el).objectFit), "contain", "Real photos retain full frame");
        assert.equal(new URL(await img.getAttribute("src"), base).pathname, new URL(resolveImageUrl(photo), base).pathname, "Same source photo and approved cache-version alias");
      }
      const facts = await card.locator(".puppy-profile-facts").innerText();
      for (const value of [puppy.litter || puppy.litterName || "Litter to be announced", puppy.goHomeDate || puppy.goHome || "Go-home timing to be announced", puppy.birthDate || puppy.born, puppy.collarColor].filter(Boolean)) assert(facts.includes(value), `${puppy.slug}: preserve ${value}`);
      const puppyLitter = litters.find((litter) => litter.slug === puppy.litterSlug);
      const visiblePrice = publicPuppyPrice(puppy, puppyLitter);
      assert.equal(await card.locator(".puppy-profile-price").count(), visiblePrice ? 1 : 0);
      if (visiblePrice) assert((await card.locator(".puppy-profile-price").innerText()).includes(visiblePrice));
      if (!puppyLitter || /previous/i.test(puppyLitter.status)) assert.doesNotMatch(await card.innerText(), /\$\s*\d/, `${puppy.slug}: previous litter profile shows a dollar amount`);
      const hasInquiry = isAvailable && puppy.litterSlug === "beatrix-enzo-planned-2026";
      assert.equal(await card.locator(".puppy-profile-inquiry").count(), hasInquiry ? 1 : 0);
      if (hasInquiry) assert.equal(await card.locator(".puppy-profile-inquiry").getAttribute("href"), `/litters/${puppy.litterSlug}?interest=${encodeURIComponent(puppy.slug)}#beatrix-inquiry`);
      const expectedLitter = expectedLitterHref(puppy);
      const litterLink = card.getByRole("link", { name: "View Litter", exact: true });
      assert.equal(await litterLink.count(), expectedLitter ? 1 : 0);
      if (expectedLitter) assert.equal(await litterLink.getAttribute("href"), expectedLitter);
      assert.equal(await page.locator(".sticky-mobile-cta a").last().getAttribute("href"), selected ? "/puppies/available" : expectedLitter || "/puppies/current-litters");
      assert.equal(await card.locator(".litter-puppy-status").evaluate((el) => window.getComputedStyle(el).backgroundColor), isAvailable ? "rgb(43, 86, 61)" : ["reserved", "matched"].includes(normalized) ? "rgb(148, 31, 23)" : "rgb(232, 226, 216)", "Consistent truthful status colors");
      const note = puppy.personalityNote || puppy.description || "";
      const text = await card.innerText();
      if (note && !/personality notes (will|are)/i.test(note)) assert(text.includes(note), "Preserve personality note");
      if (puppy.availabilityNote && normalized !== "waitlist matching" && !puppyLitter?.archivedBySelection) {
        assert(text.includes(puppy.availabilityNote), `${puppy.slug}: preserve the approved availability note`);
      }
      if (selected) assert.doesNotMatch(text, /(?:^|\n)available\./i, `${puppy.slug}: selected profile must not advertise the puppy as available`);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth), false, `${puppy.slug}: page overflow ${width}`);
      assert.equal(await card.locator("h1,.puppy-profile-price,dd,.litter-puppy-status,.puppy-profile-primary").evaluateAll((els) => els.every((el) => el.scrollWidth <= el.clientWidth + 1)), true, `${puppy.slug}: clipped text ${width}`);
      for (const link of await card.locator("a").all()) assert((await link.boundingBox()).height >= 44, "44px action targets");
      if (screenshotDir && [390, 1440].includes(width) && ["penn", "sherlock"].includes(puppy.slug)) await card.screenshot({ path: `${screenshotDir}/${puppy.slug}-${width}.png` });
      checked += 1;
    }
    await page.close();
  }
  // Navigation only. Do not submit any application or production form.
  const page = await context.newPage();
  await page.setViewportSize({ width: 390, height: 900 });
  const availablePuppy = puppies.find((puppy) => String(puppy.status || "").trim().toLowerCase() === "available");
  // Changing one source puppy back to Available may also reopen the litter.
  // When every source litter is historical, follow the family-help link instead.
  const sample = server && !availablePuppy && puppies.find(puppy => sourceLitters.some(litter =>
    litter.slug === puppy.litterSlug && litter.status === "Current Litter"));
  const selectedPuppy = availablePuppy || (sample && { ...sample, status: "Available", availabilityNote: "Local test fixture only." })
    || puppies.find(puppy => isSelectedPuppy(puppy) && litters.some(litter => litter.slug === puppy.litterSlug));
  assert(selectedPuppy, "A public puppy with a litter is needed for navigation coverage");
  if (sample) {
    const fixture = JSON.parse(before.toString("utf8")).map((p) => p.slug === selectedPuppy.slug ? selectedPuppy : p);
    await page.route(`${base}/src/data/puppies.json*`, (route) => route.fulfill({ contentType: "application/javascript", body: `export default ${JSON.stringify(fixture)};` }));
  }
  await page.goto(`${base}/puppies/${selectedPuppy.slug}`);
  const card = page.locator(".puppy-profile-card");
  await card.locator(".puppy-profile-primary").click();
  await page.waitForURL(availablePuppy || sample ? `${base}/apply?interest=${encodeURIComponent(selectedPuppy.slug)}` : `${base}/process/pickup-and-delivery#photos-and-pickup`);
  await page.goBack();
  await card.waitFor();
  await card.getByRole("link", { name: "View Litter", exact: true }).click();
  await page.waitForURL(`**/litters/${selectedPuppy.litterSlug}`);
  await page.goBack();
  await card.waitFor();
  await page.goForward();
  await page.waitForURL(`**/litters/${selectedPuppy.litterSlug}`);
  if (sample) await page.unroute(`${base}/src/data/puppies.json*`);
  await page.goto(base);
  await page.locator(".sticky-mobile-cta").waitFor({ state: "attached" });
  await assertStickyUnreachable(page, "Homepage intro");
  await page.mouse.wheel(0, 650);
  const sticky = page.locator(".sticky-mobile-cta");
  const hasListedPuppies = puppies.some((puppy) =>
    listsOnAvailablePuppyPages(puppy, litters.find((litter) => litter.slug === puppy.litterSlug))
  );
  const browse = sticky.getByRole("link", {
    name: hasListedPuppies ? "See available puppies" : "Find your puppy",
    exact: true
  });
  await browse.waitFor();
  assert.equal(await browse.getAttribute("href"), "/puppies/available");
  await browse.focus();
  await page.keyboard.press("Tab");
  assert(await sticky.locator(".secondary").evaluate((link) => link === document.activeElement), "Visible sticky admits normal Tab navigation");
  const menuButton = page.locator(".premium-menu-button");
  await menuButton.click();
  await assertStickyUnreachable(page, "Open mobile menu");
  const menuApply = page.locator('#mobile-primary-menu a[href="/apply"]');
  assert.equal(await menuApply.count(), 1, "Show Apply only once in the mobile menu");
  assert(await menuApply.isVisible());
  await page.keyboard.press("Tab");
  assert(await page.evaluate(() => !!document.activeElement.closest(".premium-header")), "Tab stays inside open mobile navigation");
  await page.keyboard.press("Escape");
  await browse.waitFor();
  await browse.focus();
  await page.keyboard.press("Enter");
  await page.waitForURL(`${base}/puppies/available`);
  await page.goBack();
  await browse.waitFor();
  await page.setViewportSize({ width: 1440, height: 900 });
  await assertStickyUnreachable(page, "Desktop viewport");
  await page.setViewportSize({ width: 390, height: 900 });
  await browse.waitFor();
  await page.keyboard.press("Control+End");
  await page.evaluate(() => window.scrollTo({ top: document.body.scrollHeight, behavior: "instant" }));
  await assertStickyUnreachable(page, "Footer");
  assert.deepEqual(errors, []);
  assert(fs.readFileSync(dataFile).equals(before), "Test never modifies puppy source data");
  console.log(`Puppy detail QA passed: ${checked} route/viewport checks, ${puppies.length} public profiles, ${sampled.length} representative profiles at 320–1440px, full-frame real photos, preserved statuses/details/links, reserved family help, keyboard navigation and hidden sticky controls verified. No form submissions.`);
} finally {
  await browser?.close();
  server?.kill();
}
