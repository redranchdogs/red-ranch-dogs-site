// Run against the fictional review served by test_media.py only.
import assert from "node:assert/strict";
import { chromium } from "playwright";

const origin = new URL(process.argv[2]);
assert.equal(origin.hostname, "127.0.0.1");
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.route("**/*", route =>
    new URL(route.request().url()).origin === origin.origin ? route.continue() : route.abort()
  );
  const saved = () => page.locator("fieldset:enabled").waitFor();
  const photos = page.locator('[data-kind="photos"] figure');
  const videos = page.locator('[data-kind="videos"] figure');
  const confirm = page.getByRole("checkbox");
  await page.goto(origin.href);
  await saved();
  assert.equal(await page.locator("input:checked").count(), 0);
  assert.equal(await page.locator(".id input, .id button").count(), 0);
  await page.locator("img").evaluateAll(images => Promise.all(images.map(img => img.decode())));
  assert.deepEqual(await page.locator("img").evaluateAll(images =>
    images.filter(img => !img.naturalWidth).map(img => img.getAttribute("src"))), []);
  await photos.nth(1).getByRole("radio").check();
  await saved();
  assert.ok(await photos.first().getByRole("radio").isChecked());
  await confirm.check();
  await page.getByRole("button", { name: "Show approval code" }).click();
  assert.equal((await page.locator("output").textContent()).length, 64);
  await photos.last().getByText("Earlier").click();
  await saved();
  assert.equal(await confirm.isChecked(), false);
  assert.equal(await page.locator("output").textContent(), "");
  await videos.first().getByText("Later").click();
  await saved();
  await page.reload();
  await saved();
  assert.deepEqual(await photos.locator("a").allTextContents(), ["one/IMG_3.jpg", "one/IMG_4.jpg", "one/IMG_2.jpg"]);
  assert.deepEqual(await videos.locator("a").allTextContents(), ["one/IMG_6.mov", "one/IMG_5.mov"]);
  assert.ok(await photos.first().getByRole("radio").isChecked());
  for (const width of [320, 390, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
