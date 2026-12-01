import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  AVAILABILITY_MAX_AGE_MS,
  AVAILABILITY_PATH,
  fetchAvailabilitySnapshot,
  hasFreshEvidence,
  isFreshAvailabilitySnapshot,
  toBarnAvailabilityId,
  validateAvailabilitySnapshot,
} from "./availability-contract.mjs";

const fixtureBytes = readFileSync(new URL("./availability.valid.json", import.meta.url));
const fixture = JSON.parse(fixtureBytes);
const now = Date.parse(fixture.generated_at);
const endpoint = `https://barn.example.test${AVAILABILITY_PATH}`;

test("contract and fictional fixture match the v1.0.0 spec artifacts", () => {
  const schema = readFileSync(new URL("./availability.schema.json", import.meta.url));
  const sha256 = (value) => createHash("sha256").update(value).digest("hex");
  assert.equal(sha256(schema), "90c076b384976a849a727b39f267effd88003b20569fd7724a3f902db2a0df89");
  assert.equal(sha256(fixtureBytes), "58d3b85d80059f8108ac3ac2a9e5c86c19b3d7af2cd1d271b974a8862747e78a");
  assert.equal(validateAvailabilitySnapshot(fixture, now), fixture);
});

test("freshness has a 24-hour bound for the snapshot and requested owners", () => {
  const record = fixture.puppies[0];
  assert.equal(hasFreshEvidence(fixture, record, undefined, now), true);
  assert.equal(hasFreshEvidence(fixture, record, ["barn"], Date.parse(record.barn.checked_at) + AVAILABILITY_MAX_AGE_MS), true);
  assert.equal(hasFreshEvidence(fixture, record, ["barn"], Date.parse(record.barn.checked_at) + AVAILABILITY_MAX_AGE_MS + 1), false);
  assert.equal(isFreshAvailabilitySnapshot(fixture, now + AVAILABILITY_MAX_AGE_MS), true);
  assert.equal(isFreshAvailabilitySnapshot(fixture, now + AVAILABILITY_MAX_AGE_MS + 1), false);
  assert.equal(isFreshAvailabilitySnapshot(fixture, now - 1), false);
  assert.equal(hasFreshEvidence(fixture, {
    ...record,
    website: { revision: "unverified", checked_at: fixture.generated_at },
  }, undefined, now), false);
  assert.equal(hasFreshEvidence(fixture, {
    ...record,
    website: { revision: "unverified", checked_at: fixture.generated_at },
  }, ["barn", "crm"], now), true);
});

for (const [name, mutate, expected] of [
  ["unsupported version", (value) => { value.schema_version = "2.0.0"; }, /schema_version/],
  ["unexpected fields", (value) => { value.litters[0].internal_notes = "fixture note"; }, /exact contract fields/],
  ["missing fields", (value) => { delete value.puppies[0].crm; }, /exact contract fields/],
  ["duplicate litter IDs", (value) => { value.litters.push(value.litters[0]); }, /unique ID/],
  ["duplicate puppy IDs", (value) => { value.puppies.push(value.puppies[0]); }, /unique ID/],
  ["orphan puppies", (value) => { value.puppies[0].litter_id = "unknown-litter"; }, /existing litter ID/],
  ["unsupported status", (value) => { value.puppies[0].status = "home"; }, /status/],
  ["non-integer prices", (value) => { value.puppies[0].price.amount_cents = 250000.1; }, /amount_cents/],
  ["zero prices", (value) => { value.puppies[0].price.amount_cents = 0; }, /amount_cents/],
  ["impossible dates", (value) => { value.litters[0].birth_date = "2026-11-31"; }, /calendar date/],
  ["reversed go-home windows", (value) => { value.litters[0].expected_go_home.earliest = "2026-12-22"; }, /earliest on or before latest/],
  ["birth dates on planned litters", (value) => { value.litters[1].birth_date = value.litters[0].birth_date; }, /null before birth/],
  ["time without a timezone", (value) => { value.generated_at = "2026-12-07T15:00:00"; }, /timestamp with a timezone/],
  ["snapshot after consumer clock", (value) => { value.generated_at = "2026-12-07T15:00:01Z"; }, /consumer clock/],
  ["owner evidence after generation", (value) => { value.puppies[0].crm.checked_at = "2026-12-07T15:00:01Z"; }, /evidence at or before/],
  ["invalid listing host", (value) => { value.puppies[0].listing.url = "https://www.redranchdogs.com.example.test/puppies/fixture"; }, /website URL shape/],
  ["unlisted record with a link", (value) => { value.puppies[0].listing.state = "unlisted"; }, /null label and URL/],
  ["listed record without a link", (value) => { value.puppies[0].listing.url = null; }, /label and URL/],
]) {
  test(`contract rejects ${name}`, () => {
    const snapshot = structuredClone(fixture);
    mutate(snapshot);
    assert.throws(() => validateAvailabilitySnapshot(snapshot, now), expected);
  });
}

