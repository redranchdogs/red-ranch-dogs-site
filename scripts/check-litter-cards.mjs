import assert from "node:assert/strict";
import fs from "node:fs";
import { spawn } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
import { chromium } from "playwright";
import { litterCardAvailability, litterCardPrice } from "../src/litterCardAvailability.js";
import { displayLitters } from "../src/litterDisplay.js";

const current = { slug: "sample", status: "Current Litter", birthConfirmed: true };
const puppiesWith = (...statuses) => statuses.map((status, index) => ({ status, slug: `sample-${index}`, litterSlug: current.slug }));
/** @type {Array<[object, object[], string, string, string]>} */
const cases = [
  [current, [], "", "Availability pending", "neutral"],
  [{ ...current, litterAvailabilityConfirmed: true }, [], "", "Puppies available", "available"],
  [{ ...current, litterAvailabilityConfirmed: true, puppySlugs: ["missing"] }, [], "", "Availability pending", "neutral"],
  [{ ...current, puppySlugs: ["sample-0"], litterAvailabilityConfirmed: true }, puppiesWith("Reserved"), "", "Fully reserved", "reserved"],
  [{ ...current, puppySlugs: ["sample-0", "sample-1"] }, puppiesWith("Reserved", "Matched"), "", "Fully reserved", "reserved"],
  [current, puppiesWith("Reserved"), "", "Availability pending", "neutral"],
  [current, puppiesWith("Reserved", "Availability to be confirmed"), "", "Availability pending", "neutral"],
  [current, puppiesWith("Pending"), "", "Availability pending", "neutral"],
  [current, puppiesWith("Available", "Reserved"), "", "1 puppy available", "available"],
  [current, puppiesWith("Available", "Available", "Matched"), "", "2 puppies available", "available"],
  [current, puppiesWith("Waitlist matching", "Reserved"), "", "Waitlist matching", "neutral"],
  [current, puppiesWith("Waitlist Pending", "Waitlist Pending"), "", "Waitlist Pending", "neutral"],
  [current, puppiesWith("Available", "Waitlist Pending"), "", "1 puppy available", "available"],
  [{ status: "Planned Litter" }, [], "Planning", "Planning", "neutral"],
  [{ status: "Planned Litter", pregnancyConfirmed: true }, [], "Pregnancy confirmed", "Pregnancy confirmed", "neutral"],
  [{ status: "Planned Litter", birthConfirmed: true }, [], "Puppies born", "Availability pending", "neutral"],
  [{ ...current, puppySlugs: ["one", "missing"] }, [{ slug: "one", status: "Reserved" }], "", "Availability pending", "neutral"],
  [{ status: "Previous Litter" }, puppiesWith("Available"), "", "Previous litter", "neutral"]
];
for (const [litter, puppies, fallback, label, tone] of cases) {
  assert.deepEqual(litterCardAvailability(litter, puppies, fallback), { label, tone });
}

