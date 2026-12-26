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
  const draw = page.getByRole("tab", { name: "Draw" });
  const type = page.getByRole("tab", { name: "Type" });
  const typed = page.locator('[name="typedSignature"]');
  const canvas = page.locator(".stud-agreement-pad");
  assert.ok(await sign.isDisabled());
  assert.match(await page.locator('meta[name="robots"]').getAttribute("content"), /noindex/);

  async function addStroke() {
    await canvas.scrollIntoViewIfNeeded();
    const { x, y } = await canvas.boundingBox();
    await page.mouse.move(x + 20, y + 30);
    await page.mouse.down();
    await page.mouse.move(x + 120, y + 80, { steps: 6 });
    await page.mouse.up();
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

  console.log("Stud agreement signature mode checks passed.");
} finally {
  await browser?.close();
  await server.close();
}