test("preserves reserved and placed as exact wire statuses", () => {
  const snapshot = structuredClone(fixture);
  snapshot.puppies[0].status = "reserved";
  snapshot.puppies[1].status = "placed";
  assert.deepEqual(validateAvailabilitySnapshot(snapshot, now).puppies.map((puppy) => puppy.status), ["reserved", "placed"]);
});

test("Barn IDs are deterministic and preserve source spelling", () => {
  assert.equal(toBarnAvailabilityId("12"), "barn-12");
  assert.equal(toBarnAvailabilityId("legacy-pup"), "barn-legacy-pup");
  assert.match(toBarnAvailabilityId("Legacy-Pup"), /^sha-[a-f0-9]{60}$/);
  assert.equal(toBarnAvailabilityId("Legacy-Pup"), toBarnAvailabilityId("Legacy-Pup"));
  assert.notEqual(toBarnAvailabilityId("legacy-pup"), toBarnAvailabilityId("Legacy-Pup"));
  assert.notEqual(toBarnAvailabilityId("legacy-pup"), toBarnAvailabilityId("legacy-pup\n"));
  assert.throws(() => toBarnAvailabilityId(""), /native ID string/);
});

test("reader sends a bounded bearer GET with caching and redirects disabled", async () => {
  const snapshot = await fetchAvailabilitySnapshot({
    url: endpoint,
    token: "fixture-token",
    now: () => now,
    fetchImpl: (url, request) => {
      assert.equal(url, endpoint);
      assert.equal(request.method, "GET");
      assert.deepEqual(request.headers, { Accept: "application/json", Authorization: "Bearer fixture-token" });
      assert.equal(request.redirect, "error");
      assert.equal(request.cache, "no-store");
      assert.ok(request.signal instanceof AbortSignal);
      return Promise.resolve(Response.json(fixture));
    },
  });
  assert.deepEqual(snapshot, fixture);
});

test("reader rejects unsafe URL inputs and malformed credentials before making a request", async () => {
  let calls = 0;
  const fetchImpl = () => { calls += 1; };
  const token = "fixture-token";
  for (const url of [
    `http://barn.example.test${AVAILABILITY_PATH}`,
    "https://barn.example.test/another-route",
    `${endpoint}?configuration=invalid`,
    `https://fixture-credentials@barn.example.test${AVAILABILITY_PATH}`,
  ]) {
    await assert.rejects(fetchAvailabilitySnapshot({ url, token, fetchImpl }), /endpoint URL/);
  }
  await assert.rejects(fetchAvailabilitySnapshot({ url: endpoint, token: "fixture\ncredentials", fetchImpl }), /bearer token/);
  assert.equal(calls, 0);
});

test("reader rejects redirects, unauthorized and incompatible responses", async () => {
  const request = { url: endpoint, token: "fixture-token", now: () => now };
  await assert.rejects(fetchAvailabilitySnapshot({
    ...request,
    fetchImpl: async () => Response.redirect("https://redirect.example.test/"),
  }), /HTTP 302/);
  await assert.rejects(fetchAvailabilitySnapshot({
    ...request,
    fetchImpl: async () => new Response(null, { status: 401 }),
  }), /HTTP 401/);
  await assert.rejects(fetchAvailabilitySnapshot({
    ...request,
    fetchImpl: async () => Response.json({ ...fixture, schema_version: "1.1.0" }),
  }), /schema_version/);
});
