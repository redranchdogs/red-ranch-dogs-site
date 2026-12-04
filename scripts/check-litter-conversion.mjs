import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { setTimeout as delay } from "node:timers/promises";
import { URL } from "node:url";
import { chromium, webkit } from "playwright";

const readSource = (name) => JSON.parse(readFileSync(new URL(`../src/data/${name}.json`, import.meta.url), "utf8"));
const isPublic = (item) => !["private", "hidden"].includes(String(item.visibility || "public").trim().toLowerCase());
const litters = readSource("litters").filter(isPublic);
const puppies = readSource("puppies");
const parents = readSource("parents");
const puppiesFor = (litter) => puppies.filter((puppy) => isPublic(puppy) && puppy.litterSlug === litter.slug);
const availableFor = (litter) => puppiesFor(litter).filter((puppy) => puppy.status.trim().toLowerCase() === "available");
const current = litters.filter((litter) => litter.status === "Current Litter" && availableFor(litter).length > 1);
const upcoming = litters.find((litter) => litter.status === "Planned Litter" && litter.pregnancyConfirmed && litter.litterPriceConfirmed);
const planning = litters.find((litter) => litter.status === "Planned Litter" && !litter.pregnancyConfirmed && !litter.birthConfirmed);
const archived = litters.find((litter) => litter.status === "Previous Litter");
assert(current.length >= 2 && upcoming && planning && archived, "Expected current, confirmed upcoming, planning, and previous public litters.");

const currentCases = current.map((litter) => {
  const available = availableFor(litter);
  const prices = available.map((puppy) => Number(puppy.price?.replace(/[$,]/g, "")));
  const money = (amount) => new Intl.NumberFormat("en-US", {
    style: "currency", currency: "USD", minimumFractionDigits: Number.isInteger(amount) ? 0 : 2
  }).format(amount);
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  const price = prices.some((amount) => !Number.isFinite(amount) || amount <= 0)
    ? "Ask for pricing"
    : min === max ? money(min) : `${money(min)} to ${money(max)}`;
  return { litter, status: `${available.length} puppies available`, price, applyLabel: "Apply for a Puppy", showPuppies: true };
});
const realCases = [
  ...currentCases,
  { litter: upcoming, status: "Pregnancy confirmed", price: upcoming.priceRange, applyLabel: "Apply for the Waitlist", showPuppies: false },
  { litter: planning, status: "Planning", price: "Ask for pricing", applyLabel: "Apply for the Waitlist", showPuppies: false },
  { litter: archived, status: "Previous litter", price: null, applyLabel: "Apply for a Future Litter" }
];

const port = Number(process.env.LITTER_CONVERSION_PORT || 5355);
const base = `http://127.0.0.1:${port}`;
const server = spawn(process.execPath, ["node_modules/vite/bin/vite.js", "--host", "127.0.0.1", "--port", String(port), "--strictPort"], { stdio: "ignore" });

async function assertTarget(link, description) {
  await link.waitFor({ state: "visible" });
  const { width, height } = await link.boundingBox();
  assert(width >= 48 && height >= 48, `${description} tap target is ${width} × ${height}`);
}

