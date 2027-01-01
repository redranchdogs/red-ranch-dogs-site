import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import { createServer } from "vite";
import { chromium } from "playwright";
import { readSnapshot } from "../lib/website-snapshot.js";

const env = {
  WEBSITE_CRM_SNAPSHOT_ENABLED: "true",
  WEBSITE_CRM_SNAPSHOT_URL: "https://example.invalid/api/integrations/website/public-snapshot",
  WEBSITE_CRM_SNAPSHOT_TOKEN: randomBytes(32).toString("hex")
};
const breedSlug = "goldendoodle-puppies";
const litters = [{ slug: "sample", name: "Sample", status: "Current Litter", featuredAvailable: true, breedSlug }];
const puppies = ["Juniper", "Pippin"].map(name => ({
  name, slug: name.toLowerCase(), litterSlug: "sample", litter: "Sample", status: "Available", breedSlug
}));
const rows = puppies.map(({ slug }, i) => ({
  listingKey: createHash("sha256").update(`https://www.redranchdogs.com/puppies/${slug}`).digest("hex"),
  status: i ? "reserved" : "available"
}));
const server = await createServer({
  server: { host: "127.0.0.1", port: 0 }, cacheDir: "output/snapshot-vite",
  define: { "import.meta.env.CRM_SNAPSHOT": "true" }, logLevel: "error"
});
let browser;
try {
  await server.listen();
  const base = server.resolvedUrls.local[0];
  browser = await chromium.launch();
  const page = await browser.newPage({ reducedMotion: "reduce" });
  page.setDefaultTimeout(8000);
  let fail = false;
  let duration = 60000;
  await page.route("**/*", async route => {
    const url = new globalThis.URL(route.request().url());
    if (url.origin !== new globalThis.URL(base).origin || route.request().method() !== "GET") return route.abort();
    const records = { "/src/data/puppies.json": puppies, "/src/data/litters.json": litters }[url.pathname];
    if (records) return route.fulfill({ contentType: "application/javascript", body: `export default ${JSON.stringify(records)};` });
    if (url.pathname !== "/api/puppy-availability") return route.continue();
    if (fail) return route.fulfill({ status: 503, json: { review: true } });
    const result = await readSnapshot(puppies, litters, env, async () => globalThis.Response.json({
      version: 1, generatedAt: new Date().toISOString(), validUntil: new Date(Date.now() + duration).toISOString(),
      puppies: rows, waitlists: []
    }));
    assert("available" in result, "Expected a complete local availability snapshot");
    return route.fulfill({ json: {
      available: result.available, review: result.review, validUntil: result.expires, remaining: result.expires - Date.now()
    } });
  });
  for (const [path, card] of [["", ".home-ready-puppy-card"], ["puppies/available?breed=" + breedSlug, ".available-puppy-card"]]) {
    fail = false;
    rows[1].status = "available";
    duration = 60000;
    await page.goto(base + path);
    await page.locator(card).nth(1).waitFor();
    const applications = page.locator(card).locator('a[href^="/apply?interest="]');
    assert.deepEqual(await applications.evaluateAll((links) => links.map((link) => link.getAttribute("href")).sort()),
      puppies.map((puppy) => `/apply?interest=${puppy.slug}`).sort());
    assert(await applications.evaluateAll((links) => links.every((link) =>
      link.classList.contains("secondary") && window.getComputedStyle(link).backgroundColor === "rgba(0, 0, 0, 0)"
    )), "A populated list must not give every puppy a filled button");
    rows[1].status = "reserved";
    duration = 1500;
    await page.goto(base + path);
    await page.locator(card).filter({ hasText: "Juniper" }).waitFor();
    assert.equal(await page.locator(card).count(), 1);
    assert.equal(await applications.evaluate((link) => window.getComputedStyle(link).backgroundColor), "rgb(148, 31, 23)");
    assert.equal(await page.locator('a[href="/puppies/pippin"]').count(), 0);
    assert.doesNotMatch(await page.locator(card).innerText(), /reserved|pippin/i);
    fail = true;
    await page.getByText(/confirming puppy availability/).first().waitFor();
    assert.equal(await page.locator(card).count(), 0, "expire claims on an open page");
    assert.equal(await page.getByText(/No puppies are listed/).count(), 0);
  }
  await page.goto(base + "puppies/pippin");
  await page.getByText("Availability to be confirmed", { exact: true }).first().waitFor();
  assert.equal(await page.locator('main a[href^="/apply"], .sticky-mobile-cta a[href^="/apply"]').count(), 0);
  console.log("Snapshot pages passed for both lists, expiry, review and retained detail links.");
} finally {
  await browser?.close();
  await server.close();
}
