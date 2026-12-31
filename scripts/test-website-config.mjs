import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { generateKeyPairSync, randomBytes } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { devNull, tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { createFormsHandler } from "../api/forms.js";
import * as reply from "../api/meta-reply.js";
import * as webhook from "../api/meta-webhook.js";
import { readSnapshot } from "../lib/website-snapshot.js";
import { createResponse } from "./handler-response.mjs";

const read = file => readFileSync(new URL(`../${file}`, import.meta.url), "utf8");

test("the example lists each website setting once and leaves every value empty", () => {
  const required = new Set();
  for (const file of ["api/forms.js", "lib/website-snapshot.js", "api/meta-webhook.js", "api/meta-reply.js", "src/ga4.js"]) {
    for (const [, name] of read(file).matchAll(/\benv\.([A-Z][A-Z0-9_]*)\b/g)) {
      if (name !== "VERCEL" && name !== "VERCEL_ENV") required.add(name);
    }
  }
  for (const [index, line] of read(".env.example").split(/\r?\n/).entries()) {
    if (!line || /^# [^=]+$/.test(line)) continue;
    // Never echo the offending line, even when the example contains a value.
    const match = /^([A-Z][A-Z0-9_]*)=$/.exec(line);
    assert.ok(match, `Expected an empty assignment on line ${index + 1}`);
    assert.ok(required.delete(match[1]), `Unknown or duplicate setting on line ${index + 1}`);
  }
  assert.deepEqual([...required], [], "Missing website settings");
});

test("Git keeps only the root dotenv example, and deployment rules exclude it too", t => {
  const cwd = mkdtempSync(join(tmpdir(), "website-config-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  // Use only this project's patterns, never the developer's global Git exclusions.
  const env = { PATH: process.env.PATH, GIT_CONFIG_NOSYSTEM: "1", GIT_CONFIG_GLOBAL: devNull };
  execFileSync("git", ["init", "--quiet", "--template="], { cwd, env });
  const privatePaths = [
    ".env", ".env.local", ".env.production", ".env.production.local", ".env.preview",
    ".env.test", ".env.development.local", ".env.example.bak", ".envrc", ".env-staging",
    "api/.env.example", "api/.env.preview.local", "dev/local.env", "dev/site.env.test",
    "intake.pem", "local/signing.key", "backup.pem.bak", "signing.p8", "auth.pkcs8",
    "private.der", "signing.p12", "local/login.pfx", "signing.jwk", "id_ed25519",
    "credentials.json", "api/service-account-dev.json", "client_secret_fixture.json",
    "keys/intake", "secrets/bridge", ".private/records.csv", "private/backup.zip",
    "private-exports/leads.csv", "local/exports/forms.xlsx", "forms.private.json",
    "backups/records.sql.gz", "outputs/drive-folder-index.json", "drive-folder-index.json",
    "lead-queue-snapshot.tsv", "content-sheet-exports/puppy-tracker.tsv", "local/mock.sqlite"
  ];
  const publicPaths = ["api/forms.js", "src/data/puppies.json", "scripts/export-content-sheets.mjs", "public/icon.webp"];
  const input = [...privatePaths, ".env.example", ...publicPaths].join("\n") + "\n";
  for (const rules of [".gitignore", ".vercelignore"]) {
    writeFileSync(join(cwd, ".gitignore"), read(rules));
    const ignored = execFileSync("git", ["check-ignore", "--no-index", "--stdin"], { cwd, env, input, encoding: "utf8" });
    const expected = rules === ".gitignore" ? privatePaths : [...privatePaths, ".env.example"];
    assert.deepEqual(ignored.trimEnd().split("\n"), expected, rules);
  }
});

function disconnect(t) {
  const saved = process.env;
  const blocked = t.mock.fn(() => { throw new Error("Unexpected external call"); });
  t.mock.method(globalThis, "fetch", blocked);
  t.after(() => {
    process.env = saved;
    assert.equal(blocked.mock.callCount(), 0, "No provider requests or notifications expected");
  });
  return blocked;
}

test("absent or partial intake, bridge and email settings cannot confirm form delivery", async t => {
  const blocked = disconnect(t);
  const handler = createFormsHandler({ sendPuppyAlertWelcomeEmail: blocked });
  const key = generateKeyPairSync("ed25519").privateKey.export({ type: "pkcs8", format: "der" });
  const body = {
    submissionId: "offline-form", email: "fixture@example.invalid", name: "Fixture", message: "Test",
    phone: "fictional", preferredBreed: "Cavapoo", processAgreement: "yes", signature: "Fixture"
  };
  for (const settings of [
    {},
    { CRM_INTAKE_URL: "https://intake.invalid" },
    { CRM_INTAKE_PRIVATE_KEY: key.toString("base64") },
    { RED_RANCH_BRIDGE_URL: "https://bridge.invalid" },
    { RED_RANCH_BRIDGE_SECRET: "fixture" },
    { FORM_SHEET_ID: "fixture", FORM_SHEET_NAME: "fixture" },
    { RESEND_API_KEY: "fixture", FORM_TO_EMAIL: body.email }
  ]) {
    process.env = { VERCEL_ENV: "production", WEBSITE_CRM_EXTENDED_INTAKE_ENABLED: "true", ...settings };
    for (const [formType, status] of [["contact", 500], ["newsletter", 500], ["application", 503]]) {
      const result = await handler({ method: "POST", body: { ...body, formType } }, createResponse());
      assert.equal(result.statusCode, status, `${formType} with ${Object.keys(settings).join(", ") || "no settings"}`);
    }
  }
});

test("a read-only snapshot stays off with any setting absent or blank", async t => {
  const request = t.mock.fn();
  const complete = {
    WEBSITE_CRM_SNAPSHOT_ENABLED: "true",
    WEBSITE_CRM_SNAPSHOT_URL: "https://snapshot.invalid/api/integrations/website/public-snapshot",
    WEBSITE_CRM_SNAPSHOT_TOKEN: randomBytes(32).toString("hex")
  };
  for (const name of Object.keys(complete)) {
    const env = { ...complete };
    delete env[name];
    assert.deepEqual(await readSnapshot([], [], env, request), { state: "off" }, name);
    env[name] = "  ";
    assert.deepEqual(await readSnapshot([], [], env, request), { state: "off" }, name);
  }
  assert.equal(request.mock.callCount(), 0);
});

test("incomplete Meta settings reject requests before lookup, reply or alert", async t => {
  const blocked = disconnect(t);
  t.mock.method(console, "info", () => {});
  const deps = { fetch: blocked, sendAlert: blocked, awaitDelivery: true };
  const url = "https://meta.invalid/?hub.mode=subscribe&hub.verify_token=fixture&hub.challenge=check";
  for (const settings of [{}, { META_PAGE_ACCESS_TOKEN: "fixture" }, { META_REPLY_SECRET: "fixture" }]) {
    process.env = settings;
    assert.equal((await reply.GET(new globalThis.Request(url), deps)).status, 503);
    assert.equal((await reply.POST(new globalThis.Request(url, { method: "POST" }), deps)).status, 503);
    assert.equal((await webhook.GET(new globalThis.Request(url))).status, 403);
    const post = new globalThis.Request(url, { method: "POST", body: "{}" });
    assert.equal((await webhook.POST(post, deps)).status, 401);
  }
});
