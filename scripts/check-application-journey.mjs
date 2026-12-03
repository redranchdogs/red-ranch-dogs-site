import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { URL } from "node:url";
import { setTimeout as delay } from "node:timers/promises";
import { chromium, webkit } from "playwright";

const port = Number(process.env.APPLICATION_JOURNEY_PORT || 5230);
const baseUrl = `http://127.0.0.1:${port}`;
const browserType = process.env.APPLICATION_JOURNEY_BROWSER === "webkit" ? webkit : chromium;

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function startDevServer() {
  return spawn(process.execPath, ["node_modules/vite/bin/vite.js", "--host", "127.0.0.1", "--port", String(port), "--strictPort"], {
    env: {
      ...process.env,
      VITE_GA_MEASUREMENT_ID: "G-REDRANCHTEST",
      VITE_GA_DEBUG_MODE: "true"
    },
    stdio: ["ignore", "pipe", "pipe"]
  });
}

async function stopDevServer(server) {
  if (!server || server.exitCode !== null) return;
  const exited = new Promise((resolve) => server.once("exit", resolve));
  server.kill("SIGTERM");
  await Promise.race([exited, delay(3000).then(() => server.exitCode === null && server.kill("SIGKILL"))]);
}

async function waitForServer() {
  const started = Date.now();
  while (Date.now() - started < 25000) {
    try {
      if ((await fetch(baseUrl)).ok) return;
    } catch {
      // Keep polling while Vite starts.
    }
    await delay(300);
  }
  throw new Error(`Application journey server did not respond at ${baseUrl}`);
}

async function fillRequiredApplication(form, { breed = "Cavapoo", name = "Local Journey Test" } = {}) {
  await form.locator('input[name="name"]').fill(name);
  await form.locator('input[name="email"]').fill("local-journey@example.test");
  await form.locator('input[name="phone"]').fill("555-010-9090");
  const chosenBreed = form.locator(`input[name="preferredBreed"][value="${breed}"]`);
  if (!(await chosenBreed.isChecked())) await chosenBreed.check();
  await form.locator('input[name="processAgreement"]').check();
  await form.locator('input[name="signature"]').fill(name);
}

async function buyerApplicationEvents(page) {
  return page.evaluate(() => (window.dataLayer || [])
    .filter((entry) => entry?.[0] === "event" && entry[1] === "puppy_buyer_application_success")
    .map((entry) => entry[2] || {}));
}

async function waitForInquiryPuppy(page, slug) {
  await page.waitForFunction((expected) =>
    document.querySelector('#beatrix-inquiry select[name="puppySlug"]')?.value === expected,
  slug, { timeout: 5000 });
}

async function checkLitterActions(page, { label, href, browseHref, scrollForSticky = true }) {
  const earlyActions = page.locator(".litter-detail-overview + .litter-primary-cta-section");
  const earlyApply = earlyActions.getByRole("link", { name: label, exact: true });
  assert((await earlyApply.getAttribute("href")) === href, `The early ${label} action must use ${href}.`);

  const stickyActions = page.locator(".sticky-mobile-cta");
  const stickyApply = stickyActions.locator("a.button.primary");
  assert((await stickyApply.getAttribute("href")) === href, "The sticky mobile action must match the early application route.");
  assert((await stickyApply.textContent()) === label, "The sticky mobile action must match the early application label.");

  const tapTargets = [earlyApply];
  if (scrollForSticky) {
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
    await stickyApply.waitFor({ state: "hidden" });
    const scrollDistance = await earlyActions.evaluate((action) => Math.ceil(action.getBoundingClientRect().bottom + 60));
    await page.mouse.move(10, 400);
    await page.mouse.wheel(0, scrollDistance);
    await stickyApply.waitFor();
    tapTargets.push(stickyApply);
  }
  let stickyBrowse;
  if (browseHref) {
    const earlyBrowse = earlyActions.getByRole("link", { name: "See puppies in this litter" });
    stickyBrowse = stickyActions.getByRole("link", { name: "See puppies", exact: true });
    assert((await earlyBrowse.getAttribute("href")) === browseHref, "The early browse action must stay on the litter page.");
    assert((await stickyBrowse.getAttribute("href")) === browseHref, "The sticky browse action must match the early browse target.");
    tapTargets.push(earlyBrowse, stickyBrowse);
  }

  for (const action of tapTargets) {
    const bounds = await action.boundingBox();
    assert(bounds?.width >= 48 && bounds.height >= 48, "Litter actions must have tap targets at least 48 pixels across.");
  }
  if (stickyBrowse) {
    await stickyBrowse.click();
    await page.waitForURL((url) => url.hash === browseHref);
    assert(await page.locator(browseHref).isVisible(), "The puppy section must be the target of the same-page browse action.");
  }
  return stickyApply;
}