async function checkPage(page, { litter, status, price, applyLabel, showPuppies }, excludedParentSlug) {
  await page.goto(`${base}/litters/${litter.slug}`, { waitUntil: "domcontentloaded", timeout: 30000 });
  await page.getByRole("heading", { level: 1, name: litter.name, exact: true }).waitFor();
  assert.equal(await page.locator(".litter-detail-status").textContent(), status);

  const priceFact = page.locator(".litter-detail-price dd");
  if (price === null) {
    assert.equal(await priceFact.count(), 0, "Closed litters do not show a litter price.");
    if (status === "Previous litter") {
      assert.equal(await page.locator(".litter-puppy-price").count(), 0, "Historical puppy cards do not show a sale price.");
    }
  } else {
    assert.equal((await priceFact.innerText()).replace(/\s*[-–]\s*/g, " to "), price);
  }
  if (litter.geneticMakeup?.length) {
    assert((await page.locator(".litter-about-aside h3").allTextContents()).includes("Pairing projections"));
  }

  const actions = page.locator(".litter-primary-cta-section");
  const earlyApply = actions.getByRole("link", { name: applyLabel, exact: true });
  const href = ["Previous litter", "Fully reserved"].includes(status) ? "/apply" : `/apply?litter=${encodeURIComponent(litter.slug)}`;
  await assertTarget(earlyApply, "Early apply");
  assert.equal(await earlyApply.getAttribute("href"), href);
  assert((await earlyApply.boundingBox()).y < 844, "The application starts within the mobile viewport.");
  const question = actions.getByRole("link", { name: "Ask a question", exact: true });
  await assertTarget(question, "Ask a question");
  assert.equal(await question.getAttribute("href"), "/contact");

  const health = page.locator(".litter-health-records");
  const healthGuide = health.getByRole("link", { name: "View Parent Profiles", exact: true });
  await assertTarget(healthGuide, "Health testing guide");
  assert.equal(await healthGuide.getAttribute("href"), "/parents");
  for (const slug of [litter.mamaSlug, litter.studSlug]) {
    const parent = parents.find((item) => item.slug === slug && isPublic(item));
    if (!parent) continue;
    const report = [...(parent.healthTestingLinks || []), ...(parent.geneticTestingLinks || [])]
      .find((link) => link.startsWith("https://my.embarkvet.com/dog/"));
    if (!report) continue;
    const link = health.getByRole("link", { name: `${parent.name}: Embark record`, exact: true });
    if (slug === excludedParentSlug) {
      assert.equal(await link.count(), 0, "Private parent records must stay off the litter page.");
      assert.equal(await page.locator(`a[href=${JSON.stringify(report)}]`).count(), 0);
    } else {
      await assertTarget(link, `${parent.name} health record`);
      assert.equal(await link.getAttribute("href"), report);
    }
  }

  const viewPuppies = actions.getByRole("link", { name: "View puppies", exact: true });
  if (showPuppies === true) {
    await assertTarget(viewPuppies, "View puppies");
    assert.equal(await viewPuppies.getAttribute("href"), "#litter-puppies");
    await viewPuppies.click();
    await page.waitForURL(`${base}/litters/${litter.slug}#litter-puppies`);
    await page.waitForFunction(() => {
      const target = document.querySelector("#litter-puppies");
      const bounds = target?.getBoundingClientRect();
      return bounds && bounds.top >= 0 && bounds.top < window.innerHeight / 2;
    });
  } else if (showPuppies === false) {
    assert.equal(await viewPuppies.count(), 0, "The puppy jump link is limited to open litters with available profiles.");
  }

  const stickyApply = page.locator(".sticky-mobile-cta a.button.primary");
  assert.equal(await stickyApply.textContent(), applyLabel);
  assert.equal(await stickyApply.getAttribute("href"), href);
  if (showPuppies) {
    await page.evaluate(() => window.scrollTo(0, 560));
    await page.locator(".sticky-mobile-cta.visible").waitFor();
    await assertTarget(stickyApply, "Sticky apply");
  }
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth), false, "No mobile horizontal overflow.");
}

function routeData(page, name, data) {
  return page.route(`${base}/src/data/${name}.json*`, (route) => route.fulfill({
    contentType: "application/javascript", body: `export default ${JSON.stringify(data)};`
  }));
}

try {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    if (server.exitCode !== null) throw new Error("Local Vite exited before the litter conversion checks could start.");
    try { if ((await fetch(base)).ok) break; } catch { /* Wait for local Vite. */ }
    if (attempt === 59) throw new Error("Local Vite did not become ready.");
    await delay(250);
  }

  for (const engine of [chromium, webkit]) {
    const browser = await engine.launch({ headless: true });
    try {
      const page = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce" });
      page.setDefaultTimeout(7000);
      const errors = [];
      page.on("pageerror", (error) => errors.push(error.message));
      await page.route("**/*", (route) => {
        const request = route.request();
        return new URL(request.url()).origin === base && ["GET", "HEAD"].includes(request.method())
          ? route.continue()
          : route.abort();
      });
      for (const scenario of realCases) await checkPage(page, scenario);

      const litter = current.find((item) => item.puppySlugs?.length && item.mamaSlug);
      assert(litter, "Expected a current litter with an explicit puppy roster and dam.");
      const absentPuppy = litter.puppySlugs[0];
      const reservedRoster = puppies.map((puppy) => (
        puppy.litterSlug === litter.slug ? { ...puppy, status: "Reserved" } : puppy
      ));
      await routeData(page, "puppies", reservedRoster);
      await checkPage(page, {
        litter, status: "Fully reserved", price: null, applyLabel: "Apply for a Future Litter", showPuppies: false
      });

      const [firstOpen, secondOpen] = availableFor(litter);
      const prices = puppies.map((puppy) => {
        if (puppy.slug === firstOpen.slug) return { ...puppy, price: "$2,800" };
        if (puppy.slug === secondOpen.slug) return { ...puppy, price: "" };
        return puppy;
      });
      await routeData(page, "puppies", prices);
      await checkPage(page, {
        ...currentCases.find((scenario) => scenario.litter === litter), price: "Ask for pricing"
      });

      const incompleteRoster = reservedRoster.filter((puppy) => puppy.slug !== absentPuppy);
      await routeData(page, "puppies", incompleteRoster);
      await routeData(page, "parents", parents.map((parent) => (
        parent.slug === litter.mamaSlug ? { ...parent, visibility: "private" } : parent
      )));
      await checkPage(page, {
        litter, status: "Availability pending", price: "Ask for pricing", applyLabel: "Apply for the Waitlist", showPuppies: false
      }, litter.mamaSlug);

      assert.deepEqual(errors, [], `${engine.name()} has no unhandled page errors.`);
      console.log(`Litter conversion passed in ${engine.name()} at 390 × 844 for ${realCases.length} public routes and three local fixtures.`);
    } finally {
      await browser.close();
    }
  }
} finally {
  if (server.exitCode === null) {
    const exited = new Promise((resolve) => server.once("exit", resolve));
    server.kill("SIGTERM");
    await Promise.race([exited, delay(3000)]);
  }
}
