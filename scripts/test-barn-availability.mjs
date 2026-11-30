import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { URL } from "node:url";
import { applyAvailabilityPublication } from "../src/availabilityPublication.js";
import { litterCardAvailability, litterCardPrice, listsAvailablePuppies } from "../src/litterCardAvailability.js";
import { loadBarnAvailabilityPublication, projectBarnAvailability } from "./barn-availability-publication.mjs";

const fixture = new URL("../contracts/availability/availability.valid.json", import.meta.url);
const readFixture = () => JSON.parse(readFileSync(fixture, "utf8"));
const now = Date.parse("2026-12-07T16:00:00Z");
const listed = { state: "listed", label: "Reviewed public label" };
const publicUrl = (slug) => `https://www.redranchdogs.com/puppies/${slug}`;
const env = {
  BARN_AVAILABILITY_ENABLED: "true",
  BARN_AVAILABILITY_URL: "https://barn.example.test/api/v1/inventory-projection",
  BARN_AVAILABILITY_TOKEN: "fictional-bearer-token",
};
const localRecords = {
  litters: [{ slug: "fixture-evergreen-litter", status: "Current Litter", breedSlug: "cavapoo-puppies", priceRange: "$999", litterAvailabilityConfirmed: true }],
  puppies: [
    { slug: "fixture-spruce", litterSlug: "fixture-evergreen-litter", status: "Available", price: "$999", sourcePuppyId: "test-source-id" },
    { slug: "fixture-cedar", litterSlug: "fixture-evergreen-litter", status: "Available", price: "$999", matchedFamilyDisplay: "Fictional family" },
  ],
};

test("disabled build does not call Barn even when credentials are present", async () => {
  assert.equal(await loadBarnAvailabilityPublication({
    env: { ...env, BARN_AVAILABILITY_ENABLED: "false" },
    fetchImpl: () => assert.fail("disabled flag contacted Barn"),
  }), null);
});

test("build loader makes an authenticated GET and accepts a valid empty answer", async () => {
  const snapshot = { ...readFixture(), litters: [], puppies: [] };
  const publication = await loadBarnAvailabilityPublication({ env, now: () => now, fetchImpl: async (url, options) => {
    assert.equal(url, env.BARN_AVAILABILITY_URL);
    assert.equal(options.method, "GET");
    assert.equal(options.headers.Authorization, `Bearer ${env.BARN_AVAILABILITY_TOKEN}`);
    assert.equal(options.redirect, "error");
    return { ok: true, json: async () => snapshot };
  } });
  assert.deepEqual(publication, { expiresAt: now + 6 * 60 * 60 * 1000, litters: [], puppies: [] });
});

test("build loader signals fallback on unauthorized, invalid and stale feeds", async () => {
  const snapshot = readFixture();
  await assert.rejects(loadBarnAvailabilityPublication({ env, now: () => now, fetchImpl: async () => ({ ok: false, status: 401 }) }), /HTTP 401/);
  await assert.rejects(loadBarnAvailabilityPublication({ env, now: () => now, fetchImpl: async () => ({ ok: true, json: async () => ({ ...snapshot, schema_version: "2.0.0" }) }) }), /schema_version/);
  await assert.rejects(loadBarnAvailabilityPublication({ env, now: () => now + 24 * 60 * 60 * 1000, fetchImpl: async () => ({ ok: true, json: async () => snapshot }) }), /stale/);
});

test("only allowlisted, explicitly listed records supply public claims and canonical routes", () => {
  const payload = readFixture();
  const projected = projectBarnAvailability(payload, localRecords, now);
  const publicJson = JSON.stringify(projected);
  for (const privateField of ["snapshot_revision", "generated_at", "fixture-barn-1", "fixture-crm-1", "fixture-puppy-1", "fixture-litter-1", "checked_at", "release_state", "www.redranchdogs.com"]) {
    assert.ok(!publicJson.includes(privateField), privateField);
  }
  assert.deepEqual(projected.puppies, [{
    slug: "fixture-spruce", name: "Fictional Spruce", litterName: "Fictional Evergreen Litter", gender: "Female",
    status: "Available", birthDate: "October 26, 2026", goHome: "December 17, 2026 to December 21, 2026", price: "$2,800",
  }]);
  const rendered = applyAvailabilityPublication(localRecords.litters, localRecords.puppies, projected);
  assert.equal(rendered.puppies[0].slug, "fixture-spruce");
  assert.equal(rendered.puppies[0].status, "Available");
  assert.equal(rendered.puppies[0].price, "$2,800");
  assert.match(rendered.puppies[0].goHomeDate, /^Estimated December 17/);
  assert.equal(rendered.puppies[1].status, "Availability to be confirmed");
  assert.equal(rendered.puppies[1].price, "");
  assert.ok(!Object.hasOwn(rendered.puppies[1], "matchedFamilyDisplay"));
  assert.ok(!Object.hasOwn(rendered.puppies[0], "sourcePuppyId"));
  assert.equal(listsAvailablePuppies(rendered.litters[0]), true);
  assert.equal(litterCardPrice(rendered.litters[0], rendered.puppies).value, "$2,800");
});

test("cleared listing, changed litter, duplicate key and stale parent evidence withhold claims", () => {
  const input = readFixture();
  const tests = [
    (snapshot) => { snapshot.puppies[0].listing = { state: "unlisted", label: null, url: null }; },
    (snapshot) => { snapshot.puppies[0].litter_id = snapshot.litters[1].litter_id; },
    (snapshot) => { snapshot.puppies[1].listing = { ...listed, url: publicUrl("fixture-spruce") }; },
    (snapshot) => { snapshot.litters[0].website.checked_at = "2026-12-06T20:00:00Z"; },
    (snapshot) => { snapshot.litters[0].crm.revision = "unverified"; },
  ];
  for (const invalidate of tests) {
    const snapshot = JSON.parse(JSON.stringify(input));
    invalidate(snapshot);
    assert.deepEqual(projectBarnAvailability(snapshot, localRecords, now).puppies, []);
  }
  const hidden = { ...localRecords, puppies: localRecords.puppies.map((puppy) => ({ ...puppy, visibility: "hidden" })) };
  assert.deepEqual(projectBarnAvailability(input, hidden, now).puppies, []);
});

test("reserved and home stay distinct and their prices remain unpublished", () => {
  const snapshot = readFixture();
  snapshot.puppies[0].status = "reserved";
  snapshot.puppies[1].status = "placed";
  snapshot.puppies[1].price = { currency: "USD", amount_cents: 300000 };
  snapshot.puppies[1].listing = { ...listed, url: publicUrl("fixture-cedar") };
  const publication = projectBarnAvailability(snapshot, localRecords, now);
  assert.deepEqual(publication.puppies.map(({ status, price }) => [status, price]), [["Reserved", ""], ["Home", ""]]);
  const rendered = applyAvailabilityPublication(localRecords.litters, localRecords.puppies, publication);
  assert.equal(litterCardAvailability(rendered.litters[0], rendered.puppies).tone, "neutral");
});

test("unavailable records in a valid or expired publication remain neutral", () => {
  const rendered = applyAvailabilityPublication(localRecords.litters, localRecords.puppies);
  assert.equal(rendered.puppies[0].price, "");
  assert.equal(rendered.puppies[0].status, "Availability to be confirmed");
  assert.equal(rendered.litters[0].litterAvailabilityConfirmed, false);
  assert.equal(litterCardAvailability(rendered.litters[0], rendered.puppies).tone, "neutral");
  assert.equal(litterCardPrice(rendered.litters[0], rendered.puppies), null);
});
