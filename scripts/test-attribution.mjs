import assert from "node:assert/strict";
import { captureAttribution } from "../src/attribution.js";

const first = captureAttribution(null, {
  url: "https://www.redranchdogs.com/?utm_source=instagram&utm_medium=paid_social&utm_campaign=tx_puppies_2026q4&utm_content=video_a&fbclid=abc",
  referrer: "https://www.instagram.com/",
  now: "2026-11-01T12:00:00.000Z"
});
assert.equal(first.firstUtmCampaign, "tx_puppies_2026q4");
assert.equal(first.firstFbclid, "abc");
assert.equal(first.firstReferrer, "https://www.instagram.com/");
const internal = captureAttribution(first, { url: "https://www.redranchdogs.com/apply", referrer: "https://www.redranchdogs.com/", now: "2026-11-02T12:00:00.000Z" });
assert.equal(internal.lastLandingPage, first.lastLandingPage);
const second = captureAttribution(internal, { url: "https://www.redranchdogs.com/contact?utm_source=google&utm_medium=cpc&utm_campaign=search_tx&gclid=xyz", now: "2026-11-03T12:00:00.000Z" });
assert.equal(second.firstUtmSource, "instagram");
assert.equal(second.lastUtmSource, "google");
assert.equal(second.lastGclid, "xyz");
assert.equal(second.expiresAt, "2027-02-01T12:00:00.000Z");
const expired = captureAttribution(second, { url: "https://www.redranchdogs.com/", now: "2027-03-01T12:00:00.000Z" });
assert.equal(expired.firstUtmSource, "");
assert.equal(expired.firstLandingPage, "https://www.redranchdogs.com/");
console.log("Attribution capture and 90-day expiration passed.");