const server = startDevServer();
let browser;

try {
  await waitForServer();
  browser = await browserType.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce" });
  const submissions = [];
  let responseMode = "failure";

  await page.route("**/*", (route) => new URL(route.request().url()).origin === baseUrl ? route.continue() : route.abort());
  await page.route("**/api/forms", async (route) => {
    submissions.push(route.request().postDataJSON());
    if (responseMode === "failure") {
      await route.fulfill({
        status: 503,
        contentType: "application/json",
        body: JSON.stringify({ message: "Controlled local delivery failure." })
      });
      return;
    }

    await delay(250);
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        message: "Thank you. We received your submission.",
        submissionId: "LOCAL-JOURNEY-TEST",
        formType: "application",
        leadType: "Puppy Application"
      })
    });
  });

  await page.goto(`${baseUrl}/apply`, { waitUntil: "networkidle" });
  const generalForm = page.locator('form[data-form-type="application"]');
  assert((await generalForm.locator('input[name="specificInterest"]').inputValue()) === "", "General Apply should not invent a litter interest.");
  assert((await generalForm.locator('input[name="preferredBreed"]:checked').count()) === 0, "General Apply should not preselect a breed.");
  assert((await page.locator(".application-reserve-hero").count()) === 0, "General Apply should use the general application introduction.");

  const fitNotes = generalForm.locator('textarea[name="puppyFitNotes"]');
  const fitDisclosure = generalForm.locator("summary").filter({ hasText: /fit and logistics/i });
  await fitDisclosure.waitFor();
  const disclosureBounds = await fitDisclosure.boundingBox();
  assert(disclosureBounds?.width >= 48 && disclosureBounds.height >= 48, "The optional details control must have a 48px tap target.");
  assert(!(await fitNotes.isVisible()), "Optional fit and logistics fields must start collapsed.");
  await fitDisclosure.click();
  await fitNotes.fill("A calm companion for neighborhood walks.");
  await generalForm.locator('select[name="pickupOrDelivery"]').selectOption({ label: "We may need delivery help" });
  await fitDisclosure.click();
  assert(!(await fitNotes.isVisible()), "Families must be able to close the optional fields again.");
  await fitDisclosure.click();
  assert((await fitNotes.inputValue()) === "A calm companion for neighborhood walks.", "Closing and reopening the optional fields must preserve their answers.");
  await fitDisclosure.click();

  await fillRequiredApplication(generalForm);
  await generalForm.locator('button[type="submit"]').click();
  await generalForm.locator(".form-status.error").waitFor();
  assert((await generalForm.locator('input[name="name"]').inputValue()) === "Local Journey Test", "Recoverable errors must preserve entered values.");
  assert(submissions[0].puppyFitNotes === "A calm companion for neighborhood walks.", "The submission must retain fit notes even when the optional fields are closed.");
  assert(submissions[0].pickupOrDelivery === "We may need delivery help", "The submission must retain the optional pickup or delivery choice.");
  assert(await generalForm.locator('button[type="submit"]').isEnabled(), "A failed submission must remain retryable.");
  assert((await generalForm.locator(".form-success-panel").count()) === 0, "A failed submission must not show confirmation.");
  assert((await buyerApplicationEvents(page)).length === 0, "A failed application must not emit a successful buyer conversion.");

  await page.goto(`${baseUrl}/apply?litter=georgia-waylon-may-2026`, { waitUntil: "networkidle" });
  assert((await page.locator(".application-reserve-hero h1").innerText()) === "Apply for a Similar Litter", "A previous litter must not be presented as currently open to apply for.");
  assert((await page.locator('input[name="specificInterest"]').first().inputValue()).startsWith("Georgia + Waylon"), "A previous litter should remain an editable style reference.");
  assert((await page.locator('input[name="litterSlug"]').count()) === 0, "A previous litter must not be submitted as an active litter selection.");

  const plannedSlug = "maisie-wyatt-2026";
  await page.goto(`${baseUrl}/litters/${plannedSlug}`, { waitUntil: "networkidle" });
  // The footer is close enough on this short planned page to keep the sticky bar hidden.
  await checkLitterActions(page, { label: "Apply for the Waitlist", href: `/apply?litter=${plannedSlug}`, scrollForSticky: false });
  await page.locator(".litter-primary-cta-section").getByRole("link", { name: "Apply for the Waitlist" }).click();
  await page.getByRole("heading", { level: 1, name: "Apply for the Cavapoo Waitlist" }).waitFor();
  assert((await generalForm.locator('input[name="specificInterest"]:not([type="checkbox"])').inputValue()).startsWith("Maisie + Wyatt"), "The breed waitlist application must retain the selected pairing.");
  assert((await generalForm.locator('input[name="litterSlug"]').inputValue()) === plannedSlug, "A planned litter waitlist application must retain the litter slug.");
  assert(await generalForm.locator('input[name="preferredBreed"][value="Cavapoo"]').isChecked(), "The planned litter application must preselect its breed.");

  const puppyRecords = JSON.parse(readFileSync(new URL("../src/data/puppies.json", import.meta.url), "utf8"));
  const beatrixPuppies = puppyRecords.filter((puppy) => puppy.litterSlug === "beatrix-enzo-planned-2026" && puppy.visibility === "public");
  assert(beatrixPuppies.length > 0 && beatrixPuppies.every((puppy) => puppy.status === "Reserved"), "This test expects the Beatrix litter to be fully reserved.");

  for (const { slug, breed } of [
    { slug: beatrixPuppies[0].slug, breed: "Goldendoodle" },
    { slug: "journey-unknown-puppy", breed: "" }
  ]) {
    await page.goto(`${baseUrl}/apply?interest=${encodeURIComponent(slug)}`, { waitUntil: "networkidle" });
    await page.getByText(/that puppy is no longer listed as available/i).waitFor();
    assert((await generalForm.locator('input[name="specificInterest"]:not([type="checkbox"])').inputValue()) === "", "A stale puppy link must leave puppy interest open for editing.");
    assert((await generalForm.locator('input[name="puppySlug"], input[name="litterSlug"]').count()) === 0, "A stale puppy link must not submit a puppy or litter identifier.");
    const selectedBreed = await generalForm.locator('input[name="preferredBreed"]:checked').evaluateAll((choices) => choices.map((choice) => choice.value).join(","));
    assert(selectedBreed === breed, "A stale puppy link must retain only an independently known breed.");
  }

  await page.goto(`${baseUrl}/litters/beatrix-enzo-planned-2026`, { waitUntil: "networkidle" });
  for (const puppy of beatrixPuppies) {
    assert((await page.getByRole("link", { name: `Ask about ${puppy.name}`, exact: true }).count()) === 0, `Reserved ${puppy.name} must not have an available-puppy inquiry CTA.`);
  }
  assert((await page.locator("#beatrix-inquiry").count()) === 0, "A fully reserved Beatrix litter must not show an available-puppy inquiry form.");

  assert((await page.locator(".litter-detail-status").textContent()) === "Previous litter", "Archived Beatrix must say Previous litter.");
  await checkLitterActions(page, { label: "Apply for a Future Litter", href: "/apply" });

  const whitleySlug = "whitley-waylon-november-2026";
  const whitleyPuppies = puppyRecords.filter((puppy) => puppy.litterSlug === whitleySlug && puppy.visibility === "public");
  assert(whitleyPuppies.length === 9 && whitleyPuppies.every((puppy) => puppy.status === "Available"), "The Whitley litter must keep all nine puppies available.");
  await page.goto(`${baseUrl}/litters/${whitleySlug}`, { waitUntil: "networkidle" });
  await checkLitterActions(page, { label: "Apply for a Puppy", href: `/apply?litter=${whitleySlug}`, browseHref: "#litter-puppies" });
  assert((await page.locator(".litter-detail-status").textContent()) === "9 available", "The Whitley page must show all nine puppies as available.");

  const whitleyPuppy = whitleyPuppies[0];
  await page.goto(`${baseUrl}/apply?interest=${whitleyPuppy.slug}`, { waitUntil: "networkidle" });
  await page.getByRole("heading", { level: 1, name: `Apply for ${whitleyPuppy.name}` }).waitFor();
  assert((await generalForm.locator('input[name="specificInterest"]').first().inputValue()).startsWith(whitleyPuppy.name), "An available puppy application must show the selected puppy in the editable interest field.");
  assert((await generalForm.locator('input[name="puppySlug"]').inputValue()) === whitleyPuppy.slug, "An available puppy application must retain the puppy slug.");
  assert((await generalForm.locator('input[name="litterSlug"]').inputValue()) === whitleySlug, "An available puppy application must retain the litter slug.");

  // Browser-only fixtures exercise the Beatrix inquiry flow without changing public data.
  const litterFixture = JSON.parse(readFileSync(new URL("../src/data/litters.json", import.meta.url), "utf8"));
  litterFixture.find((litter) => litter.slug === "beatrix-enzo-planned-2026").status = "Current Litter";
  await page.route("**/src/data/litters.json*", (route) => route.fulfill({
    status: 200,
    contentType: "application/javascript",
    body: `export default ${JSON.stringify(litterFixture)};`
  }));
  const fixturePuppy = { ...beatrixPuppies[0], slug: "journey-fixture", name: "Journey Fixture", status: "Available" };
  await page.route("**/src/data/puppies.json*", (route) => route.fulfill({
    status: 200,
    contentType: "application/javascript",
    body: `export default ${JSON.stringify([...puppyRecords, fixturePuppy])};`
  }));

  await page.goto(`${baseUrl}/litters/beatrix-enzo-planned-2026`, { waitUntil: "networkidle" });
  const inquiryForm = page.locator('#beatrix-inquiry form[data-form-type="contact"]');
  assert((await page.getByRole("link", { name: "Ask about Atticus", exact: true }).count()) === 0, "Reserved Atticus must not have an available-puppy inquiry CTA.");
  await waitForInquiryPuppy(page, "");
  await inquiryForm.locator('input[name="name"]').fill("Inquiry Draft Test");
  await inquiryForm.locator('textarea[name="message"]').fill("Please tell me about this puppy's personality.");
  await page.getByRole("link", { name: "Ask about Journey Fixture", exact: true }).click();
  await waitForInquiryPuppy(page, "journey-fixture");
  assert((await inquiryForm.locator('input[name="name"]').inputValue()) === "Inquiry Draft Test", "Changing puppy interest must preserve the inquiry name.");
  assert((await inquiryForm.locator('textarea[name="message"]').inputValue()) === "Please tell me about this puppy's personality.", "Changing puppy interest must preserve the inquiry message.");
  await page.goBack();
  await waitForInquiryPuppy(page, "");
  assert((await inquiryForm.locator('input[name="name"]').inputValue()) === "Inquiry Draft Test", "Back to the general litter interest must preserve the inquiry name.");
  assert((await inquiryForm.locator('textarea[name="message"]').inputValue()) === "Please tell me about this puppy's personality.", "Back to the general litter interest must preserve the inquiry message.");

  await page.goto(`${baseUrl}/litters/beatrix-enzo-planned-2026`, { waitUntil: "networkidle" });
  const stickyLitterApply = await checkLitterActions(page, { label: "Apply for a Puppy", href: "/apply?litter=beatrix-enzo-planned-2026" });
  await stickyLitterApply.click();
  await page.waitForURL(`${baseUrl}/apply?litter=beatrix-enzo-planned-2026`);

  const litterForm = page.locator('form[data-form-type="application"]');
  assert((await page.locator(".application-reserve-hero h1").innerText()) === "Apply for Beatrix + Enzo", "The application must visibly confirm the selected litter.");
  assert((await litterForm.locator('input[name="specificInterest"]').first().inputValue()).startsWith("Beatrix + Enzo"), "The specific-interest field must carry the litter name.");
  assert(await litterForm.locator('input[name="preferredBreed"][value="Goldendoodle"]').isChecked(), "The litter breed should be preselected.");
  const opennessChoice = litterForm.locator('input[name="specificInterest"][type="checkbox"]');
  assert(!(await opennessChoice.isChecked()), "Openness to similar or future litters must start unspecified.");

  responseMode = "success";
  await fillRequiredApplication(litterForm, { breed: "Goldendoodle", name: "Litter Journey Test" });
  await litterForm.locator('button[type="submit"]').click();
  await page.getByText("Sending...").waitFor();
  await litterForm.locator(".form-success-panel").waitFor();

  const successText = await litterForm.innerText();
  assert(successText.toLowerCase().includes("application received"), `Confirmed delivery should show the received state. Saw: ${successText}`);
  assert(successText.includes("does not reserve a puppy or create a waitlist position"), "Confirmation must distinguish an application from a reservation.");
  assert((await litterForm.locator('button[type="submit"]').count()) === 0, "The confirmed state must not offer a duplicate submit button.");
  assert(submissions.length === 2, `Expected one failed attempt and one confirmed attempt, received ${submissions.length}.`);
  assert(submissions[1].specificInterest.includes("Beatrix + Enzo"), "Submitted payload must preserve the selected litter.");
  assert(!submissions[1].specificInterest.includes("open to similar or future litters"), "An unset openness choice must not assert that preference.");

  await page.keyboard.press("Enter");
  await delay(300);
  assert(submissions.length === 2, "The confirmation state must prevent a repeat submission.");

  await page.goto(`${baseUrl}/apply?litter=beatrix-enzo-planned-2026`, { waitUntil: "networkidle" });
  const openLitterForm = page.locator('form[data-form-type="application"]');
  await fillRequiredApplication(openLitterForm, { breed: "Goldendoodle", name: "Open Journey Test" });
  await openLitterForm.locator('input[name="specificInterest"][type="checkbox"]').check();
  await openLitterForm.locator('button[type="submit"]').click();
  await openLitterForm.locator(".form-success-panel").waitFor();
  assert(submissions.length === 3, `Expected the explicit-openness submission to be recorded once, received ${submissions.length} total requests.`);
  assert(submissions[2].specificInterest.includes("Beatrix + Enzo"), "Explicit-openness payload must preserve the selected litter.");
  assert(submissions[2].specificInterest.includes("open to similar or future litters"), "A selected openness choice must survive submission.");

  for (const entry of [
    { route: "/apply", name: "General Buyer Test", breedSlug: "" },
    { route: "/apply?breed=goldendoodle-puppies", name: "Breed Buyer Test", breedSlug: "goldendoodle-puppies" }
  ]) {
    await page.goto(`${baseUrl}${entry.route}`, { waitUntil: "networkidle" });
    const form = page.locator('form[data-form-type="application"]');
    const beforeSubmissions = submissions.length;
    await fillRequiredApplication(form, { breed: "Goldendoodle", name: entry.name });
    await form.locator('button[type="submit"]').click();
    await form.locator(".form-success-panel").waitFor();
    const events = await buyerApplicationEvents(page);
    assert(events.length === 1, `${entry.route} must emit exactly one successful buyer application conversion.`);
    assert(events[0].form_type === "application", "Buyer conversion must identify the application form.");
    assert((events[0].breed_slug || "") === entry.breedSlug, "Buyer conversion must preserve a supplied breed identifier without inventing one.");
    assert(!events[0].puppy_slug && !events[0].litter_slug, "General and breed-only applications must not invent puppy or litter identifiers.");
    assert(!JSON.stringify(events).includes(entry.name), "Buyer analytics must not expose the applicant name.");
    await page.keyboard.press("Enter");
    await delay(300);
    assert(submissions.length === beforeSubmissions + 1, `${entry.route} must prevent duplicate successful submissions.`);
    assert((await buyerApplicationEvents(page)).length === 1, "Duplicate prevention must also prevent a second buyer conversion.");
  }

  console.log("Application journey passed: optional answers, planned litter context, available and stale puppy links, inquiry draft preservation, buyer conversions, failure retention, confirmed receipt, explicit openness, and duplicate prevention.");
} finally {
  if (browser) await browser.close();
  await stopDevServer(server);
}
