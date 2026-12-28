import assert from "node:assert/strict";
import test from "node:test";
import handler from "../api/waitlist.js";
import { createResponse } from "./handler-response.mjs";

const headers = ["position", "breed", "display_name", "status", "show_publicly", "public_notes", "private_notes"];

async function read(t, values, method = "GET") {
  const url = "https://bridge.invalid/waitlist";
  const key = "local-test";
  const bridge = t.mock.method(globalThis, "fetch", async () => ({
    ok: true,
    text: async () => JSON.stringify({ ok: true, values })
  }));
  const saved = process.env;
  process.env = { ...saved, RED_RANCH_BRIDGE_URL: url, RED_RANCH_BRIDGE_SECRET: key };
  try {
    const result = await handler({ method }, createResponse());
    assert.equal(bridge.mock.callCount(), method === "GET" ? 1 : 0);
    if (method === "GET") {
      const [target, options] = bridge.mock.calls[0].arguments;
      assert.equal(target, url);
      assert.equal(JSON.parse(options.body).action, "getSheetValues");
    }
    return result;
  } finally {
    process.env = saved;
  }
}

test("waitlist keeps sheet order and exposes only public fields of active, visible rows", async (t) => {
  const result = await read(t, [
    headers,
    ["12", " Cavapoo ", " Test C. ", "Active", "Yes", " Spring ", "internal"],
    ["4", "Cavapoo", "Test D.", "Active", "No"],
    ["3", "Cavapoo", "Test E.", "Inactive", "Yes"],
    ["0", "Cavapoo", "", "Active", "Yes"],
    ["5", "", "Test F.", "Active", "Yes"],
    ["2", "Goldendoodle", "Test A.", "active", "YES"]
  ]);
  assert.equal(result.statusCode, 200);
  assert.equal(result.headers["Cache-Control"], "s-maxage=60, stale-while-revalidate=300");
  assert.deepEqual(result.body.publicRows, [
    { breed: "Cavapoo", display_name: "Test C.", status: "Active", show_publicly: "Yes", public_notes: "Spring" },
    { breed: "Goldendoodle", display_name: "Test A.", status: "active", show_publicly: "YES", public_notes: "" }
  ]);
});

test("headers without rows give an empty public list", async (t) => {
  const result = await read(t, [headers]);
  assert.equal(result.statusCode, 200);
  assert.deepEqual(result.body.publicRows, []);
});

test("missing position header still makes the sheet unavailable", async (t) => {
  const result = await read(t, [headers.slice(1)]);
  assert.equal(result.statusCode, 503);
  assert.equal(result.headers["Cache-Control"], "no-store");
  assert.equal(result.body.publicRows, undefined);
});

test("unsupported waitlist methods never reach the bridge", async (t) => {
  const result = await read(t, [], "POST");
  assert.equal(result.statusCode, 405);
  assert.equal(result.headers.Allow, "GET");
});
