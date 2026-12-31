import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { URL } from "node:url";
import { setTimeout as delay } from "node:timers/promises";
import { chromium } from "playwright";
import { reservationRule, waitlistTerm } from "../src/data/waitlistPolicy.js";

const port = Number(process.env.APPLICATION_JOURNEY_PORT || 5230);
const baseUrl = `http://127.0.0.1:${port}`;

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

const applicationDeliveryFields = [
  "name",
  "email",
  "phone",
  "preferredBreed",
  "processAgreement",
  "signature",
  "formType",
  "submissionId",
  "utmSource",
  "utmMedium",
  "utmCampaign",
  "utmContent",
  "utmTerm",
  "gclid",
  "gbraid",
  "wbraid",
  "fbclid",
  "ttclid",
  "attribution",
  "firstCapturedAt",
  "lastCapturedAt",
  "firstFbclid",
  "firstTtclid",
  "lastFbclid",
  "lastTtclid",
  "firstLandingPage",
  "firstReferrer",
  "firstUtmSource",
  "firstUtmMedium",
  "firstUtmCampaign",
  "firstUtmContent",
  "firstUtmTerm",
  "firstGclid",
  "firstGbraid",
  "firstWbraid",
  "lastLandingPage",
  "lastReferrer",
  "lastUtmSource",
  "lastUtmMedium",
  "lastUtmCampaign",
  "lastUtmContent",
  "lastUtmTerm",
  "lastGclid",
  "lastGbraid",
  "lastWbraid"
];