const priced = (status, price) => ({ status, price });
const exactPrice = (value) => ({ label: "Puppy price", value, isRange: false });
const awaitingProfiles = {
  ...current, publicListingStage: "awaiting-puppy-profiles", featuredAvailable: false,
  puppySlugs: [], priceRange: "$4,500", litterPriceConfirmed: true
};
/** @type {Array<[object, object[], object | null]>} */
const priceCases = [
  [current, [], null],
  [{ ...current, litterAvailabilityConfirmed: true, priceRange: "$3,200" }, [], null],
  [{ ...current, litterAvailabilityConfirmed: true, litterPriceConfirmed: true, priceRange: "$3,200" }, [], { label: "Litter price", value: "$3,200", isRange: false }],
  [{ ...current, litterPriceConfirmed: true, priceRange: "$3,200" }, [], null],
  [{ ...current, litterAvailabilityConfirmed: true, litterPriceConfirmed: true, priceRange: "From $3,200" }, [], null],
  [{ ...current, litterAvailabilityConfirmed: true, litterPriceConfirmed: true, priceRange: "$3,200" }, [priced("Available", "")], null],
  [current, [priced("Available", "$4,500")], exactPrice("$4,500")],
  [current, [priced(" available ", "$3200.00"), priced("Available", "$3,200")], exactPrice("$3,200")],
  [current, [priced("Available", "$2,800"), priced("Available", "$3,200")], { label: "Price range", value: "$2,800–$3,200", isRange: true }],
  [current, [priced("Available", "$3,200.50")], exactPrice("$3,200.50")],
  [current, [priced("Available", "$3,200"), priced("Reserved", "$2,800")], exactPrice("$3,200")],
  [current, [priced("Available", "$3,200"), priced("Availability to be confirmed", "$2,800")], exactPrice("$3,200")],
  [current, [priced("Reserved", "$2,800"), priced("Matched", "$2,800")], null],
  [current, [priced("Availability to be confirmed", "$2,800")], null],
  [current, [priced("Waitlist matching", "$2,800")], null],
  [current, [priced("Waitlist Pending", "$3,500")], null],
  [{ status: "Planned Litter", priceRange: "$3,200" }, [], null],
  [{ status: "Planned Litter", priceRange: "$4,500", litterPriceConfirmed: true }, [], null],
  [{ status: "Planned Litter", pregnancyConfirmed: true, priceRange: "$4,500" }, [], null],
  [{ status: "Planned Litter", pregnancyConfirmed: true, priceRange: "$4,500", litterPriceConfirmed: true }, [], exactPrice("$4,500")],
  [{ status: "Planned Litter", pregnancyConfirmed: true, birthConfirmed: true, priceRange: "$4,500", litterPriceConfirmed: true }, [], null],
  [awaitingProfiles, [], exactPrice("$4,500")],
  [{ ...awaitingProfiles, status: "Planned Litter" }, [], null],
  [{ ...awaitingProfiles, litterPriceConfirmed: false }, [], null],
  [{ ...awaitingProfiles, featuredAvailable: true }, [], null],
  [{ ...awaitingProfiles, puppySlugs: ["missing"] }, [], null],
  [awaitingProfiles, puppiesWith("Reserved"), null],
  [{ ...current, litterPriceConfirmed: true, featuredAvailable: false, priceRange: "$4,500" }, puppiesWith("Pending"), exactPrice("$4,500")],
  [{ ...current, litterPriceConfirmed: true, featuredAvailable: false, priceRange: "$4,500" }, puppiesWith("Pending", "Pending"), exactPrice("$4,500")],
  [{ ...current, featuredAvailable: false, priceRange: "$4,500" }, puppiesWith("Pending"), null],
  [{ ...current, litterPriceConfirmed: true, featuredAvailable: false, priceRange: "$4,500" }, puppiesWith("Pending", "Reserved"), null],
  [{ ...current, litterPriceConfirmed: true, featuredAvailable: false, priceRange: "$4,500" }, puppiesWith("Waitlist Pending"), null],
  [{ status: "Planned Litter", pregnancyConfirmed: true, priceRange: "$4,500", litterPriceConfirmed: true }, puppiesWith("Reserved"), null],
  [{ status: "Previous Litter" }, [priced("Available", "$3,200")], null],
  ...[undefined, "", "$0", "$-10", "$3,20", "USD 3200", "$2,800–$3,200", "From $3,200"].map(/** @returns {[object, object[], null]} */ (value) => [current, [priced("Available", value)], null]),
  [current, [priced("Available", "$3,200"), priced("Available", "")], null]
];
for (const [litter, puppies, expectedPrice] of priceCases) {
  assert.deepEqual(litterCardPrice(litter, puppies), expectedPrice);
}

const sourcePaths = ["src/data/puppies.json", "src/data/litters.json"];
const preimages = sourcePaths.map((file) => fs.readFileSync(file));
const isPublic = (item) => !["private", "hidden"].includes(String(item.visibility || "public").toLowerCase());
const publicPuppies = JSON.parse(preimages[0].toString("utf8")).filter(isPublic);
const publicLitters = displayLitters(JSON.parse(preimages[1].toString("utf8")).filter(isPublic), publicPuppies);
const expected = publicLitters.filter((litter) => litter.status === "Current Litter" && litter.breedSlug === "goldendoodle-puppies")
  .map((litter) => {
    const availability = litterCardAvailability(litter, publicPuppies.filter((puppy) => puppy.litterSlug === litter.slug));
    return [litter.name, availability.label, availability.tone, litterCardPrice(litter, publicPuppies.filter((puppy) => puppy.litterSlug === litter.slug))];
  });
