import { canonicalArchiveHref } from "./litter-archive-routes.mjs";
import assert from "node:assert/strict";
import fs from "node:fs";
import { spawn } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
import { URL } from "node:url";
import { chromium } from "playwright";
import { listsOnAvailablePuppyPages } from "../src/litterCardAvailability.js";
import { displayLitters } from "../src/litterDisplay.js";
import { resolveImageUrl } from "../src/imageVersions.js";
import { guidePath, guideArticles, articlePath } from "../src/data/puppyGuide.js";

for (const file of ["src/styles.css", "src/puppyGuide.css"]) {
  assert.doesNotMatch(fs.readFileSync(file, "utf8"), /(?:linear|radial|conic)-gradient\s*\(/i, `${file}: use solid backgrounds`);
}

const isPublic = (p) => !["private", "hidden"].includes(String(p.visibility || "public").trim().toLowerCase());
const sourceFiles = ["puppies", "litters", "parents", "previousLitters", "breeds"].map((name) => `src/data/${name}.json`);
const before = sourceFiles.map((file) => fs.readFileSync(file));
const [puppies, sourceLitters, parents, archives, breeds] = before.map((data) => JSON.parse(data).filter(isPublic));
const litters = displayLitters(sourceLitters, puppies);
const available = puppies.filter((p) => String(p.status).trim().toLowerCase() === "available");
const listed = puppies.filter((p) => listsOnAvailablePuppyPages(p, litters.find((l) => l.slug === p.litterSlug)));
const parentRoutes = ["/parents", "/parents/mamas", "/parents/studs", "/parents/goldendoodle-parents", "/parents/cavapoo-parents", "/parents/bernedoodle-parents"];
const port = Number(process.env.SITE_COHESION_PORT || 5352);
const base = process.env.SITE_COHESION_BASE_URL || `http://127.0.0.1:${port}`;
const server = process.env.SITE_COHESION_BASE_URL ? null : spawn(process.execPath, ["node_modules/vite/bin/vite.js", "--host", "127.0.0.1", "--port", String(port), "--strictPort"], { stdio: "ignore" });
const screenshotDir = process.env.SITE_COHESION_SCREENSHOT_DIR;
if (screenshotDir) fs.mkdirSync(screenshotDir, { recursive: true });
const errors = [];
let browser;
let checks = 0;
async function visit(page, route) {
  if (process.env.CI) console.log(`Checking ${route}`);
  await page.goto(`${base}${route}`);
  await page.locator("h1").waitFor();
  await page.evaluate(() => Promise.race([document.fonts.ready, new Promise((_, reject) => window.setTimeout(() => reject(new Error("Timed out loading page fonts")), 15000))]));
  assert.equal(await page.locator("h1").count(), 1, `${route}: one page title`);
  const overflow = await page.locator(".guide-article-header h1, .guide-card h3, .breed-program-body h2, .previous-puppy-photo-card h3, .litter-primary-fact dd, .doodle-generation-card, .generation-card-topline").evaluateAll((items) =>
    items.filter((el) => el.scrollWidth > el.clientWidth + 1).map((el) => el.innerText)
  );
  assert.deepEqual(overflow, [], `${route}: names and facts fit their own containers`);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth), false, `${route}: no horizontal page overflow`);
  assert.equal(await page.getByRole("heading", { name: /page not found|get you back on track/i }).count(), 0, `${route}: real page, not fallback`);
  checks += 1;
}
async function fullPhoto(card, selector, puppy) {
  const img = card.locator(selector);
  await img.scrollIntoViewIfNeeded();
  await img.evaluate((el) => {
    // Read the real image without waiting for Chromium's lazy-load scheduling.
    el.loading = "eager";
    return Promise.race([
      el.decode(),
      new Promise((_, reject) => window.setTimeout(() => reject(new Error(`Timed out decoding ${el.getAttribute("src")}`)), 15000))
    ]);
  });
  assert.equal(new URL(await img.getAttribute("src"), base).pathname, new URL(resolveImageUrl(puppy.mainPhoto || puppy.image), base).pathname);
  const frame = await img.evaluate((el) => {
    const r = el.getBoundingClientRect(), b = el.closest("article").querySelector(".litter-puppy-status").getBoundingClientRect();
    return { ratio: r.width / r.height, natural: el.naturalWidth / el.naturalHeight, gap: r.top - b.top, fit: window.getComputedStyle(el).objectFit, bar: b.height };
  });
  assert(Math.abs(frame.ratio - frame.natural) < .005, `${puppy.slug}: unaltered photo ratio`);
  assert.equal(frame.fit, "contain");
  assert(Math.abs(frame.gap) < 1 && frame.bar <= 38, "Slim status overlays the top of the photo");
}
async function cardSurface(card) {
  assert.equal(await card.evaluate((el) => window.getComputedStyle(el).borderRadius), "12px");
  assert.equal(await card.evaluate((el) => window.getComputedStyle(el).backgroundColor), "rgb(255, 250, 240)");
}
try {
  for (let i = 0; i < 60; i += 1) {
    try { if ((await fetch(base)).ok) break; } catch { /* Wait for local test server. */ }
    if (i === 59) throw new Error("Site cohesion test server not ready");
    await delay(250);
  }
  browser = await chromium.launch({ headless: true });
  for (const width of [320, 390, 430, 768, 980, 981, 1440]) {
    console.log(`Checking site cohesion at ${width}px.`);
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    page.on("pageerror", (e) => errors.push(e.message));
    await visit(page, "/");
    assert.equal(await page.locator(".home-ready-puppy-card").count(), listed.length);
    for (const puppy of listed) {
      const card = page.locator(".home-ready-puppy-card").filter({ has: page.getByRole("heading", { name: puppy.name, exact: true }) });
      assert.equal(await card.locator(".litter-puppy-status").innerText(), "AVAILABLE");
      await cardSurface(card);
      await fullPhoto(card, ".home-ready-puppy-photo img", puppy);
      const apply = card.getByRole("link", { name: `Apply for ${puppy.name}`, exact: true });
      assert.equal(await apply.getAttribute("href"), `/apply?interest=${encodeURIComponent(puppy.slug)}`);
      assert((await apply.boundingBox()).height >= 48);
      assert.equal(await apply.evaluate((el) => window.getComputedStyle(el).backgroundColor),
        listed.length === 1 ? "rgb(148, 31, 23)" : "rgba(0, 0, 0, 0)");
      assert.equal(await card.locator(".home-ready-puppy-photo").getAttribute("href"), `/puppies/${puppy.slug}`);
      assert.equal(await card.locator(".home-ready-puppy-price").innerText(), puppy.price);
    }
    if (screenshotDir && listed.length && [390, 1440].includes(width)) await page.locator(".home-ready-strip-section").screenshot({ path: `${screenshotDir}/home-${width}.png`, style: ".premium-header,.sticky-mobile-cta,.skip-link{visibility:hidden!important}" });
    for (const breed of breeds) {
      await visit(page, breed.route);
      if (breed.adultSizes) {
        const rows = await page.locator(".breed-size-table tbody tr").evaluateAll((rows) =>
          rows.map((row) => Array.from(row.cells, (cell) => cell.textContent)));
        assert.deepEqual(rows, breed.adultSizes.map(({ label, range }) => [label, range]));
        const graph = JSON.parse(await page.locator('script[data-schema="red-ranch-dogs-schema"]').textContent())["@graph"];
        const faq = graph.find((node) => node["@type"] === "FAQPage");
        assert.equal(graph.find((node) => node["@type"] === "WebPage").mainEntity["@id"], faq["@id"]);
        const answers = await page.locator(".breed-questions details").evaluateAll((entries) =>
          entries.map((item) => [item.querySelector("summary").textContent, item.querySelector("p").textContent]));
        assert.deepEqual(faq.mainEntity.map((q) => [q.name, q.acceptedAnswer.text]),
          answers.filter(([, answer]) => !answer.includes("$")), `${breed.route}: markup matches the visible non-price FAQs`);
        if (breed.slug === "bernedoodle-puppies") {
          const pricing = JSON.parse(fs.readFileSync("src/data/pricing.json", "utf8"));
          const micro = pricing.find((item) => item.breed === breed.name).items.find((item) => item.startsWith("Micro "));
          assert.ok(answers.some(([question, answer]) => question.includes("price") && answer.includes(micro.split(": ")[1])));
        }
        if (screenshotDir && [390, 1440].includes(width)) {
          await page.locator(".breed-size-guide-section").screenshot({ path: `${screenshotDir}/${breed.slug}-sizes-${width}.png` });
        }
      }
      const expected = available.filter((p) => p.breedSlug === breed.slug);
      assert.equal(await page.locator(".breed-puppy-card").count(), expected.length);
      for (const puppy of expected) {
        const card = page.locator(".breed-puppy-card").filter({ has: page.getByRole("heading", { name: puppy.name, exact: true }) });
        await cardSurface(card);
        await fullPhoto(card, ".litter-puppy-portrait img", puppy);
        const text = await card.innerText();
        for (const fact of [puppy.breed, puppy.gender || puppy.sex, puppy.collarColor, puppy.price, puppy.birthDate || puppy.born, puppy.litter || puppy.litterName, puppy.goHomeDate || puppy.goHome, puppy.estimatedAdultWeight || puppy.size].filter(Boolean)) assert(text.includes(fact), `${puppy.slug}: preserve ${fact}`);
        assert.equal(await card.getByRole("link", { name: "View Puppy", exact: true }).getAttribute("href"), `/puppies/${puppy.slug}`);
        assert.equal(await card.locator("figcaption,.status-badge,.puppy-reserved-ribbon").count(), 0);
        if (screenshotDir && puppy.slug === "penn" && [390, 1440].includes(width)) await card.screenshot({ path: `${screenshotDir}/breed-penn-${width}.png` });
      }
    }
    for (const route of parentRoutes) {
      await visit(page, route);
      const nav = page.getByRole("navigation", { name: "Parent dog categories" });
      assert.equal(await nav.locator('[aria-current="page"]').count(), 1);
      assert.equal(await nav.locator('[aria-current="page"]').getAttribute("href"), route);
      for (const card of await page.locator(".parent-profile-card").all()) {
        await cardSurface(card);
        for (const link of await card.locator(".parent-profile-link").all()) assert((await link.boundingBox()).height >= 48, `${route} at ${width}px: 48px profile action target`);
      }
    }
    await visit(page, "/puppies/doodle-generations");
    assert.equal(await page.locator(".doodle-generation-grid h3").count(), 4);
    for (const route of [guidePath, ...guideArticles.map(articlePath)]) {
      await visit(page, route);
      for (const card of await page.locator(".guide-card").all()) await cardSurface(card);
      const articles = guideArticles.filter((article) => articlePath(article) !== route);
      assert.deepEqual(await page.locator("a.guide-card").evaluateAll((links) => links.map((link) => link.getAttribute("href"))), articles.map(articlePath), "One link per guide card");
      for (const link of await page.locator(".guide-card,.guide-cta a,.guide-related-links a,.guide-section-heading > a,.guide-contents nav a,.puppy-guide .button").all()) assert((await link.boundingBox()).height >= 44, "Guide action target");
    }
    await page.close();
  }
  const page = await browser.newPage({ viewport: { width: 390, height: 900 } });
  for (const litter of litters.filter((l) => ["lulu-bram-fall-2026", "kylie-ranger-late-summer-2026"].includes(l.slug))) {
    await visit(page, `/litters/${litter.slug}`);
    const portraits = page.locator(".litter-parent-portrait");
    assert.equal(await portraits.count(), 2);
    for (let i = 0; i < 2; i += 1) {
      const slug = [litter.mamaSlug, litter.studSlug][i];
      const portrait = portraits.nth(i);
      const isPublicParent = parents.some((p) => p.slug === slug);
      assert.equal(await portrait.evaluate((el) => el.tagName), isPublicParent ? "A" : "DIV");
      assert.equal(await portrait.getAttribute("href"), isPublicParent ? `/parents/${slug}` : null);
      await portrait.locator("img").evaluate((el) => Promise.race([el.decode(), new Promise((_, reject) => window.setTimeout(() => reject(new Error("Timed out decoding parent portrait")), 15000))]));
    }
  }
  const movedLitters = ["lulu-bram-fall-2026", "evie-waylon-october-2026", "beatrix-enzo-planned-2026"];
  for (const route of ["/puppies/previous-litters", "/previous-litters-goldendoodles"]) {
    await visit(page, route);
    if (route === "/puppies/previous-litters") {
      await page.getByRole("button", { name: "Goldendoodles", exact: true }).click();
    }
    for (const slug of movedLitters) {
      const href = `/litters/${slug}`;
      assert.equal(await page.locator(`.previous-litter-card a[href="${href}"]`).count(), 1, `${route}: one archive link to ${href}`);
    }
  }
  assert.equal(await page.locator(".previous-litter-card").getByText("Ginny's Van Life Litter", { exact: true }).count(), 0, "Archive cards omit theme names");
  for (const [route, theme] of [
    ["/litters/whitley-wyatt-november-2026", "New Year's Litter"],
    ["/litters/kylie-ranger-late-summer-2026", "Moonlit Manor"],
    ["/ginny-butch-spring-2026", "Ginny's Van Life Litter"],
    ["/litters/daisy-waylon-october-2026", null],
  ]) {
    await visit(page, route);
    const card = page.locator(".litter-theme");
    assert.equal(await card.count(), theme ? 1 : 0, `${route}: show only a verified theme`);
    if (theme) assert.equal(await card.locator("strong").innerText(), theme);
  }
  for (const width of [320, 390, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await visit(page, "/litters/luna-rose-sundance-december-2026");
    const previous = litters.find(litter => litter.slug === "luna-rose-sundance-december-2026").status === "Previous Litter";
    const theme = page.locator(".litter-detail-title-block .litter-theme");
    const badge = page.locator(".litter-detail-title-block .litter-detail-status");
    assert.equal(await theme.innerText(), "Our litter theme: Princess Bride");
    assert.equal(await badge.textContent(), previous ? "Previous litter" : "Waitlist Pending");
    const a = await theme.boundingBox(), b = await badge.boundingBox();
    assert(a.x >= 0 && a.x + a.width <= width && a.y + a.height <= b.y,
      `Princess Bride has a separate line above the status at ${width}px`);
    assert.equal(await page.locator(".litter-primary-fact-emphasis").count(), previous ? 1 : 2, "Archive keeps size and drops price");
  }
  await page.setViewportSize({ width: 320, height: 568 });
  for (const route of ["/june-waylon", "/phoebe-fynn-2"]) {
    await visit(page, route);
  }
  await page.setViewportSize({ width: 390, height: 900 });
  const archiveHrefs = [...new Set(puppies.filter((p) => !litters.some((l) => l.slug === p.litterSlug)).map((p) => `/${p.litterSlug}`).filter((href) => archives.some((a) => a.href === href)))];
  assert.equal(archiveHrefs.length, 4, "Regression covers all remaining repaired archives");
  for (const archive of archives) {
    await visit(page, archive.href);
    const rawNames = [...(archive.puppies || []), ...(archive.puppyPhotos || []).map(({ name }) => name),
      ...(archive.weeklyPuppyPhotos || []).flatMap(({ photos }) => photos.map(({ name }) => name))];
    const target = canonicalArchiveHref(archive.href);
    await page.waitForURL(`${base}${target}`);
    const archiveCards = page.locator(target === archive.href
      ? ".previous-puppy-section .previous-puppy-photo-card" : ".litter-puppy-list .litter-puppy-profile");
    assert.equal(await archiveCards.count(), new Set(rawNames.map((name) => name.trim().toLowerCase())).size, `${archive.href}: full archive roster`);
    for (const name of new Set(rawNames)) {
      assert.equal(await archiveCards.getByRole("heading", { name, exact: true }).count(), 1);
    }
    const expectedWeeklyPhotos = (archive.weeklyPuppyPhotos || []).reduce((total, group) => total + group.photos.length, 0);
    assert.equal(await page.locator(".previous-weekly-photo-list .gallery-photo-button").count(), expectedWeeklyPhotos);
  }
  await visit(page, "/whitley-waylon-april-2026");
  const minnow = page.locator(".previous-puppy-photo-card").getByRole("link", { name: "View Minnow", exact: true });
  const minnowHref = await minnow.getAttribute("href");
  await minnow.click();
  await page.waitForURL(`**${minnowHref}`);
  assert((await page.locator(".puppy-weekly-photo-group").count()) > 0, "Archived puppy links retain photo history");
  await page.goBack();
  const photos = page.locator(".previous-weekly-photo-group").first().locator(".gallery-photo-button");
  const weeklyPhoto = photos.first();
  await weeklyPhoto.click();
  const gallery = page.getByRole("dialog");
  await gallery.waitFor();
  const close = gallery.getByRole("button", { name: "Close photo gallery" });
  const previous = gallery.getByRole("button", { name: "Previous photo" });
  const next = gallery.getByRole("button", { name: "Next photo" });
  const focused = (locator) => locator.evaluate((el) => el === document.activeElement);
  const counter = gallery.getByRole("status");
  const total = await photos.count();
  assert(total > 1 && await previous.isDisabled() && await focused(close));
  const image = gallery.getByRole("img");
  const firstSrc = await image.getAttribute("src");
  await next.click();
  assert.equal(await image.getAttribute("src"), await photos.nth(1).locator("img").getAttribute("src"));
  await previous.click();
  assert.equal(await image.getAttribute("src"), firstSrc);
  await page.keyboard.press("Tab");
  assert(await focused(next));
  for (let index = 2; index <= total; index++) {
    await page.keyboard.press("Enter");
    assert.equal(await counter.innerText(), `${index} / ${total}`);
  }
  assert(await next.isDisabled() && await focused(close), "Focus stays in the gallery at the last photo");
  await page.keyboard.press("Shift+Tab");
  assert(await focused(previous));
  for (let index = total - 1; index >= 1; index--) {
    await page.keyboard.press("Enter");
    assert.equal(await counter.innerText(), `${index} / ${total}`);
  }
  assert(await previous.isDisabled() && await focused(close), "Focus stays in the gallery at the first photo");
  await page.keyboard.press("Escape");
  await gallery.waitFor({ state: "hidden" });
  await page.waitForFunction(() => document.activeElement === document.querySelector(".previous-weekly-photo-group .gallery-photo-button"));

  const single = parents.find((parent) => parent.mainPhoto && !(parent.photos?.length > 1));
  if (single) {
    await visit(page, `/parents/${single.slug}`);
    await page.locator(".parent-gallery-section .gallery-photo-button").click();
    await gallery.waitFor();
    assert.equal(await gallery.getByRole("button").count(), 1, "A single portrait needs only a close button");
    await page.keyboard.press("Tab");
    assert(await focused(close));
    await close.click();
    await gallery.waitFor({ state: "hidden" });
  }
  await visit(page, "/parents/mamas");
  await page.getByRole("navigation", { name: "Parent dog categories" }).getByRole("link", { name: "Studs", exact: true }).click();
  await page.waitForURL("**/parents/studs");
  assert.equal(await page.locator('.parent-directory-nav [aria-current="page"]').textContent(), "Studs");
  await page.goBack(); await page.waitForURL("**/parents/mamas");
  assert.equal(await page.locator('.parent-directory-nav [aria-current="page"]').textContent(), "Mamas");
  assert.deepEqual(errors, []);
  sourceFiles.forEach((file, index) => assert(fs.readFileSync(file).equals(before[index]), "No source data changes"));
  console.log(`Site cohesion passed: ${checks} route/viewport checks, seven widths 320 to 1440px, home/breed full photos and facts, parent card surfaces and category navigation, guide targets, ${archiveHrefs.length} archive destinations and private-parent non-links. No form submissions.`);
} finally {
  await browser?.close();
  if (server && server.exitCode === null) {
    const exited = new Promise((resolve) => server.once("exit", resolve));
    server.kill("SIGTERM"); await Promise.race([exited, delay(3000)]);
    if (server.exitCode === null) server.kill("SIGKILL");
  }
}