function assertApplicationDeliveryFields(payload) {
  applicationDeliveryFields.forEach((field) => {
    assert(Object.hasOwn(payload, field), `Application payload is missing ${field}.`);
  });
  assert(payload.formType === "application", "Application formType must stay application.");
  assert(payload.attribution.firstTouch.landing_page === `${baseUrl}/apply`, "Application delivery must preserve the first landing page.");
  assert(payload.attribution.lastTouch.landing_page === `${baseUrl}/apply`, "In-site navigation must preserve the last known acquisition.");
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

const server = startDevServer();
const { promise: waitForPendingState, resolve: allowSuccessfulResponse } = Promise.withResolvers();
let browser;

try {
  await waitForServer();
  browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const submissions = [];
  let responseMode = "failure";

  await page.route("**/*", (route) => new URL(route.request().url()).origin === baseUrl ? route.continue() : route.abort());
  await page.route(`${baseUrl}/api/forms`, async (route) => {
    submissions.push(route.request().postDataJSON());
    if (responseMode === "failure") {
      await route.fulfill({
        status: 503,
        contentType: "application/json",
        body: JSON.stringify({ message: "Controlled local delivery failure." })
      });
      return;
    }

    await waitForPendingState;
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

  const sizeChoices = generalForm.locator('input[name="sizePreference"]');
  const breeds = JSON.parse(readFileSync(new URL("../src/data/breeds.json", import.meta.url), "utf8"));
  for (const { name, adultSizes } of breeds.filter((breed) => breed.adultSizes)) {
    const checkbox = generalForm.locator(`input[name="preferredBreed"][value="${name}"]`);
    await checkbox.check();
    const actual = await sizeChoices.evaluateAll((choices) => choices.map((choice) => choice.value));
    const expected = [...adultSizes.map(({ label, range }) => `${label} (${range})`), "Not sure yet"];
    assert(JSON.stringify(actual) === JSON.stringify(expected), `Use the ${name} size chart in the application.`);
    await checkbox.uncheck();
  }
  assert(await sizeChoices.evaluateAll((choices) => choices.every((choice) => !choice.value.includes("lbs"))), "No universal size ranges.");

  assert((await generalForm.innerText()).includes(waitlistTerm), "Review and Send must explain the two-year term and later deposit use.");
  await fillRequiredApplication(generalForm);
  const optionalDetails = generalForm.locator(".application-optional-details");
  assert((await optionalDetails.getAttribute("open")) === null, "Optional application details start closed.");
  await optionalDetails.locator("summary").click();
  await generalForm.locator('select[name="genderPreference"]').selectOption("Female");
  await generalForm.locator('textarea[name="message"]').fill("Local optional note");
  await optionalDetails.locator("summary").click();
  assert((await optionalDetails.getAttribute("open")) === null, "Optional details can be closed after a value is entered.");
  const beforeInvalid = submissions.length;
  await generalForm.locator('input[name="phone"]').fill("");
  await generalForm.locator('button[type="submit"]').click();
  await generalForm.locator(".form-error-summary").waitFor();
  assert((await generalForm.locator(".form-error-summary").innerText()).includes("phone"), "The error summary should name the missing phone field.");
  assert(submissions.length === beforeInvalid, "Validation must block an incomplete application before delivery.");
  assert((await page.evaluate(() => document.activeElement?.name)) === "phone", "Validation should keep focus on the first missing field.");
  await generalForm.locator('input[name="phone"]').fill("555-010-9090");
  await generalForm.locator('button[type="submit"]').click();
  await generalForm.locator(".form-status.error").waitFor();
  assert((await generalForm.locator('input[name="name"]').inputValue()) === "Local Journey Test", "Recoverable errors must preserve entered values.");
  assert(await generalForm.locator('button[type="submit"]').isEnabled(), "A failed submission must remain retryable.");
  assert((await generalForm.locator(".form-success-panel").count()) === 0, "A failed submission must not show confirmation.");
  assert((await buyerApplicationEvents(page)).length === 0, "A failed application must not emit a successful buyer conversion.");
  assertApplicationDeliveryFields(submissions[0]);
  assert(submissions[0].genderPreference === "Female", "A closed optional field must still be submitted.");
  assert(submissions[0].message === "Local optional note", "Optional notes must stay in the application payload.");
  assert(submissions[0].processAgreement === "Understands process, pricing, deposit policy, and spay/neuter agreement", "The agreement value must stay unchanged.");

  await page.goto(`${baseUrl}/apply?litter=georgia-waylon-may-2026`, { waitUntil: "networkidle" });
  assert((await page.locator(".application-reserve-hero h1").innerText()) === "Apply for a Similar Litter", "A previous litter must not be presented as currently open to apply for.");
  assert((await page.locator('input[name="specificInterest"]').first().inputValue()).startsWith("Georgia + Waylon"), "A previous litter should remain an editable style reference.");

  await page.goto(`${baseUrl}/litters/beatrix-enzo-planned-2026`, { waitUntil: "networkidle" });
  const puppyRecords = JSON.parse(readFileSync(new URL("../src/data/puppies.json", import.meta.url), "utf8"));
  const beatrixPuppies = puppyRecords.filter((puppy) => puppy.litterSlug === "beatrix-enzo-planned-2026" && puppy.visibility === "public");
  assert(beatrixPuppies.length > 0 && beatrixPuppies.every((puppy) => puppy.status === "Reserved"), "This test expects the Beatrix litter to be fully reserved.");
  for (const puppy of beatrixPuppies) {
    assert((await page.getByRole("link", { name: `Ask about ${puppy.name}`, exact: true }).count()) === 0, `Reserved ${puppy.name} must not have an available-puppy inquiry CTA.`);
  }
  assert((await page.locator("#beatrix-inquiry").count()) === 0, "A fully reserved Beatrix litter must not show an available-puppy inquiry form.");

  assert((await page.locator(".litter-detail-status").textContent()) === "Previous litter", "Archived Beatrix must say Previous litter.");
  assert((await page.locator(".litter-primary-cta-section a.button.primary").getAttribute("href")) === "/apply", "Archived Beatrix must use the general application.");

  // Browser-only fixtures exercise the open-litter flow without changing public data.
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
  await page.reload({ waitUntil: "networkidle" });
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
  await page.unroute("**/src/data/puppies.json*");
  const litterApply = page.locator(".litter-primary-cta-section a.button.primary");
  assert((await litterApply.getAttribute("href")) === "/apply?litter=beatrix-enzo-planned-2026", "Litter Apply must carry the verified litter slug.");
  const stickyLitterApply = page.locator(".sticky-mobile-cta a.button.primary");
  assert((await stickyLitterApply.getAttribute("href")) === "/apply?litter=beatrix-enzo-planned-2026", "The mobile litter Apply must also preserve the litter slug.");
  // A real input interaction cancels in-progress Back navigation scroll restoration.
  await inquiryForm.locator('input[name="name"]').click();
  await inquiryForm.evaluate((form) => form.scrollIntoView({ block: "start", behavior: "instant" }));
  await page.locator(".sticky-mobile-cta[inert]").waitFor({ state: "attached" });
  assert(!(await stickyLitterApply.isVisible()), "A floating action must not cover the inquiry form.");
  await page.evaluate(() => window.scrollTo({ top: 800, behavior: "instant" }));
  await page.locator(".sticky-mobile-cta.visible").waitFor();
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
  await litterForm.getByRole("button", { name: "Sending...", exact: true }).waitFor();
  allowSuccessfulResponse();
  await litterForm.locator(".form-success-panel").waitFor();

  const receiptVisible = await litterForm.locator(".form-status.success").evaluate((message) => {
    const rect = message.getBoundingClientRect();
    const header = document.querySelector(".premium-header");
    return message === document.activeElement && rect.top >= header.getBoundingClientRect().bottom
      && rect.bottom <= window.innerHeight && message.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2));
  });
  assert(receiptVisible, "The application receipt must remain focused and visible after the long form collapses.");
  const successText = await litterForm.innerText();
  assert(successText.toLowerCase().includes("application received"), `Confirmed delivery should show the received state. Saw: ${successText}`);
  assert(successText.includes("does not reserve a puppy or create a waitlist position"), "Confirmation must distinguish an application from a reservation.");
  assert(successText.includes(reservationRule), "Confirmation must explain priority for an available puppy.");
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

  const other = { ...fixturePuppy, slug: "journey-alternate", name: "Journey Alternate" };
  await page.route("**/src/data/puppies.json*", (route) => route.fulfill({
    status: 200,
    contentType: "application/javascript",
    body: `export default ${JSON.stringify([...puppyRecords, fixturePuppy, other])};`
  }));
  for (const text of [other.name, "Either puppy would be a fit"]) {
    await page.goto(`${baseUrl}/apply?interest=${fixturePuppy.slug}`, { waitUntil: "networkidle" });
    const form = page.locator('form[data-form-type="application"]');
    assert(await form.locator('input[name="puppySlug"]').inputValue() === fixturePuppy.slug, "Expected the original selected puppy.");
    await fillRequiredApplication(form, { breed: "Goldendoodle" });
    await form.locator('input[name="specificInterest"]').first().fill(text);
    const count = submissions.length;
    await form.locator('button[type="submit"]').click();
    await form.locator(".form-success-panel").waitFor();
    const posted = submissions.at(-1);
    const events = await buyerApplicationEvents(page);
    const selected = text === other.name ? other : null;
    assert(submissions.length === count + 1 && posted.specificInterest === text, "Keep the exact edit in a single application.");
    assert((posted.puppySlug || "") === (selected?.slug || "") && (posted.litterSlug || "") === (selected?.litterSlug || ""), "No stale identifiers in the application.");
    assert(events.length === 1 && (events[0].puppy_slug || "") === (selected?.slug || "") && (events[0].litter_slug || "") === (selected?.litterSlug || ""), "The conversion must match the edited application.");
  }

  // Exercise the actual phone entry links, with both analytics scripts offline.
  for (const { route, breed } of [{ route: "/" }, { route: "/puppies/available" }, ...breeds.map(breed => ({ route: breed.route, breed }))]) {
    await page.goto(baseUrl + route, { waitUntil: "networkidle" });
    const apply = page.locator(".mobile-apply-link");
    const rect = await apply.boundingBox();
    assert(rect && rect.y >= 0 && rect.y + rect.height <= 844 && rect.height >= 44 && rect.width >= 44, `Accessible first-screen Apply on ${route}`);
    await apply.click();
    const form = page.locator('form[data-form-type="application"]');
    await form.waitFor();
    const checked = form.locator('input[name="preferredBreed"]:checked');
    assert(await checked.count() === (breed ? 1 : 0), "Only a breed page should select a breed.");
    if (breed) assert(await checked.inputValue() === breed.name, "Keep the visitor's breed.");

    let expectedSlug = breed?.slug || "";
    if (breed?.name === "Cavapoo") {
      await form.locator('input[name="preferredBreed"][value="Bernedoodle"]').check();
      assert(!await form.locator('input[name="breedSlug"]').count(), "Multiple choices must clear a single breed identifier.");
      await form.locator('input[name="preferredBreed"][value="Cavapoo"]').uncheck();
      expectedSlug = "bernedoodle-puppies";
    }
    const count = submissions.length;
    await fillRequiredApplication(form, { breed: await checked.count() ? await checked.inputValue() : "Cavapoo" });
    await form.locator(".application-optional-details summary").click();
    await form.locator('textarea[name="message"]').fill("Private journey answer");
    await form.locator('button[type="submit"]').click();
    await form.locator(".form-success-panel").waitFor();
    assert(submissions.length === count + 1 && (submissions.at(-1).breedSlug || "") === expectedSlug, "Send the final breed once.");
    const { ga, vercel } = await page.evaluate(() => ({
      ga: window.dataLayer.filter(item => item[0] === "event").map(([, name, data]) => ({ name, data })),
      vercel: window.vaq.filter(item => item[0] === "event").map(item => item[1])
    }));
    const shared = ["cta_apply_click", "form_start", "form_submit_success", "puppy_buyer_application_success"];
    for (const [events, names] of [[ga, shared], [vercel, [...shared, "form_submit_attempt"]]]) {
      for (const name of names) assert(events.filter(event => event.name === name).length === 1, `Expected one ${name} from ${route}.`);
      const conversion = events.find(event => event.name === "puppy_buyer_application_success").data;
      assert((conversion.breed_slug || conversion.breedSlug || "") === expectedSlug, "Track the final breed only.");
      const serialized = JSON.stringify(events);
      for (const field of ["name", "email", "phone", "signature", "message", "submissionId"]) {
        assert(submissions.at(-1)[field] && !serialized.includes(submissions.at(-1)[field]), `Keep ${field} out of analytics.`);
      }
    }
    assert(ga.filter(event => event.name === "page_view").length === 2, "One page view per route.");
  }

  // A conflict needs contact first. The generic retry hint must never contradict it.
  const conflict = "We couldn’t match this application to the original. Please call or text us before submitting again.";
  await page.goto(`${baseUrl}/apply`, { waitUntil: "networkidle" });
  await page.route(`${baseUrl}/api/forms`, (route) => route.fulfill({ status: 409, json: { message: conflict } }), { times: 1 });
  await fillRequiredApplication(generalForm);
  await generalForm.locator('button[type="submit"]').click();
  const conflictAlert = generalForm.locator(".form-status.error");
  await conflictAlert.waitFor();
  const guidance = await conflictAlert.innerText();
  assert(guidance.includes(conflict) && guidance.includes("Your answers are still here."), "Preserve the contact instruction and reassure the applicant.");
  assert(!/try again|retry/i.test(guidance), "Never encourage a retry when the application needs a call or text first.");
  assert((await buyerApplicationEvents(page)).length === 0, "A conflict must never count as a successful application.");

  console.log("Application journey passed: edited interest matches payload and event, same-page puppy inquiry and Back preserve drafts, mobile litter context, general and breed buyer conversions, failure retention, loading, confirmed receipt, explicit openness, and duplicate prevention.");
} finally {
  allowSuccessfulResponse();
  if (browser) await browser.close();
  await stopDevServer(server);
}