const port = Number(process.env.LITTER_CARDS_PORT || 5326);
const base = process.env.LITTER_CARDS_BASE_URL || `http://127.0.0.1:${port}`;
async function schemaItems(page, type) {
  const schema = await page.locator('script[data-schema="red-ranch-dogs-schema"]').textContent();
  return JSON.parse(schema)["@graph"].find(node => node["@type"] === type)?.itemListElement || [];
}
const schemaPaths = async page => (await schemaItems(page, "ItemList")).map(item => new globalThis.URL(item.url).pathname);
const server = process.env.LITTER_CARDS_BASE_URL ? null : spawn(process.execPath, ["node_modules/vite/bin/vite.js", "--host", "127.0.0.1", "--port", String(port), "--strictPort"], { stdio: "ignore" });
let browser;
try {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    try { if ((await fetch(base)).ok) break; } catch { /* Wait for local Vite. */ }
    if (attempt === 59) throw new Error("Litter-card server did not become ready.");
    await delay(250);
  }
  browser = await chromium.launch({ headless: true });
  const errors = [];
  for (const width of [320, 390, 430, 768, 980, 981, 1440]) {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto(`${base}/puppies/current-litters?breed=goldendoodle-puppies`);
    await page.locator(".litter-browser-panel").waitFor();
    assert.deepEqual(await page.locator(".litter-browser-card h2").allTextContents(), expected.map(([name]) => name));
    await page.evaluate(() => document.fonts.ready);
    for (const [name, label, tone, price] of expected) {
      const card = page.locator(".litter-browser-card").filter({ has: page.getByRole("heading", { name, exact: true }) });
      assert.equal((await card.locator(".litter-availability-banner").innerText()).toLowerCase(), label.toLowerCase());
      assert.equal(await card.locator(`.litter-availability-banner.is-${tone}`).count(), 1);
      assert.equal(await card.locator(".litter-browser-card-status").count(), 0, "No duplicate Current Litter pill.");
      assert.equal(await card.locator(".litter-browser-card-body > p").count(), 0, "No card summary/update sentence.");
      const bounds = await card.boundingBox();
      const banner = await card.locator(".litter-availability-banner").boundingBox();
      assert(banner.width >= bounds.width - 3, `Banner not full width: ${name}, ${width}px`);
      assert(banner.height >= 54, `Banner too small: ${name}, ${width}px`);
      assert.equal(await card.locator(".litter-availability-banner").evaluate((el) => el.scrollWidth <= el.clientWidth + 1), true);
      assert.equal(await card.locator(".litter-card-price").count(), price ? 1 : 0, `Price visibility: ${name}`);
      if (price) {
        assert.equal(await card.locator(".litter-card-price strong").innerText(), price.value);
        const priceBounds = await card.locator(".litter-card-price").boundingBox();
        const textBounds = await card.locator(".litter-price-heading-text").boundingBox();
        assert(priceBounds.x >= textBounds.x + textBounds.width, `Price must stay right of title at ${width}px`);
        assert(priceBounds.y < textBounds.y + textBounds.height && priceBounds.y + priceBounds.height > textBounds.y, "Price shares title row");
        assert.equal(await card.locator("h2,.litter-browser-breed,.litter-card-price").evaluateAll((elements) => elements.every((el) => el.scrollWidth <= el.clientWidth + 1)), true, `No clipped price/title: ${name}, ${width}px`);
      }
    }
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth), false, `Overflow at ${width}px`);
    if (process.env.LITTER_CARDS_SCREENSHOT_DIR && expected.length) {
      fs.mkdirSync(process.env.LITTER_CARDS_SCREENSHOT_DIR, { recursive: true });
      await page.locator(".litter-browser-card").first().screenshot({ path: `${process.env.LITTER_CARDS_SCREENSHOT_DIR}/reserved-${width}.png` });
      const available = page.locator(".litter-browser-card.is-available").first();
      if (await available.count()) await available.screenshot({ path: `${process.env.LITTER_CARDS_SCREENSHOT_DIR}/available-${width}.png` });
    }
    if (expected.length) {
      const [currentName] = expected[0];
      const currentLitter = publicLitters.find((litter) => litter.name === currentName && litter.status === "Current Litter" && litter.breedSlug === "goldendoodle-puppies");
      const currentLink = page.locator(".litter-browser-card").first().getByRole("link", { name: "View litter", exact: true });
      assert.equal(await currentLink.getAttribute("href"), `/litters/${currentLitter.slug}`);
      await currentLink.click();
      await page.waitForURL(`**/litters/${currentLitter.slug}`);
      await page.goBack();
    }
    await page.getByRole("tab", { name: "Bernedoodles", exact: true }).click();
    await page.getByRole("tab", { name: "Bernedoodles", exact: true }).click();
    const empty = publicLitters.some(litter => litter.status === "Current Litter")
      ? "No current Bernedoodle litters are listed right now." : "No current litters are listed right now.";
    assert.equal(await page.getByRole("heading", { name: empty, exact: true }).count(), 1);
    await page.goBack();
    assert.equal(await page.locator(".litter-browser-card").count(), expected.length, "Back restores the prior selected breed.");
    await page.goto(`${base}/puppies/upcoming-litters?breed=cavapoo-puppies`);
    const maisieCard = page.locator(".litter-browser-card").filter({ has: page.getByRole("heading", { name: "Maisie + Wyatt", exact: true }) });
    await maisieCard.waitFor();
    assert.equal((await maisieCard.locator(".litter-availability-banner").innerText()).toLowerCase(), "pregnancy confirmed");
    assert.equal(await page.locator(".litter-browser-card-body > p").count(), 0);
    assert.equal(await maisieCard.locator(".litter-card-price strong").innerText(), "$4,500");
    assert.equal(await page.locator(".litter-card-price").count(), 1, "Only the approved Cavapoo price is shown");
    await page.getByRole("tab", { name: "Bernedoodles", exact: true }).click();
    await page.locator('.litter-browser-card a[href="/litters/tilly-cash"]').first().waitFor();
    assert.equal(await page.locator(".litter-card-price").count(), 0, "No speculative price for unconfirmed litters");
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth), false);
    await page.goto(`${base}/puppies/goldendoodle-puppies`);
    await page.locator(".golden-pairings").waitFor();
    const goldenCards = publicLitters.filter(litter => litter.breedSlug === "goldendoodle-puppies" && /current|planned|upcoming/i.test(litter.status));
    assert.equal(await page.locator(".litter-card.has-availability-banner").count(), goldenCards.length);
    assert.equal(await page.locator(".litter-card-heading > p").count(), 0);
    for (const card of await page.locator(".litter-card.has-availability-banner").all()) {
      const bounds = await card.boundingBox();
      const banner = await card.locator(".litter-availability-banner").boundingBox();
      assert(Math.abs(banner.x - bounds.x - 1) < 2 && Math.abs(banner.y - bounds.y - 1) < 2, `Legacy card banner clipped at ${width}px`);
      const name = await card.locator("h2").innerText();
      const litter = publicLitters.find((item) => item.name.toLowerCase() === name.toLowerCase());
      assert(litter, `Legacy card source found: ${name}`);
      const price = litterCardPrice(litter, publicPuppies.filter((puppy) => puppy.litterSlug === litter.slug));
      assert.equal(await card.locator(".litter-card-price").count(), price ? 1 : 0);
      assert.equal(await card.locator("dt").filter({ hasText: /^Price$/ }).count(), 0, "No duplicated or reserved price facts");
      if (price) assert.equal(await card.locator(".litter-card-price strong").innerText(), price.value);
    }
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth), false);
    await page.close();
  }
  if (server) {
    // The last selection leaves no Current cards. Use a new, uncurated
    // Bernedoodle litter so this cannot pass via a hand-maintained archive.
    const sample = {
      slug: "sample-pair", name: "Sample pair", breedSlug: "bernedoodle-puppies",
      breed: "Micro Bernedoodle", mama: "Sample mama", stud: "Sample stud",
      status: "Current Litter", birthConfirmed: true, birthDate: "December 17, 2026",
      puppySlugs: ["first", "second"], featuredAvailable: true,
      availabilityNote: "Puppies available.", priceRange: "$3,200"
    };
    const samplePups = [
      { name: "Second", slug: "second", birthOrder: 2, status: "Gone home" },
      { name: "First", slug: "first", birthOrder: 1, status: "Sold" }
    ].map(puppy => ({ ...puppy, litterSlug: sample.slug, breedSlug: sample.breedSlug, price: "$3,200" }));
    const pairings = [...publicLitters.filter(item => item.status !== "Current Litter"), sample];
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    page.on("pageerror", error => errors.push(error.message));
    for (const [file, records] of [["litters", pairings], ["puppies", [...publicPuppies, ...samplePups]]]) {
      await page.route(`${base}/src/data/${file}.json*`, route => route.fulfill({
        contentType: "application/javascript", body: `export default ${JSON.stringify(records)};`
      }));
    }
    await page.goto(base);
    await page.locator('.home-litter-options a.primary[href="/puppies/upcoming-litters"]').waitFor();
    assert.equal(await page.locator(".home-mama-link").count(), 0);
    await page.goto(`${base}/puppies/current-litters?breed=bernedoodle-puppies`);
    await page.getByRole("heading", { name: "No current litters are listed right now." }).waitFor();
    assert.deepEqual(await schemaPaths(page), []);
    await page.locator(".litter-browser-empty-link").click();
    await page.locator('.litter-browser-card a[href="/litters/tilly-cash"]').first().waitFor();
    assert((await schemaPaths(page)).includes("/litters/tilly-cash"));
    await page.goto(`${base}/puppies/bernedoodle-puppies`);
    await page.locator('main a[href="/litters/tilly-cash"]').first().waitFor();
    const breedList = await schemaPaths(page);
    assert(breedList.includes("/litters/tilly-cash") && !breedList.includes("/litters/sample-pair"));
    await page.goto(`${base}/previous-litters-bernedoodles`);
    await page.locator('.previous-litter-card a[href="/litters/sample-pair"]').first().waitFor();
    assert.equal((await schemaPaths(page)).filter(href => href === "/litters/sample-pair").length, 1);
    await page.locator('.previous-litter-card a[href="/litters/sample-pair"]').click();
    assert.equal(await page.locator(".litter-detail-status").textContent(), "Previous litter");
    assert.deepEqual(await schemaPaths(page), ["/puppies/first", "/puppies/second"]);
    assert((await schemaItems(page, "BreadcrumbList")).at(-2).item.endsWith("/puppies/previous-litters"));
    assert.deepEqual(await page.locator(".litter-puppy-profile h2").allTextContents(), ["First", "Second"]);
    assert.doesNotMatch(await page.locator("main").innerText(), /puppies available|\$\s*\d/i);
    for (const puppy of samplePups) {
      await page.goto(`${base}/puppies/${puppy.slug}`);
      const card = page.locator(".puppy-profile-card");
      assert.equal(await card.locator(".litter-puppy-status").textContent(), puppy.status);
      assert.doesNotMatch(await card.innerText(), /\$\s*\d/i);
      assert.equal(await page.locator('main a[href^="/apply"], .sticky-mobile-cta a[href^="/apply"]').count(), 0);
      await page.goto(`${base}/apply?interest=${puppy.slug}`);
      await page.getByRole("heading", { name: "Puppy Application", exact: true }).waitFor();
      assert.equal(await page.locator('input[name="puppySlug"], input[name="litterSlug"], .application-puppy-price').count(), 0);
    }
    await page.goto(`${base}/apply?litter=sample-pair`);
    await page.getByRole("heading", { name: "Apply for a Similar Litter" }).waitFor();
    assert.equal(await page.locator(".application-puppy-price").count(), 0);
    await page.close();

    // Test alternate prices/statuses via a local-only response fixture. Never
    // change the source records or intercept a production response.
    const litterFixture = JSON.parse(preimages[1].toString("utf8"));
    const example = litterFixture.find((litter) => litter.slug === "evie-waylon-october-2026");
    Object.assign(example, { status: "Current Litter", archivePuppyProfiles: false });
    for (const scenario of ["range", "missing-price", "fully-reserved"]) {
      const fixture = JSON.parse(preimages[0].toString("utf8"));
      if (scenario === "fully-reserved") {
        for (const puppy of fixture.filter(item => item.litterSlug === example.slug)) {
          puppy.availabilityNote = "Waitlist pending. Contact us for details.";
        }
      } else {
        const syntheticPuppy = fixture.find((item) => item.slug === "evie-orange-collar-boy");
        syntheticPuppy.status = "Available";
        fixture.find((puppy) => puppy.slug === "columbo").status = "Available";
      }
      for (const puppy of fixture.filter((item) => item.litterSlug === "evie-waylon-october-2026" && item.status === "Available")) {
        if (scenario === "range" && puppy.name === "Moran") puppy.price = "$2,800";
        if (scenario === "missing-price" && puppy.name === "Moran") puppy.price = "";
      }
      for (const width of [320, 390, 768]) {
        const page = await browser.newPage({ viewport: { width, height: 900 } });
        await page.route(`${base}/src/data/puppies.json*`, (route) => route.fulfill({
          contentType: "application/javascript", body: `export default ${JSON.stringify(fixture)};`
        }));
        await page.route(`${base}/src/data/litters.json*`, (route) => route.fulfill({
          contentType: "application/javascript", body: `export default ${JSON.stringify(litterFixture)};`
        }));
        await page.goto(`${base}/puppies/current-litters?breed=goldendoodle-puppies`);
        const card = page.locator(".litter-browser-card").filter({ has: page.getByRole("heading", { name: "Evie + Waylon", exact: true }) });
        if (scenario === "fully-reserved") {
          await page.locator(".litter-browser-panel").waitFor();
          assert.equal(await card.count(), 0, "A complete selected roster leaves Current Litters");
          for (const route of ["/puppies/previous-litters", "/previous-litters-goldendoodles"]) {
            await page.goto(base + route);
            if (route === "/puppies/previous-litters") await page.getByRole("button", { name: "Goldendoodles", exact: true }).click();
            const link = page.locator(`.previous-litter-card a[href="/litters/${example.slug}"]`);
            await link.first().waitFor();
            assert.equal(await link.count(), 1, "Keep one canonical archive card");
          }
          await page.locator(`.previous-litter-card a[href="/litters/${example.slug}"]`).click();
          assert.equal(await page.locator(".litter-detail-status").innerText(), "Previous litter");
          assert.equal(await page.locator(".litter-puppy-list .litter-puppy-card").count(), example.puppySlugs.length);
          assert.equal(await page.locator('.litter-primary-cta-section a.primary').getAttribute("href"), "/apply");
          assert.equal(await page.locator(".litter-puppy-price,.litter-card-price").count(), 0);
          await page.locator(".litter-puppy-primary").first().click();
          const profile = page.locator(".puppy-profile-card");
          assert.equal(await profile.locator(".litter-puppy-status").textContent(), "Reserved");
          assert.doesNotMatch(await profile.innerText(), /waitlist pending|\$\s*\d/i);
          await page.close();
          continue;
        }
        await card.waitFor();
        await page.evaluate(() => document.fonts.ready);
        assert.equal(await card.locator(".litter-card-price").count(), scenario === "range" ? 1 : 0);
        if (scenario === "range") {
          assert.equal(await card.locator(".litter-card-price strong").innerText(), "$2,800–$3,200");
          assert.equal(await card.locator("h2,.litter-browser-breed,.litter-card-price").evaluateAll((elements) => elements.every((el) => el.scrollWidth <= el.clientWidth + 1)), true, `Range layout at ${width}px`);
        }
        await page.close();
      }
    }
  }
  assert.deepEqual(errors, [], "No runtime errors.");
  sourcePaths.forEach((file, index) => assert.deepEqual(fs.readFileSync(file), preimages[index], `${file} remains unchanged.`));
  console.log(`Litter cards passed: ${cases.length} status cases and ${priceCases.length} price cases; 320–1440px banners and right-aligned actionable prices; exact counts and neutral pending states; no reserved/unknown prices; removed summaries; reserved links; repeated breed selection and Back; upcoming and breed-page cards; source records unchanged.`);
} finally {
  await browser?.close();
  if (server && server.exitCode === null) {
    const exited = new Promise((resolve) => server.once("exit", resolve));
    server.kill("SIGTERM");
    await Promise.race([exited, delay(3000)]);
    if (server.exitCode === null) server.kill("SIGKILL");
  }
}
