import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
import { chromium } from "playwright";

const root = process.cwd();
const outputPath = path.join(root, "docs", "MOBILE_NAV_QA_REPORT.md");
const port = Number(process.env.MOBILE_NAV_QA_PORT || 5204);
const baseUrl = `http://127.0.0.1:${port}`;
const routes = [
  "/",
  "/puppy-guide",
  "/puppy-guide/new-puppy-checklist",
  "/puppies/current-litters",
  "/puppies/available",
  "/process/application-and-waitlist",
  "/penny-wyatt-spring-2026",
  "/whitley-waylon-april-2026",
  "/apply",
  "/contact",
];

function startDevServer() {
  return spawn(process.execPath, ["node_modules/vite/bin/vite.js", "--host", "127.0.0.1", "--port", String(port), "--strictPort"], {
    cwd: root,
    env: process.env,
    stdio: ["ignore", "pipe", "pipe"],
  });
}

async function waitForServer(server) {
  const started = Date.now();

  while (Date.now() - started < 20000) {
    if (server.exitCode !== null) {
      throw new Error(`Mobile nav QA server exited before startup at ${baseUrl}${serverOutput ? `\n${serverOutput.trim()}` : ""}`);
    }

    try {
      const response = await fetch(baseUrl);
      if (response.ok) return;
    } catch {
      // Keep polling while Vite starts.
    }

    await delay(400);
  }

  throw new Error(`Mobile nav QA server did not start at ${baseUrl}${serverOutput ? `\n${serverOutput.trim()}` : ""}`);
}

async function stopDevServer(server) {
  if (!server || server.exitCode !== null) return;

  const exited = new Promise((resolve) => server.once("exit", resolve));
  server.kill("SIGTERM");

  await Promise.race([
    exited,
    delay(3000).then(() => {
      if (server.exitCode === null) server.kill("SIGKILL");
    }),
  ]);
}

async function launchBrowser() {
  try {
    return await chromium.launch({ channel: "chrome", headless: true });
  } catch {
    return chromium.launch({ headless: true });
  }
}

async function auditRoute(page, route) {
  const consoleErrors = [];
  const pageErrors = [];
  page.on("console", (message) => {
    if (message.type() === "error") consoleErrors.push(message.text());
  });
  page.on("pageerror", (error) => pageErrors.push(error.message));

  const response = await page.goto(`${baseUrl}${route}`, { waitUntil: "networkidle", timeout: 20000 });
  await page.evaluate(() => window.scrollTo(0, Math.min(1200, document.body.scrollHeight / 3)));

  const buttonBeforeOpen = await page.locator(".premium-menu-button").boundingBox();
  await page.locator(".premium-menu-button").click();
  const isExpanded = await page.locator(".premium-menu-button").getAttribute("aria-expanded");
  const menuVisible = await page.locator("#mobile-primary-menu.open").isVisible();
  // The visible header siblings and the footer must not capture drawer focus.
  const firstLink = page.locator("#mobile-primary-menu nav a").first();
  // Verify the opening focus transfer before tabbing. Forcing focus here
  // races the drawer's first animation frame and can undo Shift+Tab.
  await page.waitForFunction(() =>
    document.activeElement === document.querySelector("#mobile-primary-menu nav a"), null, { timeout: 3000 });
  await page.keyboard.press("Shift+Tab");
  const reachedClose = await page.locator(".premium-menu-button").evaluate((button) => document.activeElement === button);
  await page.keyboard.press("Tab");
  const returnedToMenu = await firstLink.evaluate((link) => document.activeElement === link);
  const puppiesTrigger = page.locator(".mobile-menu-trigger", { hasText: "Puppies" });
  await puppiesTrigger.click();
  const submenuText = await page.locator("#mobile-nav-puppies").innerText();
  const puppyFinderLinkVisible = await page.locator("#mobile-nav-puppies a", { hasText: "Current Litters" }).isVisible();
  const puppyCategoryLinksVisible = await page.locator("#mobile-nav-puppies").getByRole("link", { name: "Available Puppies", exact: true }).isVisible()
    && await page.locator("#mobile-nav-puppies a", { hasText: "Upcoming Litters" }).isVisible();
  const puppyJourneyTrigger = page.locator(".mobile-menu-trigger", { hasText: "Getting Your Puppy" });
  await puppyJourneyTrigger.click();
  const puppyJourneyLinks = await page.locator("#mobile-nav-getting-your-puppy a").evaluateAll((links) => links.map((link) => ({
    href: link.getAttribute("href"),
    label: link.textContent.trim(),
  })));
  const resourcesTrigger = page.locator(".mobile-menu-trigger", { hasText: "Resources" });
  await resourcesTrigger.click();
  const resourceLinks = await page.locator("#mobile-nav-resources a").allTextContents();
  await page.locator(".premium-menu-button").click();
  const isClosed = await page.locator(".premium-menu-button").getAttribute("aria-expanded");

  const blockers = [];
  const warnings = [];

  if ((response?.status() || 0) >= 400) blockers.push(`HTTP status ${response.status()}`);
  if (!buttonBeforeOpen || buttonBeforeOpen.y < -1 || buttonBeforeOpen.y > 120) {
    blockers.push("Menu button is not reachable near the top of the mobile viewport after scrolling.");
  }
  if (isExpanded !== "true") blockers.push("Menu button did not report aria-expanded=true after tap.");
  if (!reachedClose || !returnedToMenu) blockers.push("Tab and Shift+Tab escaped the mobile menu.");
  if (!menuVisible) blockers.push("Mobile menu did not become visible after tap.");
  if (!puppyFinderLinkVisible || !puppyCategoryLinksVisible || !submenuText.includes("Previous Litters")) {
    blockers.push("Puppies submenu did not expose expected buyer links.");
  }
  const expectedPuppyJourneyLinks = [
    ["How It Works", "/process/how-it-works"],
    ["Pricing", "/process/pricing"],
    ["How the Waitlist Works", "/process/application-and-waitlist"],
    ["Current Waitlist", "/process/waitlist"],
    ["What Comes With Your Puppy", "/puppies/what-comes-with-your-puppy"],
    ["Pickup & Delivery", "/process/pickup-and-delivery"],
  ];
  const puppyJourneySignature = puppyJourneyLinks.map(({ href, label }) => `${label}|${href}`).join("||");
  const expectedPuppyJourneySignature = expectedPuppyJourneyLinks.map(([label, href]) => `${label}|${href}`).join("||");
  if (puppyJourneySignature !== expectedPuppyJourneySignature) {
    blockers.push(`Getting Your Puppy submenu changed unexpectedly: ${puppyJourneySignature || "missing"}.`);
  }
  if (resourceLinks.join("|") !== "Puppy Guide / Blog|Guardian Family Program|Guardian Application|Frequently Asked Questions|Coat Traits|Doodle Generations|Contact Us") {
    blockers.push(`Resources submenu changed unexpectedly: ${resourceLinks.join(" | ") || "missing"}.`);
  }
  if (isClosed !== "false") warnings.push("Menu button did not return aria-expanded=false after close tap.");
  if (pageErrors.length) blockers.push(`Page errors: ${pageErrors.slice(0, 3).join("; ")}`);
  if (consoleErrors.length) warnings.push(`Console errors: ${consoleErrors.slice(0, 3).join("; ")}`);

  return {
    blockers,
    route,
    status: response?.status() || 0,
    title: await page.title(),
    warnings,
  };
}

