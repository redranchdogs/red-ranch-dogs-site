import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { chromium, webkit } from "playwright";
import { attributionPage } from "../src/lead-source.mjs";

const port = Number(process.env.LEAD_SOURCE_BROWSER_PORT || 5328);
const baseUrl = `http://127.0.0.1:${port}`;
const screenshotDir = process.env.LEAD_SOURCE_SCREENSHOT_DIR;
const viewport = { width: 390, height: 844 };

async function waitForServer() {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    try {
      if ((await fetch(baseUrl)).ok) return;
    } catch {
      // Keep polling the local preview.
    }
    await delay(200);
  }
  throw new Error("Lead source browser server did not start.");
}

async function localContext(browser, submissions) {
  const context = await browser.newContext({ viewport, hasTouch: true });
  await context.route("**/*", async (route) => {
    const request = route.request();
    const url = new globalThis.URL(request.url());
    if (url.origin !== baseUrl) return route.abort();
    if (url.pathname !== "/api/forms") return route.continue();
    const payload = request.postDataJSON();
    submissions.push(payload);
    return route.fulfill({
      status: 200,
      json: { message: "Thank you. We received your submission.", submissionId: payload.submissionId }
    });
  });
  return context;
}

async function screenshot(form, engine, type) {
  if (!screenshotDir) return;
  const page = form.page();
  await page.evaluate(() => document.fonts.ready);
  const name = form.locator('input[name="name"]');
  await name.scrollIntoViewIfNeeded();
  await form.evaluate((element) => window.scrollBy({ top: element.getBoundingClientRect().top - 100, behavior: "instant" }));
  await page.waitForFunction((formType) => {
    const formElement = document.querySelector(`form[data-form-type="${formType}"]`);
    const top = formElement?.getBoundingClientRect().top;
    return top >= 70 && top <= 160;
  }, type);
  await page.screenshot({ path: path.join(screenshotDir, `website-${type}-${engine}-390x844.png`) });
}

async function fillContact(form) {
  await form.locator('input[name="name"]').fill("Fictional Source Test");
  await form.locator('input[name="email"]').fill("source-fixture@example.test");
  await form.locator('input[name="phone"]').fill("254-555-0101");
}

async function submit(form, submissions, type) {
  const button = form.locator('button[type="submit"]');
  const bounds = await button.boundingBox();
  assert(bounds?.height >= 48 && bounds?.width >= 48, `${type} submit must be at least 48px by 48px.`);
  const [request] = await Promise.all([
    form.page().waitForRequest((request) => request.url() === `${baseUrl}/api/forms`),
    button.click()
  ]);
  await form.locator(".form-status.success").waitFor();
  const submitted = request.postDataJSON();
  assert.equal(submitted.formType, type);
  assert.equal(submissions.at(-1).submissionId, submitted.submissionId);
  return submitted;
}

async function navigateInSite(page, route) {
  await page.locator(`a[href="${route}"]:visible`).first().evaluate((link) => link.click());
  await page.waitForURL(`${baseUrl}${route}`);
}

