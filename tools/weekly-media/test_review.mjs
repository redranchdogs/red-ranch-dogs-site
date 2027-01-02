// Use only the fictional loopback review created by test_media.py.
import assert from "node:assert/strict";
import { chromium, webkit } from "playwright";

const origin = new URL(process.argv[2]);
assert.equal(origin.hostname, "127.0.0.1");
const engine = process.argv.includes("--webkit") ? webkit : chromium;
const browser = await engine.launch();
try {
  const page = await browser.newPage();
  page.setDefaultTimeout(20_000);
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.route("**/*", route => {
    if (new URL(route.request().url()).origin === origin.origin) return route.continue();
    errors.push("Unexpected request outside this private review");
    return route.abort();
  });
  const saved = () => page.locator("fieldset:enabled").waitFor();
  const photos = page.locator('[data-kind="photos"] figure');
  const videos = page.locator('[data-kind="videos"] figure');
  const jump = page.locator("#jump");
  const plan = page.locator("#plan");
  const plannedSources = () => plan.locator("li small").allTextContents();
  const viewer = page.getByRole("dialog");
  const openPhoto = async link => {
    await link.click();
    await viewer.waitFor();
    await viewer.locator("#zoom:enabled").waitFor();
    assert.equal(page.context().pages().length, 1);
  };
  const confirm = page.getByRole("checkbox");
  const button = name => page.getByRole("button", { name, exact: true });
  const layout = async () => {
    const surface = await page.evaluate(() => {
      const root = window.getComputedStyle(document.documentElement);
      return [root.backgroundColor, root.backgroundImage];
    });
    assert.deepEqual(surface, ["rgb(255, 250, 242)", "none"]);
    for (const width of [320, 390, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 844 });
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), width.toString());
    }
  };
  await page.goto(origin.href);
  const correcting = process.argv.includes("correct");
  if (!correcting) await saved();
  await layout();
  if (correcting) {
    assert.equal(await page.locator("#review fieldset:disabled").count(), 1);
    await openPhoto(page.locator(".held-photo").first());
    assert.equal(await viewer.locator("h2").textContent(), "Unsure");
    assert.ok(await viewer.locator("#front").isHidden());
    await button("Close").click();
    const correct = page.getByRole("link", { name: "Correct roster" });
    await correct.click();
    await saved();
    const colors = page.locator('[name="collarColor"]');
    assert.equal(await colors.first().inputValue(), "Pink");
    assert.equal(await colors.last().inputValue(), "Green");
    assert.equal(await page.locator('[name="breed"]').inputValue(), "Mini Goldendoodle");
    assert.equal(await page.locator('[name="date"]').inputValue(), "2026-12-30");
    await page.getByRole("link", { name: "Return to held review" }).click();
    await correct.click();
    await colors.first().fill("Blue");
    await button("Review copies").click();
    await page.locator("#review fieldset:enabled").waitFor();
    assert.equal(page.url(), origin.href);
    assert.equal(await correct.count(), 0);
    assert.equal(await page.locator("aside").count(), 0);
    assert.deepEqual(await page.locator("section h3").allTextContents(), ["1. Dot", "2. Zig"]);
    assert.equal(await photos.count(), 3);
    assert.equal(await page.locator("input:checked").count(), 0);
    assert.ok(await button("Approve selections").isDisabled());
    await layout();
  } else if (process.argv.includes("clips")) {
    const options = page.locator("#clips select");
    assert.equal(await options.count(), 2);
    assert.deepEqual(await options.first().locator("option").allTextContents(),
      ["Choose a puppy", "1. Dot · Blue", "2. Zig · Green", "Leave out"]);
    assert.equal(await page.locator("#review fieldset:disabled").count(), 1);
    assert.ok(await photos.first().getByRole("radio").isDisabled());
    await openPhoto(photos.first().locator("a"));
    assert.equal(await viewer.locator("#front:visible").count(), 0);
    await button("Close").click();
    await options.first().selectOption("hazel-zig");
    await button("Review matches").click();
    assert.equal(await options.last().inputValue(), "");
    await options.last().selectOption("-");
    await button("Review matches").click();
    await page.locator("#review fieldset:enabled").waitFor();
    assert.equal(await page.locator("aside").count(), 0);
    assert.equal(await page.locator("input:checked").count(), 0);
    assert.equal(await videos.count(), 1);
    assert.equal(await page.locator('[data-key="hazel-zig"] video').count(), 1);
    assert.equal(await videos.locator("a").textContent(), "one/Clip A.mov");
    assert.deepEqual(await plannedSources(), ["one/Clip A.mov"]);
    await layout();
  } else if (process.argv.includes("prefill")) {
    assert.deepEqual(await page.locator("section h3").allTextContents(), ["1. Dot", "2. Zig"]);
    assert.equal(await photos.first().locator("a").textContent(), "one/IMG_12.jpg");
    assert.ok(await photos.first().getByRole("radio").isChecked());
    assert.equal(await page.locator("input:checked").count(), 1);
    assert.equal(await jump.getAttribute("href"), "#puppy-hazel-zig");
    assert.ok(await button("Approve selections").isDisabled());
    await photos.nth(1).getByRole("radio").check();
    await saved();
    await photos.last().getByRole("radio").check();
    await saved();
    await page.reload();
    await saved();
    assert.equal(await photos.first().locator("a").textContent(), "one/IMG_11.jpg");
    assert.ok(await photos.first().getByRole("radio").isChecked());
    assert.equal(await jump.getAttribute("href"), "#finish");
    assert.equal(await confirm.isChecked(), false);
    assert.ok(await button("Approve selections").isVisible());
  } else if (process.argv.includes("setup")) {
    const indexed = process.argv.includes("indexed");
    const slug = page.getByLabel("Website litter slug (optional)");
    assert.equal(await slug.isVisible(), indexed);
    if (indexed) await slug.fill("hazel-oak-december");
    for (const [field, value] of Object.entries({
      dam: "Hazel", sire: "Oak", number: "2", week: "4", breed: "Mini Goldendoodle", date: "2026-12-30"
    })) {
      await page.locator('[name="' + field + '"]').fill(value);
    }
    await button("Add puppy").click();
    await button("Add puppy").click();
    await button("Remove puppy 3").click();
    for (const [index, [name, color]] of [["Dot", "Blue"], ["Zig", "Green"]].entries()) {
      const row = page.locator(".row").nth(index);
      await row.locator('[name="name"]').fill(name);
      await row.locator('[name="collarColor"]').fill(color);
      await row.locator("select").selectOption("red");
    }
    await page.locator('[name="dam"]').press("Enter");
    await page.locator("section").first().waitFor();
    await saved();
    assert.deepEqual(await page.locator("h3").allTextContents(), ["1. Dot", "2. Zig"]);
    assert.equal(await photos.count(), 3);
    assert.ok(await plan.isHidden());
    await page.locator("#folders summary").click();
    const reference = await page.locator("#folders li").textContent();
    assert.match(reference, indexed ? /Previous Litters \/ Hazel \+ Oak \/ Week 4 \/ Photos/ : /No private folder index/);
    assert.doesNotMatch(await page.content(), /sample_photos_id|sample_root_id|Stale Name/);
    assert.equal(await jump.getAttribute("href"), "#puppy-hazel-dot");
    await jump.click();
    assert.equal(await page.locator("section:focus").getAttribute("data-key"), "hazel-dot");
    await openPhoto(photos.last().locator("a"));
    assert.ok(await page.locator("#next").isHidden());
    await page.keyboard.press("ArrowLeft");
    assert.match(await viewer.locator("h2").textContent(), /2\. Zig · 1 of 1/);
    await button("Close").click();
    await photos.first().getByRole("radio").check();
    await saved();
    assert.equal(await jump.getAttribute("href"), "#puppy-hazel-zig");
    assert.ok(await button("Approve selections").isDisabled());
    await layout();
  } else {
    assert.equal(await page.locator("input:checked").count(), 0);
    assert.equal(await page.locator(".id input, .id button").count(), 0);
    await page.locator("img").evaluateAll(images => Promise.all(images.map(img => img.decode())));
    assert.deepEqual(await page.locator("img").evaluateAll(images =>
      images.filter(img => !img.naturalWidth).map(img => img.getAttribute("src"))), []);
    assert.equal(await page.locator("video[controls]").count(), 2);
    assert.equal(await jump.getAttribute("href"), "#puppy-hazel-dot");
    await plan.locator("summary").click();
    assert.equal(await plan.locator("h3").textContent(), "Hazel 2 + Oak | Week 4");
    const descriptions = await plan.locator("p").allTextContents();
    assert.equal(descriptions.length, 3);
    for (const description of descriptions) assert.match(description, /Mini Goldendoodle/);
    assert.deepEqual(await plannedSources(), ["one/IMG_5.mp4", "one/IMG_6.mov"]);
    await layout();
    const playing = await page.locator("video").first().evaluate(async video => {
      video.muted = true;
      await video.play();
      const dimensions = [video.videoWidth, video.videoHeight];
      video.pause();
      return dimensions;
    });
    assert.deepEqual(playing, [64, 48]);
    await openPhoto(page.locator(".id"));
    assert.match(await viewer.locator("#filename").textContent(), /Private collar ID/);
    assert.equal(await viewer.locator("#front:visible").count(), 0);
    assert.ok(await page.locator("#next").isHidden());
    await page.keyboard.press("Escape");
    await viewer.waitFor({ state: "hidden" });
    assert.equal(await page.locator("input:checked").count(), 0);
    await openPhoto(photos.first().locator("a"));
    assert.ok(await button("Previous").isDisabled());
    await page.keyboard.press("ArrowRight");
    assert.equal(await viewer.locator("#filename").textContent(), "one/IMG_3.jpg");
    await button("Next").click();
    assert.ok(await button("Next").isDisabled());
    await button("Previous").click();
    await button("Full size").click();
    assert.deepEqual(await viewer.locator("img").evaluate(img => [img.width, img.height]), [1120, 1400]);
    await layout();
    await button("Fit photo").click();
    assert.ok(await viewer.evaluate(dialog => dialog.scrollWidth <= dialog.clientWidth));
    await button("Use as front").click();
    await viewer.waitFor({ state: "hidden" });
    await saved();
    assert.equal(await jump.getAttribute("href"), "#finish");
    assert.ok(await photos.first().getByRole("radio").isChecked());
    await openPhoto(photos.first().locator("a"));
    assert.ok(await button("Current front").isDisabled());
    await button("Close").click();
    await confirm.check();
    assert.equal((await page.locator("output").textContent()).length, 64);
    await photos.last().getByText("Earlier").press("Enter");
    await saved();
    assert.equal(await photos.nth(1).locator("button:focus").textContent(), "Later");
    assert.equal(await confirm.isChecked(), false);
    assert.equal(await page.locator("output").textContent(), "");
    await videos.first().getByText("Later").click();
    await saved();
    assert.deepEqual(await plannedSources(), ["one/IMG_6.mov", "one/IMG_5.mp4"]);
    assert.ok(await plan.locator("ol").isVisible());
    await page.reload();
    await saved();
    assert.deepEqual(await photos.locator("a").allTextContents(), ["one/IMG_3.jpg", "one/IMG_4.jpg", "one/IMG_2.jpg"]);
    assert.deepEqual(await videos.locator("a").allTextContents(), ["one/IMG_6.mov", "one/IMG_5.mp4"]);
    assert.deepEqual(await plannedSources(), ["one/IMG_6.mov", "one/IMG_5.mp4"]);
    assert.ok(await photos.first().getByRole("radio").isChecked());
    await confirm.check();
    await button("Approve selections").click();
    await saved();
    await button("Prepare local files").click();
    await saved();
    await button("Verify local files").waitFor();
    assert.ok(await page.locator("#show-files").isHidden());
    assert.match(await page.locator("#location").textContent(), /\/prepared$/);
    await layout();
    await page.route("**/review/photo-1.jpg", route => route.abort());
    await page.reload();
    await page.getByText("A photo could not load.", { exact: false }).waitFor();
    assert.ok(await button("Approve selections").isDisabled());
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
