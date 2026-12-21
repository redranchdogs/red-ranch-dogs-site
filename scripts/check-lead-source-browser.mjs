import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { chromium, webkit } from "playwright";
import { createServer } from "vite";
import { attributionPage } from "../src/lead-source.mjs";

let baseUrl;
const screenshotDir = process.env.LEAD_SOURCE_SCREENSHOT_DIR;
const viewport = { width: 390, height: 844 };

async function localContext(browser, submissions, rejectOnce = new Set()) {
  const context = await browser.newContext({ viewport, hasTouch: true, serviceWorkers: "block", timezoneId: "America/Denver" });
  await context.route("**/*", async (route) => {
    const request = route.request();
    const url = new globalThis.URL(request.url());
    if (url.origin !== baseUrl) return route.abort();
    if (url.pathname !== "/api/forms") return route.continue();
    const payload = request.postDataJSON();
    submissions.push(payload);
    if (rejectOnce.delete(payload.formType)) {
      return route.fulfill({ status: 502, json: { message: "Fictional delivery failure. Please try again." } });
    }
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
  if (type === "newsletter") {
    await form.scrollIntoViewIfNeeded();
  } else {
    await form.locator('input[name="name"]').scrollIntoViewIfNeeded();
    await form.evaluate((element) => window.scrollBy({ top: element.getBoundingClientRect().top - 100, behavior: "instant" }));
  }
  await page.screenshot({ path: path.join(screenshotDir, `website-${type}-${engine}-390x844.png`) });
}

async function fillContact(form) {
  await form.locator('input[name="name"]').fill("Fictional Source Test");
  await form.locator('input[name="email"]').fill("source-fixture@example.test");
  await form.locator('input[name="phone"]').fill("254-555-0101");
}

async function checkTargets(form) {
  const smallTargets = await form.evaluate((element) => [...element.querySelectorAll(
    'input:not([type="hidden"]):not([type="checkbox"]):not([type="radio"]):not([name="companyWebsite"]), select, textarea, summary, button, .checkbox-line, .application-form-links a'
  )].flatMap((control) => {
    const { width, height, left, right } = control.getBoundingClientRect();
    if (!width || !height) return [];
    const textInput = control.matches("input, select, textarea");
    const fontSize = Number.parseFloat(window.getComputedStyle(control).fontSize);
    return width >= 48 && height >= 48 && left >= 0 && right <= window.innerWidth && (!textInput || fontSize >= 16)
      ? [] : [`${control.name || control.textContent.trim()} (${Math.round(width)}x${Math.round(height)}, ${fontSize}px)`];
  }));
  assert.deepEqual(smallTargets, [], "Form controls must be reachable, at least 48px and safe from input focus zoom.");
}

async function submit(form, submissions, type, status = "success") {
  const button = form.locator('button[type="submit"]');
  const before = submissions.length;
  const [request] = await Promise.all([
    form.page().waitForRequest((request) => request.url() === `${baseUrl}/api/forms`),
    button.tap()
  ]);
  const feedback = form.getByRole(status === "success" ? "status" : "alert");
  await feedback.waitFor();
  await form.page().waitForFunction(() => document.activeElement?.classList.contains("form-status"));
  const submitted = request.postDataJSON();
  assert.equal(submissions.length, before + 1);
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
    const rejectOnce = new Set();
    const context = await localContext(browser, submissions, rejectOnce);
    const page = await context.newPage();
    await page.goto(`${baseUrl}/?utm_source=instagram&utm_medium=paid_social&utm_campaign=fixture&utm_content=picture&utm_term=puppies&fbclid=meta-fixture&unrelated=excluded#hero`, {
      referer: "https://l.instagram.com/link?tracking=excluded"
    });
    const instagramReferrer = attributionPage(await page.evaluate(() => document.referrer));
    assert.equal(new globalThis.URL(instagramReferrer).origin, "https://l.instagram.com");
    await navigateInSite(page, "/contact");
    const contact = page.locator('form[data-form-type="contact"]');
    await screenshot(contact, engine, "contact");
    await checkTargets(contact);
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
    await checkTargets(application);
    const optionalDetails = application.locator("summary");
    await optionalDetails.tap();
    await checkTargets(application);
    await optionalDetails.tap();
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
    await checkTargets(stud);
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

    const guardianTab = await context.newPage();
    await guardianTab.goto(`${baseUrl}/guardian-program/application`);
    const guardian = guardianTab.locator('form[data-form-type="guardian"]');
    await screenshot(guardian, engine, "guardian");
    await checkTargets(guardian);
    await fillContact(guardian);
    await guardian.locator('input[name="location"]').fill("Fictional City");
    await guardian.locator('select[name="guardianType"]').selectOption("Female guardian");
    await guardian.locator('select[name="guardianDistance"]').selectOption("Within 30 minutes");
    await guardian.locator('select[name="housing"]').selectOption("Own home");
    await guardian.locator('select[name="fencedYard"]').selectOption("Yes");
    await guardian.locator('input[name="guardianAgreement"]').check();

    await page.goto(`${baseUrl}/?gclid=second-tab`);
    const readStored = () => page.evaluate(() => JSON.parse(window.localStorage.getItem("rrdAttributionV3")));
    await page.waitForFunction(() => window.localStorage.getItem("rrdAttributionV3")?.includes("second-tab"));
    const secondTabAttribution = await readStored();
    await page.reload();
    await page.locator('form[data-form-type="newsletter"]').waitFor();
    assert.deepEqual(await readStored(), secondTabAttribution, "Reloading a tagged page must not refresh attribution.");

    rejectOnce.add("guardian");
    const firstAttempt = await submit(guardian, submissions, "guardian", "error");
    assert.deepEqual(firstAttempt.attribution, secondTabAttribution, "An open form must use the latest touch from another tab.");

    await page.goto(`${baseUrl}/?ttclid=after-attempt`);
    await page.waitForFunction(() => window.localStorage.getItem("rrdAttributionV3")?.includes("after-attempt"));
    const retry = await submit(guardian, submissions, "guardian");
    assert.equal(retry.submissionId, firstAttempt.submissionId);
    assert.deepEqual(retry.attribution, firstAttempt.attribution, "A retry must keep the same attribution under the same ID.");

    const newsletter = page.locator('form[data-form-type="newsletter"]');
    await screenshot(newsletter, engine, "newsletter");
    await checkTargets(newsletter);
    await newsletter.locator('input[name="email"]').fill("source-fixture@example.test");
    const newsletterPayload = await submit(newsletter, submissions, "newsletter");
    assert.deepEqual(newsletterPayload.attribution.firstTouch, firstTouch);
    assert.equal(newsletterPayload.attribution.lastTouch.ttclid, "after-attempt");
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

    console.log(`${engine} passed at 390x844: five public forms, touch targets, status focus, cross-tab attribution, retry and privacy.`);
  } finally {
    await browser.close();
  }
}

const server = await createServer({ server: { host: "127.0.0.1", port: 0, strictPort: true } });
try {
  if (screenshotDir) await mkdir(screenshotDir, { recursive: true });
  await server.listen();
  baseUrl = `http://127.0.0.1:${server.httpServer.address().port}`;
  await checkBrowser(chromium);
  await checkBrowser(webkit);
} finally {
  await server.close();
}
