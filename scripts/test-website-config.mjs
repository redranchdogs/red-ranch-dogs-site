import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHmac, generateKeyPairSync, randomBytes } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { devNull, tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { createFormsHandler } from "../api/forms.js";
import * as reply from "../api/meta-reply.js";
import * as webhook from "../api/meta-webhook.js";
import { readSnapshot } from "../lib/website-snapshot.js";
import { createResponse } from "./handler-response.mjs";

const read = file => readFileSync(new URL(`../${file}`, import.meta.url), "utf8");
const root = fileURLToPath(new URL("..", import.meta.url));
const snapshotUrl = "https://snapshot.invalid/api/integrations/website/public-snapshot";

function settingNames(...files) {
  const names = new Set();
  for (const file of files) {
    for (const [, name] of read(file).matchAll(/\benv\.([A-Z][A-Z0-9_]*)\b/g)) {
      if (name !== "VERCEL" && name !== "VERCEL_ENV") names.add(name);
    }
  }
  return names;
}

const serverNames = settingNames("api/forms.js", "lib/website-snapshot.js", "api/meta-webhook.js", "api/meta-reply.js");

test("the example lists each website setting once and leaves every value empty", () => {
  const analytics = settingNames("src/ga4.js");
  assert.deepEqual(analytics, new Set(["VITE_GA_MEASUREMENT_ID", "VITE_GA_DEBUG_MODE"]));
  assert.ok([...serverNames].every(name => !name.startsWith("VITE_")), "Server settings must stay private");
  const required = new Set([...serverNames, ...analytics]);
  for (const [index, line] of read(".env.example").split(/\r?\n/).entries()) {
    if (!line || /^# [^=]+$/.test(line)) continue;
    // Never echo the offending line, even when the example contains a value.
    const match = /^([A-Z][A-Z0-9_]*)=$/.exec(line);
    assert.ok(match, `Expected an empty assignment on line ${index + 1}`);
    assert.ok(required.delete(match[1]), `Unknown or duplicate setting on line ${index + 1}`);
  }
  assert.deepEqual([...required], [], "Missing website settings");
});

// Never inherit another checkout's Git index or the developer's global exclusions.
const gitEnv = { PATH: process.env.PATH, GIT_CONFIG_NOSYSTEM: "1", GIT_CONFIG_GLOBAL: devNull };

function trackedIgnoredCount(cwd) {
  // A forced add bypasses ignore rules. Ask for a constant instead of private filenames.
  const args = ["ls-files", "--cached", "--ignored", "--exclude-from=.gitignore", "--format=ignored"];
  return execFileSync("git", args, { cwd, env: gitEnv, encoding: "utf8" }).split("\n").filter(Boolean).length;
}

test("the repository index contains no files excluded by the root Git rules", t => {
  if (!existsSync(join(root, ".git"))) return t.skip("Source archive without a Git index");
  assert.equal(trackedIgnoredCount(root), 0, "Review tracked ignored files privately before publishing");
});

test("Git keeps only the root dotenv example, and deployment rules exclude it too", t => {
  const cwd = mkdtempSync(join(tmpdir(), "website-config-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const options = { cwd, env: gitEnv };
  execFileSync("git", ["init", "--quiet", "--template="], options);
  const privatePaths = [
    ".env", ".env.local", ".env.production", ".env.production.local", ".env.preview",
    ".env.test", ".env.development.local", ".env.example.bak", ".envrc", ".env-staging",
    ".env copy", ".env~", "dev/.env_backup", "api/.env.example", "api/.env.preview.local",
    "dev/local.env", "dev/site.env.test", "dev/site.env.production.local",
    "intake.pem", "local/signing.key", "backup.pem.bak", "signing.p8", "auth.pkcs8",
    "intake.key.b64", "intake.der.b64", "intake.pkcs8.base64", "signing.jwk.json",
    "private.der", "signing.p12", "local/login.pfx", "signing.jwk", "signing.pk8", "signing.jks",
    "id_ed25519", "private-key.json", "crm-intake-private-key.txt", "CRM_INTAKE_PRIVATE_KEY",
    "keys.json", ".secrets", "secrets.json", "token.json", "local/service_account.json",
    "credentials.json", "api/service-account-dev.json", "client_secret_fixture.json",
    "keys/intake", "secrets/bridge", ".private/records.csv", "private/backup.zip",
    "private-exports/leads.csv", "local/exports/forms.xlsx", "forms.private.json",
    ".private-exports/mock.json", "exports-private/records.tsv", "private-export.csv",
    "private-exports.zip", "private_exports.tar.gz", "leads-export.csv", "website-leads.tsv",
    "backups/records.sql.gz", "outputs/drive-folder-index.json", "drive-folder-index.json",
    "lead-queue-snapshot.tsv", "content-sheet-exports/puppy-tracker.tsv", "local/mock.sqlite"
  ];
  const publicPaths = [
    "api/forms.js", "src/data/puppies.json", "scripts/export-content-sheets.mjs", "public/icon.webp",
    "scripts/test.env.mjs", "src/form.key.js", "contracts/lead-source-cases.json", "data/public.tsv"
  ];
  const input = [...privatePaths, ".env.example", ...publicPaths].join("\n") + "\n";
  for (const rules of [".gitignore", ".vercelignore"]) {
    writeFileSync(join(cwd, ".gitignore"), read(rules));
    const args = ["-c", "core.ignoreCase=false", "check-ignore", "--no-index", "--stdin"];
    const ignored = execFileSync("git", args, { ...options, input, encoding: "utf8" });
    const expected = rules === ".gitignore" ? privatePaths : [...privatePaths, ".env.example"];
    assert.deepEqual(ignored.trimEnd().split("\n"), expected, rules);
  }

  // Only the temporary repository gets empty files and a simulated forced add.
  writeFileSync(join(cwd, ".gitignore"), read(".gitignore"));
  mkdirSync(join(cwd, "private"));
  const forced = [".env.preview", "intake.pem", "private/fixture.json"];
  for (const file of [".env.example", ...forced]) writeFileSync(join(cwd, file), "");
  execFileSync("git", ["add", "--", ".env.example"], options);
  assert.equal(trackedIgnoredCount(cwd), 0);
  execFileSync("git", ["add", "--force", "--", ...forced], options);
  assert.equal(trackedIgnoredCount(cwd), forced.length);
});

function disconnect(t) {
  const saved = process.env;
  const blocked = t.mock.fn(() => { throw new Error("Unexpected external call"); });
  t.mock.method(globalThis, "fetch", blocked);
  process.env = {};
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
  const intake = { CRM_INTAKE_URL: "https://intake.invalid", CRM_INTAKE_PRIVATE_KEY: key.toString("base64") };
  const extended = { WEBSITE_CRM_EXTENDED_INTAKE_ENABLED: "true" };
  const body = {
    submissionId: "offline-form", email: "fixture@example.invalid", name: "Fixture", message: "Test",
    phone: "fictional", preferredBreed: "Cavapoo", processAgreement: "yes", signature: "Fixture"
  };
  for (const settings of [
    {}, extended,
    { ...extended, CRM_INTAKE_URL: intake.CRM_INTAKE_URL },
    { ...extended, CRM_INTAKE_PRIVATE_KEY: intake.CRM_INTAKE_PRIVATE_KEY },
    { RED_RANCH_BRIDGE_URL: "https://bridge.invalid" },
    { RED_RANCH_BRIDGE_SECRET: "fixture" },
    { ...extended, CRM_INTAKE_URL: intake.CRM_INTAKE_URL, RED_RANCH_BRIDGE_SECRET: "fixture" },
    { FORM_SHEET_ID: "fixture", FORM_SHEET_NAME: "fixture" },
    { RESEND_API_KEY: "fixture", FORM_TO_EMAIL: body.email },
    { RESEND_API_KEY: "fixture", FORM_FROM_EMAIL: body.email },
    { FORM_TO_EMAIL: body.email, FORM_FROM_EMAIL: body.email }
  ]) {
    process.env = { VERCEL_ENV: "production", ...settings };
    for (const [formType, status] of [["contact", 500], ["newsletter", 500], ["application", 503]]) {
      const result = await handler({ method: "POST", body: { ...body, formType } }, createResponse());
      assert.equal(result.statusCode, status, `${formType} with ${Object.keys(settings).join(", ") || "no settings"}`);
    }
  }
  process.env = { VERCEL_ENV: "production", ...intake };
  const contact = await handler({ method: "POST", body: { ...body, formType: "contact" } }, createResponse());
  assert.equal(contact.statusCode, 500, "Intake credentials alone must not opt contacts into extended intake");
});

test("a read-only snapshot stays off with any setting absent or blank", async t => {
  const request = disconnect(t);
  const complete = {
    WEBSITE_CRM_SNAPSHOT_ENABLED: "true",
    WEBSITE_CRM_SNAPSHOT_URL: snapshotUrl,
    WEBSITE_CRM_SNAPSHOT_TOKEN: randomBytes(32).toString("hex")
  };
  for (const name of Object.keys(complete)) {
    const env = { ...complete };
    delete env[name];
    assert.deepEqual(await readSnapshot([], [], env, request), { state: "off" }, name);
    env[name] = "  ";
    assert.deepEqual(await readSnapshot([], [], env, request), { state: "off" }, name);
  }
});

test("Vite exposes the snapshot decision without exposing server settings", async t => {
  disconnect(t);
  const { resolveConfig } = await import("vite");
  const marker = randomBytes(32).toString("hex");
  // Exercise aliases too, where only the value appears in the browser settings.
  const settings = Object.fromEntries([...serverNames].map(name => [name, marker]));
  for (const enabled of [false, true]) {
    process.env = {
      ...settings,
      WEBSITE_CRM_SNAPSHOT_ENABLED: "true",
      WEBSITE_CRM_SNAPSHOT_URL: snapshotUrl,
      WEBSITE_CRM_SNAPSHOT_TOKEN: enabled ? marker : ""
    };
    // Match Vite build's mode and NODE_ENV without loading local dotenv files.
    const config = await resolveConfig({ root, envDir: false }, "build", "production", "production");
    assert.ok(config.isProduction && config.mode === "production");
    assert.ok(config.define?.["import.meta.env.CRM_SNAPSHOT"] === JSON.stringify(enabled));
    const client = JSON.stringify([config.env, config.define]);
    assert.ok(![marker, snapshotUrl, ...serverNames].some(value => client.includes(value)),
      "Server configuration reached the browser");
  }
});

test("Meta verification, webhook signing and replies require separate settings", async t => {
  const blocked = disconnect(t);
  t.mock.method(console, "info", () => {});
  const deps = { fetch: blocked, sendAlert: blocked, awaitDelivery: true };
  const url = "https://meta.invalid/?hub.mode=subscribe&hub.verify_token=fixture&hub.challenge=check";
  const body = JSON.stringify({ object: "page", entry: [] });
  const signature = createHmac("sha256", "fixture").update(body).digest("hex");
  for (const settings of [
    {}, { META_PAGE_ACCESS_TOKEN: "fixture" }, { META_REPLY_SECRET: "fixture" },
    { META_VERIFY_TOKEN: "fixture" }, { META_APP_SECRET: "fixture" }
  ]) {
    process.env = settings;
    assert.equal((await reply.GET(new globalThis.Request(url), deps)).status, 503);
    assert.equal((await reply.POST(new globalThis.Request(url, { method: "POST" }), deps)).status, 503);
    assert.equal((await webhook.GET(new globalThis.Request(url))).status, settings.META_VERIFY_TOKEN ? 200 : 403);
    const headers = { "x-hub-signature-256": `sha256=${signature}` };
    const post = new globalThis.Request(url, { method: "POST", headers, body });
    assert.equal((await webhook.POST(post, deps)).status, settings.META_APP_SECRET ? 200 : 401);
  }
});
