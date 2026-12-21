import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { ATTRIBUTION_LIFETIME_MS, captureAttribution } from "../src/attribution.js";
import { normalizeLeadSource, sanitizeLeadTouch } from "../src/lead-source.mjs";

const cases = JSON.parse(readFileSync(new globalThis.URL("../contracts/lead-source-cases.json", import.meta.url), "utf8"));
for (const { name, touch, source } of cases) {
  test(name, () => assert.equal(normalizeLeadSource(touch), source));
}

const now = Date.parse("2026-12-09T12:00:00Z");
const site = "https://www.redranchdogs.com";
const paidUrl = `${site}/?utm_source=google&utm_medium=cpc&utm_campaign=puppies&utm_content=first&utm_term=cavapoo&gclid=fixture&gbraid=fixture-braid&wbraid=fixture-web&email=fictional%40example.test#hero`;

test("collects the landing touch and preserves separate external acquisition snapshots", () => {
  const first = captureAttribution(null, { url: paidUrl, referrer: "https://www.google.com/search?q=fixture", now });
  assert.deepEqual(first.firstTouch, {
    utm_source: "google", utm_medium: "cpc", utm_campaign: "puppies", utm_content: "first", utm_term: "cavapoo",
    gclid: "fixture", gbraid: "fixture-braid", wbraid: "fixture-web",
    referrer: "https://www.google.com/search", landing_page: `${site}/`, captured_at: new Date(now).toISOString()
  });
  assert.deepEqual(first.lastTouch, first.firstTouch);

  const later = captureAttribution(first, {
    url: `${site}/stud-services?ttclid=video`,
    referrer: "https://vm.tiktok.com/post?query=excluded",
    now: now + 1000
  });
  assert.deepEqual(later.firstTouch, first.firstTouch);
  assert.deepEqual(later.lastTouch, {
    ttclid: "video", referrer: "https://vm.tiktok.com/post", landing_page: `${site}/stud-services`,
    captured_at: new Date(now + 1000).toISOString()
  });
  assert.equal(normalizeLeadSource(later.lastTouch), "tiktok");
});

test("internal navigation and untagged direct returns do not overwrite acquisition data", () => {
  const first = captureAttribution(null, { url: paidUrl, now });
  const internal = captureAttribution(first, {
    url: `${site}/apply?utm_source=internal`, referrer: "https://redranchdogs.com/", now: now + 1000
  });
  const untagged = captureAttribution(internal, { url: `${site}/contact`, now: now + 2000 });
  const acrossSubdomains = captureAttribution(internal, {
    url: `${site}/apply`, referrer: "https://portal.redranchdogs.com/", now: now + 3000
  });
  assert.deepEqual(internal, first);
  assert.deepEqual(untagged, first);
  assert.deepEqual(acrossSubdomains, first);
});

test("reloading or revisiting through browser history does not refresh a tagged acquisition", () => {
  const first = captureAttribution(null, { url: paidUrl, now });
  const reload = captureAttribution(first, { url: paidUrl, now: now + 1000, isNewNavigation: false });
  assert.deepEqual(reload, first);
  const expiredReload = captureAttribution(first, { url: paidUrl, now: now + ATTRIBUTION_LIFETIME_MS, isNewNavigation: false });
  assert.equal(normalizeLeadSource(expiredReload.lastTouch), "direct");
});

test("uses the same expiry instant across Denver's offset change and ignores timezone-less legacy timestamps", () => {
  const captureTime = "2026-08-30T10:00:00-06:00";
  const previous = { firstTouch: { gclid: "summer-fixture", captured_at: captureTime } };
  const expires = Date.parse("2026-11-28T09:00:00-07:00");
  assert.equal(captureAttribution(previous, { url: site, now: expires - 1 }).firstTouch.gclid, "summer-fixture");
  assert.equal(captureAttribution(previous, { url: site, now: expires }).firstTouch.gclid, undefined);
  previous.firstTouch.captured_at = "2026-08-30T10:00:00";
  assert.equal(captureAttribution(previous, { url: site, now: expires - 1 }).firstTouch.gclid, undefined);
});

test("expires each touch after 90 days without extending on later navigation", () => {
  const old = captureAttribution(null, { url: paidUrl, now });
  const newer = captureAttribution(old, { url: `${site}/contact?fbclid=meta`, now: now + 86400000 });
  const expires = now + ATTRIBUTION_LIFETIME_MS;
  assert.deepEqual(captureAttribution(newer, { url: `${site}/apply`, now: expires - 1 }), newer);
  const onlyNewer = captureAttribution(newer, { url: `${site}/apply`, now: expires });
  assert.deepEqual(onlyNewer, { firstTouch: newer.lastTouch, lastTouch: newer.lastTouch });
  const newDirect = captureAttribution(onlyNewer, { url: `${site}/apply`, now: expires + 86400000 });
  assert.equal(normalizeLeadSource(newDirect.firstTouch), "direct");
  assert.equal(newDirect.firstTouch.landing_page, `${site}/apply`);
});

test("allows only string fields and strips URL extras from touch data", () => {
  assert.deepEqual(sanitizeLeadTouch({
    gclid: ["unexpected"], utm_source: "  Instagram  ", utm_campaign: "x".repeat(513), nested: "discard",
    referrer: "https://user:fictional@l.instagram.com/path?email=fictional#item",
    landing_page: "javascript:invalid", captured_at: "invalid"
  }), { utm_source: "Instagram", utm_campaign: "x".repeat(512), referrer: "https://l.instagram.com/path" });
});
