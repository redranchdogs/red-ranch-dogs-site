import assert from "node:assert/strict";
import { chromium } from "playwright";
import { createServer } from "vite";

const server = await createServer({ server: { host: "127.0.0.1", port: 0, hmr: false } });
let browser;
try {
  await server.listen();
  const origin = server.resolvedUrls.local[0];
  browser = await chromium.launch();
  const page = await browser.newPage();
  page.setDefaultTimeout(10000);
  await page.route("**/*", (route) => {
    const request = route.request();
    if (request.method() !== "GET" || !request.url().startsWith(origin)) return route.abort();
    return route.continue();
  });
  await page.goto(origin + "stud-agreement");
  const sign = page.getByRole("button", { name: "Sign Agreement" });
  const draw = page.getByRole("button", { name: "Draw" });
  const type = page.getByRole("button", { name: "Type" });
  const typed = page.locator('[name="typedSignature"]');
  const canvas = page.locator(".stud-agreement-pad");
  await canvas.waitFor();
  // App restores route scroll for up to 900ms after first paint. Drawing before
  // that settle can miss the pad when the page jumps back to the top.
  await page.waitForTimeout(1000);
  assert.ok(await sign.isDisabled());
  assert.match(await page.locator('meta[name="robots"]').getAttribute("content"), /noindex/);

  const desktop = page.viewportSize();
  async function checkNarrowAgreement() {
    await page.setViewportSize({ width: 320, height: 568 });
    const overflow = await page.locator(".stud-agreement-page, .stud-agreement-document, .stud-agreement-document p, .stud-agreement-form, .stud-agreement-typed-preview")
      .evaluateAll((elements) => elements.filter((el) => el.scrollWidth > el.clientWidth + 1).map((el) => el.className || el.tagName));
    assert.deepEqual(overflow, [], "Agreement content fits on small screens");
    await page.setViewportSize(desktop);
  }
  await checkNarrowAgreement();

  async function drawStroke() {
    await canvas.scrollIntoViewIfNeeded();
    const { x, y } = await canvas.boundingBox();
    await page.mouse.move(x + 20, y + 30);
    await page.mouse.down();
    await page.mouse.move(x + 120, y + 80, { steps: 6 });
    await page.mouse.up();
  }

  async function addStroke() {
    await drawStroke();
    try {
      await page.waitForFunction(() => {
        const button = [...document.querySelectorAll("button")].find((node) => node.textContent.trim() === "Sign Agreement");
        return Boolean(button && !button.disabled);
      }, null, { timeout: 1500 });
    } catch {
      await drawStroke();
      await page.waitForFunction(() => {
        const button = [...document.querySelectorAll("button")].find((node) => node.textContent.trim() === "Sign Agreement");
        return Boolean(button && !button.disabled);
      });
    }
    assert.ok(await sign.isEnabled());
  }
  await addStroke();
  await page.getByRole("button", { name: "Clear signature" }).click();
  assert.ok(await sign.isDisabled());
  await addStroke();
  await type.click();
  assert.ok(await sign.isDisabled());
  await draw.click();
  assert.ok(await sign.isDisabled(), "remounted canvas has no signature");

  await type.click();
  await typed.fill("   ");
  assert.ok(await sign.isDisabled());
  await typed.fill("Sample Signer");
  assert.ok(await sign.isEnabled());
  await draw.click();
  assert.ok(await sign.isDisabled(), "typed name cannot sign in Draw mode");
  await type.click();
  assert.equal(await typed.inputValue(), "Sample Signer");
  assert.ok(await sign.isEnabled());
  await typed.clear();
  await draw.click();
  await type.click();
  assert.ok(await sign.isDisabled(), "cleared name must stay invalid");

  await page.locator('[name="studSelect"]').selectOption("other");
  await page.locator('[name="studName"]').fill("Sample Stud");
  await page.locator('[name="damOwnerName"]').fill("Sample Signer");
  await page.locator('[name="damName"]').fill("Sample Dam");
  await page.locator('[name="phone"]').fill("5555550101");
  await page.locator(".stud-agreement-agree input").check();
  await typed.fill("Sample Signer");
  const email = page.locator('.stud-agreement-form [name="email"]');
  await email.fill("long-unbroken-example-address-for-layout@example.test");
  await typed.fill("LongUnbrokenExampleNameForLayout");
  await checkNarrowAgreement();
  await typed.fill("Sample Signer");
  await email.fill("one;two@example.com");
  await sign.click();
  assert.match(await page.getByRole("alert").innerText(), /one valid email/);
  await email.fill("test@example.com");
  await page.route("**/api/stud-agreement", (route) => route.fulfill({
    status: 502,
    json: {
      message: "We could not confirm your copy.",
      delivery: { client: false, owner: true },
      agreementId: "sample",
      signerEmail: "test@example.com",
      pdfBase64: Buffer.from("%PDF-1.7").toString("base64")
    }
  }));
  await sign.click();
  assert.match(await page.getByRole("alert").innerText(), /could not confirm your copy/);
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download Signed PDF" }).click();
  assert.equal((await download).suggestedFilename(), "red-ranch-dogs-stud-agreement.pdf");
  console.log("Stud agreement signature, email and PDF download checks passed.");
} finally {
  await browser?.close();
  await server.close();
}