async function checkBrowser(browserType) {
  const submissions = [];
  const browser = await browserType.launch({ headless: true });
  const engine = browserType.name();

  try {
    const context = await localContext(browser, submissions);
    const page = await context.newPage();
    await page.goto(`${baseUrl}/?utm_source=instagram&utm_medium=paid_social&utm_campaign=fixture&utm_content=picture&utm_term=puppies&fbclid=meta-fixture&unrelated=excluded#hero`, {
      referer: "https://l.instagram.com/link?tracking=excluded"
    });
    const instagramReferrer = attributionPage(await page.evaluate(() => document.referrer));
    assert.equal(new globalThis.URL(instagramReferrer).origin, "https://l.instagram.com");
    await navigateInSite(page, "/contact");
    const contact = page.locator('form[data-form-type="contact"]');
    await screenshot(contact, engine, "contact");
    await fillContact(contact);
    await contact.locator('textarea[name="message"]').fill("Fictional attribution check.");
    const contactPayload = await submit(contact, submissions, "contact");
    const firstTouch = contactPayload.attribution.firstTouch;
    assert.deepEqual(firstTouch, {
      utm_source: "instagram", utm_medium: "paid_social", utm_campaign: "fixture", utm_content: "picture", utm_term: "puppies",
      fbclid: "meta-fixture", referrer: instagramReferrer, landing_page: `${baseUrl}/`, captured_at: firstTouch.captured_at
    });
    assert(Date.parse(firstTouch.captured_at) > 0, "Must record a real first acquisition time.");
    assert.deepEqual(contactPayload.attribution.lastTouch, firstTouch);
    assert.equal(contactPayload.firstFbclid, firstTouch.fbclid);
    assert.equal(contactPayload.currentUrl, `${baseUrl}/contact`);

    await navigateInSite(page, "/apply");
    const application = page.locator('form[data-form-type="application"]');
    await screenshot(application, engine, "application");
    await fillContact(application);
    await application.locator('input[name="preferredBreed"][value="Cavapoo"]').check();
    await application.locator('input[name="processAgreement"]').check();
    await application.locator('input[name="signature"]').fill("Fictional Source Test");
    const applicationPayload = await submit(application, submissions, "application");
    assert.deepEqual(applicationPayload.attribution, contactPayload.attribution);

    await page.goto(`${baseUrl}/stud-services?ttclid=video-fixture`, { referer: "https://vm.tiktok.com/stud" });
    const tiktokReferrer = attributionPage(await page.evaluate(() => document.referrer));
    assert.equal(new globalThis.URL(tiktokReferrer).origin, "https://vm.tiktok.com");
    const stud = page.locator('form[data-form-type="stud"]');
    await screenshot(stud, engine, "stud");
    await fillContact(stud);
    await stud.locator('textarea[name="studGoals"]').fill("Fictional stud interest.");
    await stud.locator('input[name="femaleDogName"]').fill("Fictional dog");
    await stud.locator('input[name="femaleDogBreed"]').fill("Goldendoodle");
    await stud.locator('select[name="brucellosisStatus"]').selectOption("Will complete before service");
    await stud.locator('input[name="studPolicyAgreement"]').check();
    const studPayload = await submit(stud, submissions, "stud");
    assert.deepEqual(studPayload.attribution.firstTouch, firstTouch);
    assert.equal(studPayload.attribution.lastTouch.ttclid, "video-fixture");
    assert.equal(studPayload.attribution.lastTouch.referrer, tiktokReferrer);
    assert.equal(studPayload.attribution.lastTouch.landing_page, `${baseUrl}/stud-services`);
    assert.equal(studPayload.lastTtclid, "video-fixture");
    assert.equal(studPayload.fbclid, "", "Do not combine click IDs from separate visits in the current-touch fields.");
    await context.close();

    const privateContext = await localContext(browser, submissions);
    await privateContext.addInitScript(() => {
      Object.defineProperty(window.navigator, "globalPrivacyControl", { value: true });
    });
    const privatePage = await privateContext.newPage();
    await privatePage.goto(`${baseUrl}/contact?gclid=opt-out-fixture`);
    const optedOut = privatePage.locator('form[data-form-type="contact"]');
    await fillContact(optedOut);
    await optedOut.locator('textarea[name="message"]').fill("Fictional privacy check.");
    const privatePayload = await submit(optedOut, submissions, "contact");
    assert.equal(privatePayload.attribution, undefined);
    assert.equal(privatePayload.gclid, "");
    assert.equal(privatePayload.currentUrl, `${baseUrl}/contact`);
    assert.equal(await privatePage.evaluate(() => window.localStorage.getItem("rrdAttributionV3")), null);
    await privateContext.close();

    console.log(`${engine} passed at 390x844: all three forms, acquisition persistence, privacy preference and 48px submit targets.`);
  } finally {
    await browser.close();
  }
}

const server = spawn(process.execPath, ["node_modules/vite/bin/vite.js", "--host", "127.0.0.1", "--port", String(port), "--strictPort"], { stdio: "ignore" });
try {
  if (screenshotDir) await mkdir(screenshotDir, { recursive: true });
  await waitForServer();
  await checkBrowser(chromium);
  await checkBrowser(webkit);
} finally {
  if (server.exitCode === null) {
    const exited = new Promise((resolve) => server.once("exit", resolve));
    server.kill("SIGTERM");
    await Promise.race([exited, delay(3000)]);
    if (server.exitCode === null) server.kill("SIGKILL");
  }
}
