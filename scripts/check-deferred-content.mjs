import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { setTimeout as delay } from "node:timers/promises";
import { resolveImageReferences } from "../src/imageVersions.js";

// The dev server passes full records to React. Only the built preview exercises
// the split manifests, lazy route assets and network failure paths together.
export async function checkDeferredContent(browser, base, puppies) {
  const profiles = resolveImageReferences(puppies.filter(item =>
    !["private", "hidden"].includes(String(item.visibility).trim().toLowerCase())
  ));
  const galleries = new Map();
  for (const file of readdirSync("dist/assets/galleries")) {
    const data = JSON.parse(readFileSync(`dist/assets/galleries/${file}`, "utf8"));
    assert(!galleries.has(data.slug), "Duplicate profile gallery");
    galleries.set(data.slug, data);
  }
  for (const puppy of profiles) {
    const weeks = (puppy.weeklyPhotos || []).map(({ week, photos = [] }) => ({ week, photos }));
    const originals = new Set(weeks.flatMap(group => group.photos));
    const extras = (puppy.photos || []).filter(src => src && !originals.has(src));
    for (const photo of [puppy.mainPhoto || puppy.image, ...originals, ...extras].filter(Boolean)) {
      assert.doesNotMatch(photo, /collar[-_ ]*(id|reference)|id[-_ ]*collar/i, "No collar IDs in public photos");
    }
    if (!weeks.length && !extras.length) continue;
    const data = galleries.get(puppy.slug);
    assert.deepEqual(data?.weeks, weeks, `${puppy.slug}: preserve weekly originals and order`);
    assert.deepEqual(data.extras, extras, `${puppy.slug}: preserve extra photos`);
    galleries.delete(puppy.slug);
  }
  assert.equal(galleries.size, 0, "Only public profiles may emit galleries");

  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce" });
  page.setDefaultTimeout(6000);
  await page.route("**/*", route => route.request().url().startsWith(base + "/") ? route.continue() : route.abort());
  await page.goto(base + "/");
  const menu = page.locator("#mobile-primary-menu");
  await menu.waitFor({ state: "attached" });
  assert.equal(await menu.locator("a").count(), 0, "Do not render the closed menu on startup");
  const toggle = page.getByRole("button", { name: "Open menu" });
  await toggle.press("Enter");
  await menu.locator("a:focus").waitFor();
  await page.keyboard.press("Escape");
  await page.locator('.premium-menu-button[aria-expanded="false"]:focus').waitFor();
  assert.equal(await menu.getByRole("link").count(), 0, "Closed navigation is inert");

  let attempts = 0;
  await page.route("**/assets/galleries/*.json", async route => {
    attempts++;
    if (attempts === 1) return route.fulfill({ json: {} });
    if (attempts === 2) {
      const data = await (await route.fetch()).json();
      return route.fulfill({ json: { ...data, slug: "wrong-profile" } });
    }
    return route.continue();
  });
  await page.goto(base + "/puppies/whitley-sutton");
  for (let i = 1; i <= 2; i++) {
    await page.getByRole("alert").filter({ hasText: "Photos couldn’t load." }).waitFor();
    assert.equal(attempts, i);
    assert(await page.locator(".puppy-profile-heading h1").isVisible());
    assert.equal(await page.locator(".puppy-weekly-photo-group img").count(), 0);
    await page.getByRole("button", { name: "Try again" }).press("Enter");
  }
  await page.locator(".puppy-weekly-photo-group img").first().waitFor();
  assert.equal(attempts, 3);
  assert(await page.locator('#main-content [role="group"]:focus').count(), "Retry retains keyboard focus in the gallery");

  await page.route("**/assets/BreedEducation-*.js", route => route.abort(), { times: 1 });
  await page.goto(base + "/puppies/coat-traits");
  await page.getByRole("alert").filter({ hasText: "This page couldn’t load." }).waitFor();
  assert(await page.locator(".premium-header").isVisible(), "Navigation survives a failed route import");
  await page.getByRole("button", { name: "Reload page" }).click();
  await page.locator(".coat-guide").waitFor();

  await page.route("**/assets/PuppyGuide-*.js", async route => {
    await delay(1200);
    await route.continue();
  });
  await page.goto(base + "/puppy-guide/new-puppy-checklist#care-and-training", { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => {
    const target = document.querySelector(".guide-article-body #care-and-training");
    return target && target.getBoundingClientRect().top >= 0 && target.getBoundingClientRect().top < window.innerHeight;
  });
  await page.close();

  // At tablet widths the single-column frame stops at 460 CSS pixels.
  // A 2x screen should not download the full 1365px desktop portrait.
  const tablet = await browser.newPage({ viewport: { width: 768, height: 1024 }, deviceScaleFactor: 2 });
  await tablet.goto(base + "/");
  const src = await tablet.locator("#home-hero img").evaluate(async img => {
    await img.decode();
    return img.currentSrc;
  });
  assert.match(src, /-1080\.avif$/);
  await tablet.close();
  console.log("Verified public gallery history, recovery, keyboard focus and delayed guide navigation.");
}