const server = startDevServer();
let serverOutput = "";
server.stdout.on("data", (chunk) => {
  serverOutput += chunk.toString();
});
server.stderr.on("data", (chunk) => {
  serverOutput += chunk.toString();
});

const results = [];
let browser;

try {
  await waitForServer(server);
  browser = await launchBrowser();
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });

  for (const route of routes) {
    const page = await context.newPage();
    results.push(await auditRoute(page, route));
    await page.close();
  }

  await context.close();
} finally {
  if (browser) await browser.close();
  await stopDevServer(server);
}

const blockers = results.filter((result) => result.blockers.length);
const warnings = results.filter((result) => result.warnings.length);
const generatedAt = new Date().toLocaleString("en-US", { timeZone: "America/Chicago" });
const lines = [
  "# Mobile Nav QA Report",
  "",
  `Generated: ${generatedAt} Central`,
  "",
  `Status: **${blockers.length ? "FAIL" : "PASS"}**`,
  "",
  "This audit opens buyer-critical routes at a phone viewport, scrolls down the page, taps the mobile menu, expands the Puppies submenu, confirms core buyer links are visible, and closes the menu again.",
  "",
  "## Blockers",
  "",
  blockers.length
    ? blockers.map((result) => `- ${result.route}: ${result.blockers.join(" | ")}`).join("\n")
    : "- None flagged.",
  "",
  "## Warnings",
  "",
  warnings.length
    ? warnings.map((result) => `- ${result.route}: ${result.warnings.join(" | ")}`).join("\n")
    : "- None flagged.",
  "",
  "## Checked Routes",
  "",
  "| Route | Status | Title |",
  "| --- | ---: | --- |",
  ...results.map((result) => `| ${result.route} | ${result.status} | ${result.title} |`),
  "",
].join("\n");

fs.writeFileSync(outputPath, lines);

console.log(`Mobile nav QA report written to ${path.relative(root, outputPath)}`);
console.log(`Status: ${blockers.length ? "FAIL" : "PASS"}`);

if (serverOutput && process.env.MOBILE_NAV_QA_DEBUG) {
  console.log(serverOutput);
}

if (blockers.length) {
  blockers.forEach((result) => console.error(`- ${result.route}: ${result.blockers.join(" | ")}`));
  process.exit(1);
}
