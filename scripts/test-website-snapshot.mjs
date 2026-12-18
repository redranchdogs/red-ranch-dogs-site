import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import test from "node:test";
import { readSnapshot } from "../lib/website-snapshot.js";
import handler from "../api/puppy-availability.js";

const env = {
  WEBSITE_CRM_SNAPSHOT_ENABLED: "true",
  WEBSITE_CRM_SNAPSHOT_URL: "https://example.invalid/api/integrations/website/public-snapshot",
  WEBSITE_CRM_SNAPSHOT_TOKEN: randomBytes(32).toString("hex")
};
const litters = [{ slug: "sample" }];
const puppies = [{ slug: "sample-one", litterSlug: "sample", status: "Available" }];
const hash = url => createHash("sha256").update(url).digest("hex");
const canonical = "https://www.redranchdogs.com/puppies/sample-one";
const row = { listingKey: hash(canonical), status: "available" };
const now = Date.now();
const iso = delta => new Date(now + delta).toISOString();
const snapshot = {
  version: 1, generatedAt: iso(-1000), validUntil: iso(60000), puppies: [row],
  waitlists: [{ breed: "Cavapoo", publishedActive: 2 }]
};
const success = data => async () => ({ status: 200, json: async () => data });
const read = (patch, pages = puppies, groups = litters) =>
  readSnapshot(pages, groups, env, success({ ...snapshot, ...patch }), () => now);

test("flag and both configuration fields required, reject unsafe access before fetch", async () => {
  let calls = 0;
  const check = patch => readSnapshot(puppies, litters, { ...env, ...patch }, () => { calls++; });
  for (const key of Object.keys(env)) assert.equal((await check({ [key]: "" })).state, "off");
  assert.equal((await check({ WEBSITE_CRM_SNAPSHOT_ENABLED: "false" })).state, "off");
  assert.equal((await check({ WEBSITE_CRM_SNAPSHOT_TOKEN: randomBytes(4).toString("hex") })).state, "review");
  for (const url of ["http://example.invalid", env.WEBSITE_CRM_SNAPSHOT_URL + "?extra=1"]) {
    assert.equal((await check({ WEBSITE_CRM_SNAPSHOT_URL: url })).state, "review");
  }
  assert.equal(calls, 0);
});

test("one no-store authenticated read per request, bad bearer and outages mean review", async () => {
  for (const status of [404, 401, 503]) {
    let authenticated = false;
    const result = await readSnapshot(puppies, litters, env, async (url, options) => {
      authenticated = url.href === env.WEBSITE_CRM_SNAPSHOT_URL &&
        options.headers.Authorization === "Bearer " + env.WEBSITE_CRM_SNAPSHOT_TOKEN &&
        options.cache === "no-store" && options.redirect === "error" && options.credentials === "omit" &&
        !options.body && options.signal instanceof globalThis.AbortSignal;
      return { status };
    });
    assert.ok(authenticated);
    assert.deepEqual(result, { state: "review" });
  }
  const offline = await readSnapshot(puppies, litters, env, async () => { throw Error(); });
  assert.deepEqual(offline, { state: "review" });
});

test("only an exact, unique, listed canonical URL can retain a static claim", async () => {
  const result = await read({});
  assert.deepEqual(result.available, ["sample-one"]);
  assert.equal(result.counts.get("Cavapoo"), 2);
  for (const url of [canonical + "/", canonical.toUpperCase(), canonical.replace("www.", ""), canonical + "-extra"]) {
    const missing = await read({ puppies: [{ ...row, listingKey: hash(url) }] });
    assert.deepEqual(missing.available, []);
    assert.equal(missing.review, true);
  }
  for (const pages of [[...puppies, ...puppies], [], [{ ...puppies[0], visibility: "hidden" }],
    [{ ...puppies[0], status: "Reserved" }]]) assert.deepEqual((await read({}, pages)).available, []);
  for (const groups of [[], [...litters, ...litters], [{ ...litters[0], visibility: "private" }]]) {
    assert.deepEqual((await read({}, puppies, groups)).available, []);
  }
  for (const status of ["reserved", "hold", "placed", "unknown", null]) {
    const blocked = await read({ puppies: status ? [{ ...row, status }] : [] });
    assert.deepEqual(blocked.available, []);
    assert.equal(blocked.review, !status || status === "unknown");
  }
});

test("expired, stale, future, conflicting or malformed evidence fails closed", async () => {
  for (const patch of [{ generatedAt: iso(-86400001) }, { generatedAt: iso(1) }, { validUntil: iso(0) },
    { validUntil: "invalid" }, { version: 2 }, { puppies: [{ status: "available" }] },
    { puppies: [row, { ...row, status: "reserved" }] }, { puppies: [{ ...row, status: "Available" }] },
    { waitlists: [{ breed: "Cavapoo", publishedActive: -1 }] }]) {
    assert.deepEqual(await read(patch), { state: "review" });
  }
});

test("public function never exports counts or upstream records and disables caching", async t => {
  for (const [key, value] of Object.entries(env)) {
    const previous = process.env[key];
    process.env[key] = value;
    t.after(() => { if (previous == null) delete process.env[key]; else process.env[key] = previous; });
  }
  t.mock.method(globalThis, "fetch", success(snapshot));
  const response = {
    setHeader(key, value) { this[key] = value; },
    status(code) { this.code = code; return this; },
    json(body) { return body; },
    end() {}
  };
  const body = await handler({ method: "GET" }, response);
  assert.equal(response.code, 200);
  assert.match(response["Cache-Control"], /no-store/);
  assert.deepEqual(Object.keys(body).sort(), ["available", "remaining", "review", "validUntil"]);
  assert.deepEqual(body.available, []);
  await handler({ method: "POST" }, response);
  assert.equal(response.code, 405);
  delete process.env.WEBSITE_CRM_SNAPSHOT_ENABLED;
  await handler({ method: "GET" }, response);
  assert.equal(response.code, 404);
});
