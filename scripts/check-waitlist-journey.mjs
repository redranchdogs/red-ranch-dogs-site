import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
import { chromium } from "playwright";
import { afterTwoYears, reservationRule, selectionWindow } from "../src/data/waitlistPolicy.js";

// Keep the core policy independently pinned even if the shared copy changes.
assert.match(reservationRule, /families we feel comfortable placing an available puppy with.*first to pay the deposit officially reserves that puppy/i);
assert.match(selectionWindow, /two years from your deposit date to choose a puppy/i);
assert.match(afterTwoYears, /remove you from the online waitlist.*lose your place in line.*reach out later to use your deposit/i);

const port = Number(process.env.WAITLIST_JOURNEY_PORT || 5298);
const origin = `http://127.0.0.1:${port}`;
const server = spawn(process.execPath, ["node_modules/vite/bin/vite.js", "--host", "127.0.0.1", "--port", String(port), "--strictPort"], { stdio: "ignore" });
let browser;
const body = (publicRows) => ({ source: { mode: "public-safe" }, updatedAt: "2026-10-02", publicRows });
const fixture = body([{ breed: "Bernedoodle", display_name: "Fixture Q.", status: "Active", show_publicly: "Yes" }]);

try {
  let ready = false;
  for (let attempt = 0; attempt < 60; attempt += 1) {
    try { ready = (await fetch(origin)).ok; } catch { /* local startup */ }
    if (ready) break;
    await delay(250);
  }
  assert(ready, "Local server did not start");
  browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await page.clock.install();
  let held;
  let mode = "hold";
  let requests = 0;
  await page.route("**/*", async (route) => {
    const url = route.request().url();
    if (!url.startsWith(origin)) return route.abort();
    if (url.endsWith("/api/waitlist")) {
      requests += 1;
      if (mode === "hold") { held = route; return; }
      if (mode === "network") return route.abort();
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(mode === "empty" ? body([]) : mode === "malformed" ? {} : mode === "invalid-row" ? body([{ breed: "Bernedoodle", display_name: {} }]) : fixture) });
    }
    if (route.request().method() !== "GET") throw new Error("Unexpected write request");
    return route.continue();
  });
  const noPositions = async () => {
    assert.equal(await page.locator(".public-waitlist-card").count(), 0, "Unverified names/ranks must not render");
    assert.equal(await page.locator(".process-status-strip").count(), 0, "Unverified counts must not render");
    assert.equal(await page.locator(".waitlist-updated").count(), 0, "Unverified timestamp must not render");
    assert.equal(await page.getByText("Elise M.", { exact: true }).count(), 0, "Bundled fallback must not render");
  };
  const load = async () => {
    held = null;
    await page.goto(`${origin}/process/waitlist`, { waitUntil: "domcontentloaded" });
  };
  await load();
  await page.getByText("Loading current waitlist…", { exact: true }).waitFor();
  await noPositions();
  for (let i = 0; !held && i < 40; i += 1) await delay(25);
  assert(held, "Request must be intercepted");
  await held.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ message: "unavailable" }) });
  await page.getByRole("alert").waitFor();
  await noPositions();
  assert.equal(await page.locator(".note-panel").getByRole("link", { name: "Contact Us" }).getAttribute("href"), "/contact");

  const beforeRetry = requests;
  mode = "hold";
  held = null;
  await page.getByRole("button", { name: "Retry", exact: true }).click();
  await page.getByText("Loading current waitlist…", { exact: true }).waitFor();
  await noPositions();
  for (let i = 0; !held && i < 40; i += 1) await delay(25);
  assert(held);
  await held.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(fixture) });
  await page.getByText("Fixture Q.", { exact: true }).waitFor();
  assert.equal(await page.locator(".public-waitlist-card li").count(), 1);
  assert.equal(await page.locator(".public-waitlist-card ol").count(), 0, "Waitlist names render in an unnumbered list");
  assert.equal((await page.locator(".public-waitlist-card li").innerText()).trim(), "Fixture Q.");
  assert.equal(await page.locator(".public-waitlist-card li span").count(), 0, "Position numbers must not render beside waitlist names");
  assert.equal(requests - beforeRetry, 1, "Retry should make one fresh GET");
  assert.equal(await page.getByText("Elise M.", { exact: true }).count(), 0);

  for (mode of ["malformed", "invalid-row", "network"]) {
    await load();
    await page.getByRole("alert").waitFor();
    await noPositions();
  }
  mode = "hold";
  await load();
  await page.getByText("Loading current waitlist…", { exact: true }).waitFor();
  await page.clock.fastForward(16000);
  await page.getByRole("alert").waitFor();
  await noPositions();

  mode = "empty";
  await load();
  await page.getByText("No public waitlist positions are listed right now.", { exact: true }).waitFor();
  assert.equal(await page.locator(".public-waitlist-card").count(), 0);
  assert.equal(await page.locator(".process-status-strip").count(), 1, "Verified empty feed may show zero counts");
  assert.equal(await page.getByRole("alert").count(), 0, "Empty success must not imply failure");
  for (const path of [
    "/process/waitlist", "/process/application-and-waitlist", "/process/how-it-works", "/process/pricing",
    "/apply", "/process/faq", "/puppy-guide/what-happens-after-you-apply-for-a-puppy",
    "/puppies/goldendoodle-puppies", "/puppies/cavapoo-puppies", "/puppies/bernedoodle-puppies", "/"
  ]) {
    await page.goto(origin + path);
    const main = page.locator("main");
    // Include answers inside collapsed FAQ disclosures as well as the page copy.
    await main.getByText(selectionWindow, { exact: false }).first().waitFor({ state: "attached" });
    const copy = await main.textContent();
    assert(copy.includes(afterTwoYears), `${path} must explain both loss of position and later deposit use`);
    if (path !== "/process/waitlist") assert(copy.includes(reservationRule), `${path} needs the reservation rule`);
    if (path === "/process/how-it-works" || path === "/process/application-and-waitlist") {
      assert.equal(await main.locator(".step-number, .streamlined-process-list.is-numbered").count(), 0,
        "Reserving a puppy and joining the waitlist are separate choices");
    }
    if (path === "/process/faq") assert.match(copy, /pass, you keep your place in line until two years from your original deposit date/i);
    assert.doesNotMatch(copy, /no expiry|never expires|forfeit|lose (?:your|the) deposit|all puppy payments are considered/i);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth), false, `Overflow on ${path}`);
  }
  await page.locator(".home-litter-options, .home-ready-puppy-row").first().waitFor();
  assert(!(await page.locator("main").innerText()).includes("All current puppies have families"));
  for (const width of [320, 390, 768, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    const paragraphs = page.locator(".waitlist-steps p");
    assert.equal(await paragraphs.count(), 4);
    const clipped = await paragraphs.evaluateAll(nodes => nodes.some(node =>
      node.clientHeight === 0 || node.scrollHeight > node.clientHeight || node.scrollWidth > node.clientWidth
    ));
    assert(!clipped, `Homepage hides reservation or waitlist text at ${width}px`);
  }
  await page.goto(origin + "/puppies");
  await page.locator(".listing-status-strip").getByText(/families contacted in deposit order/i).waitFor();
  // Read all answers, including the ones collapsed by default.
  await page.goto(origin + "/process/faq");
  await page.locator(".grouped-faq").waitFor();
  const primary = await page.locator(".grouped-faq").textContent();
  // Exercise the site's fallback copy without changing the FAQ source.
  await page.route(origin + "/src/data/faqs.json*", route => route.fulfill({
    contentType: "application/javascript", body: "export default [];"
  }));
  await page.goto(origin + "/process/faq");
  await page.getByText("Can I choose my own puppy?", { exact: true }).waitFor();
  const backup = await page.locator(".grouped-faq").textContent();
  const timing = "Waitlist families pick their puppy when the puppies are between 2 and 4 weeks old, in deposit order.";
  for (const text of [primary, backup]) {
    assert(text.includes(timing), "Both FAQ sources must explain when waitlist families choose their puppy.");
  }
  for (const sentence of [reservationRule, selectionWindow, afterTwoYears]) {
    assert(backup.includes(sentence), "The backup answers must preserve the same rules.");
  }
  assert.doesNotMatch(backup, /forfeit|lose (?:your|the) deposit|all puppy payments are considered/i);
  for (const text of [primary, backup]) {
    assert.match(text, /three business days.*optional.*skipping it doesn’t void genetic coverage/i);
    assert.match(text, /two years from the day you take possession.*life-threatening or prevent.*companion pet/i);
    assert.match(text, /within seven calendar days of diagnosis/i);
    assert.match(text, /11:59 PM CT on the 14th calendar day after that date.*first handoff we offer/);
    assert.match(text, /\$500 deposit, deducted once.*original payment method within 14 calendar days/);
    assert.match(text, /actually paid.*cancel remaining installments.*default.*section 7/);
    assert.match(text, /Families always pay Red Ranch Dogs by Zelle \(adam@redranchdogs\.com\) for delivery and transport.*never count toward your puppy’s balance/);
    assert.doesNotMatch(text, /vet visit required|training treats/i);
  }
  console.log("Waitlist journey passed with synthetic rows, failure and retry states, 12 routes and the backup FAQ. No external requests or writes.");
} finally {
  if (browser) await browser.close();
  if (server.exitCode === null) {
    const exited = new Promise((resolve) => server.once("exit", resolve));
    server.kill("SIGTERM");
    await Promise.race([exited, delay(3000).then(() => server.exitCode === null && server.kill("SIGKILL"))]);
  }
}
