import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import { generateKeyPairSync, verify } from "node:crypto";
import { once } from "node:events";
import { mkdir, readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { join } from "node:path";
import { chromium } from "playwright";
import { createServer as createViteServer } from "vite";
import formHandler from "../api/forms.js";

const screenshotDir = process.env.BUYER_INQUIRY_SCREENSHOTS;
const leadMessage = "Can we hear more about this puppy?";
const records = new Map();
const crmRequests = [];
let giveMatchingReceipt = false;

// Run the real website handler with only a local recipient and a new signing key.
for (const key of [
  "FORM_WEBHOOK_URL", "RED_RANCH_BRIDGE_URL", "RED_RANCH_BRIDGE_SECRET",
  "RESEND_API_KEY", "FORM_TO_EMAIL", "FORM_FROM_EMAIL"
]) delete process.env[key];
process.env.VERCEL_ENV = "preview";

const { privateKey, publicKey } = generateKeyPairSync("ed25519");
process.env.CRM_INTAKE_PRIVATE_KEY = privateKey.export({ format: "der", type: "pkcs8" }).toString("base64");

async function readBody(request) {
  const chunks = [];
  for await (const chunk of request) chunks.push(chunk);
  return Buffer.concat(chunks).toString("utf8");
}

function json(response, status, body) {
  response.writeHead(status, { "Content-Type": "application/json" });
  response.end(JSON.stringify(body));
}

const crm = createServer(async (request, response) => {
  try {
    assert.equal(request.method, "POST");
    assert.equal(request.url, "/api/intake/website-event");
    const raw = await readBody(request);
    const timestamp = request.headers["x-red-ranch-timestamp"];
    const signature = request.headers["x-red-ranch-signature"].replace(/^ed25519=/, "");
    assert(verify(null, Buffer.from(`${timestamp}.${raw}`), publicKey, Buffer.from(signature, "base64")));
    assert(Math.abs(Date.now() - Number(timestamp)) < 10_000, "Receipt request signature must be fresh.");
    const event = JSON.parse(raw);
    assert.equal(event.eventId, event.submissionId);
    crmRequests.push(event);
    const existing = records.get(event.eventId);
    const receipt = existing || {
      eventId: event.eventId,
      submissionId: event.submissionId,
      familyId: "fixture-family",
      leadId: "fixture-lead"
    };
    records.set(event.eventId, receipt);
    const result = { ...receipt, status: existing ? "duplicate" : "imported" };
    if (!giveMatchingReceipt) result.eventId = "unrelated-fixture-event";
    json(response, existing ? 200 : 201, { ok: true, result });
  } catch (error) {
    console.error(error);
    json(response, 400, { ok: false });
  }
});

let site;
let browser;
try {
  crm.listen(0, "127.0.0.1");
  await once(crm, "listening");
  process.env.CRM_INTAKE_URL = `http://127.0.0.1:${crm.address().port}`;

  site = await createViteServer({
    server: { host: "127.0.0.1", port: 0, watch: null },
    plugins: [{
      name: "local-buyer-inquiry-api",
      configureServer(server) {
        server.middlewares.use("/api/forms", async (request, response, next) => {
          try {
            await formHandler({ method: request.method, body: await readBody(request) }, {
              setHeader: (key, value) => response.setHeader(key, value),
              status(status) {
                response.statusCode = status;
                return this;
              },
              json: (body) => json(response, response.statusCode, body)
            });
          } catch (error) {
            next(error);
          }
        });
      }
    }]
  });
  await site.listen();
  const origin = `http://127.0.0.1:${site.httpServer.address().port}`;
  browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  page.on("pageerror", (error) => console.error(error));
  await page.route("**/*", (route) => route.request().url().startsWith(`${origin}/`) ? route.continue() : route.abort());
  if (screenshotDir) await mkdir(screenshotDir, { recursive: true });

  const puppies = JSON.parse(await readFile("src/data/puppies.json", "utf8"));
  const litters = JSON.parse(await readFile("src/data/litters.json", "utf8"));
  const currentLitters = litters.filter((item) => item.status === "Current Litter" && item.slug !== "beatrix-enzo-planned-2026");
  const currentPuppies = puppies.filter((item) => item.visibility === "public" &&
    currentLitters.some((row) => row.slug === item.litterSlug));
  let puppy = currentPuppies.find((item) => item.status === "Available");
  if (!puppy) {
    const seed = currentPuppies[0];
    assert(seed, "The browser test needs a public puppy in a current litter as its fixture.");
    puppy = { ...seed, name: "Inquiry Fixture", slug: "inquiry-fixture", status: "Available" };
    await page.route("**/src/data/puppies.json*", (route) => route.fulfill({
      contentType: "application/javascript",
      body: `export default ${JSON.stringify([...puppies, puppy])};`
    }));
  }
  const litter = currentLitters.find((item) => item.slug === puppy.litterSlug);
  const reserved = puppies.find((item) => item.litterSlug === litter.slug && item.status === "Reserved" && item.visibility === "public");

  await page.goto(`${origin}/puppies/available?breed=${puppy.breedSlug}&utm_source=facebook&utm_medium=paid_social&utm_campaign=local-inquiry`);
  const ask = page.getByRole("link", { name: `Ask about ${puppy.name}`, exact: true });
  assert.equal(await ask.getAttribute("href"), `/contact?interest=${puppy.slug}#puppy-inquiry`);
  await page.goto(`${origin}/puppies/${puppy.slug}`);
  assert.equal(await ask.getAttribute("href"), `/contact?interest=${puppy.slug}#puppy-inquiry`);
  assert.equal(await page.getByRole("link", { name: `Apply for ${puppy.name}`, exact: true }).getAttribute("href"), `/apply?interest=${puppy.slug}`);
  await ask.click();

  const form = page.locator("#puppy-inquiry");
  await page.waitForURL(`${origin}/contact?interest=${puppy.slug}#puppy-inquiry`);
  await form.getByRole("heading", { name: `Ask about ${puppy.name}`, exact: true }).waitFor({ timeout: 10000 }).catch(async (error) => {
    throw new Error(`Named inquiry at ${page.url()} showed headings: ${await page.locator("main h1, main h2").allTextContents()}`, { cause: error });
  });
  assert.equal(await form.getByRole("combobox", { name: "Puppy of interest" }).inputValue(), puppy.slug);
  assert.equal(await form.locator('input[name="litterSlug"]').inputValue(), litter.slug);
  assert.equal(await form.locator('input[name="breedSlug"]').inputValue(), puppy.breedSlug);
  assert.equal(await form.getByText(/November 19/).count(), 0);
  if (screenshotDir) await form.screenshot({ path: join(screenshotDir, "mobile-puppy-inquiry-prefilled.png") });

  await form.getByLabel("Name", { exact: true }).fill("Local Inquiry Test");
  await form.getByLabel("Email", { exact: true }).fill("inquiry@example.test");
  await form.getByLabel("Phone", { exact: true }).fill("202-555-0107");
  await form.getByLabel("What would you like to know?").fill(leadMessage);
  const send = form.getByRole("button", { name: "Send Puppy Inquiry" });
  await send.click();

  const failure = form.getByRole("alert");
  await failure.waitFor();
  assert.match(await failure.innerText(), /could not confirm delivery/i);
  assert.equal(await form.getByLabel("What would you like to know?").inputValue(), leadMessage);
  assert.equal(crmRequests.length, 1);
  assert.equal(records.size, 1);
  if (screenshotDir) await form.screenshot({ path: join(screenshotDir, "mobile-puppy-inquiry-unconfirmed.png") });

  giveMatchingReceipt = true;
  await send.click();
  const success = form.getByRole("status");
  await success.waitFor();
  assert.match(await success.innerText(), /message was received/i);
  assert.equal(await send.count(), 0);
  assert.equal(crmRequests.length, 2);
  assert.equal(records.size, 1, "An unchanged retry must reuse the CRM receipt, not create another lead.");
  const [first, retry] = crmRequests;
  assert.deepEqual({ ...first, submittedAt: "" }, { ...retry, submittedAt: "" });
  assert.equal(first.formType, "contact");
  assert.equal(first.leadType, "Puppy Buyer Inquiry");
  assert.equal(first.routingBucket, "Puppy inquiries");
  assert.equal(first.source, "red-ranch-dogs-site");
  assert.equal(first.firstUtmSource, "facebook");
  assert.equal(first.lastUtmCampaign, "local-inquiry");
  assert.equal(first.puppySlug, puppy.slug);
  assert.equal(first.litterSlug, litter.slug);
  assert.equal(first.specificInterest, `${puppy.name} - ${litter.name}`);
  if (screenshotDir) await form.screenshot({ path: join(screenshotDir, "mobile-puppy-inquiry-confirmed.png") });

  if (reserved) {
    await page.goto(`${origin}/puppies/${reserved.slug}`);
    await page.getByRole("heading", { name: reserved.name, exact: true }).waitFor();
    assert.equal(await page.getByRole("link", { name: `Ask about ${reserved.name}`, exact: true }).count(), 0);
    await page.goto(`${origin}/contact?interest=${reserved.slug}`);
    await page.getByRole("heading", { name: "Send Us a Note" }).waitFor();
    assert.equal(await page.locator("#puppy-inquiry").count(), 0);
  }
  await page.goto(`${origin}/contact`);
  await page.getByRole("heading", { name: "Send Us a Note" }).waitFor();
  console.log("Puppy inquiry passed on mobile: prefill, application link, signed website delivery, source, failure, stable retry, confirmed receipt and general contact.");
} finally {
  await browser?.close();
  await site?.close();
  crm.close();
}
