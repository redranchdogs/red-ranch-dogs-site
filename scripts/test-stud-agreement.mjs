import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import vm from "node:vm";
import { saveStudAgreementPdf } from "../lib/stud-agreement-drive.js";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { createStudAgreementHandler } from "../api/stud-agreement.js";
import { buildSignedStudAgreementPdf } from "../lib/stud-agreement-pdf.js";
import {
  AGREEMENT_CHECKBOX_LABEL,
  agreementPlainText,
  chicagoDateParts,
  containsForbiddenDash,
  FEMALE_PRIORITY_CLAUSE,
  filledStudAgreement,
  resolveStudName,
  STUD_OWNER_EMAIL
} from "../src/studAgreementContract.js";

const TINY_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64"
);

function createResponse() {
  const state = { headers: {}, statusCode: 200, body: null };
  return {
    state,
    setHeader(key, value) {
      state.headers[key] = value;
    },
    status(code) {
      state.statusCode = code;
      return this;
    },
    json(body) {
      state.body = body;
      return state;
    }
  };
}

async function extractPdfText(bytes) {
  const loadingTask = getDocument({ data: new Uint8Array(bytes), useSystemFonts: true });
  const pdf = await loadingTask.promise;
  const pages = [];
  for (let index = 1; index <= pdf.numPages; index += 1) {
    const page = await pdf.getPage(index);
    const content = await page.getTextContent();
    pages.push(content.items.map((item) => item.str).join(" "));
  }
  return { pageCount: pdf.numPages, text: pages.join("\n") };
}

function sampleFields() {
  return {
    date: chicagoDateParts(new Date("2026-12-26T18:00:00Z")).longDate,
    studName: "Wyatt Earp",
    damOwnerName: "Jordan Hale",
    programName: "Hale Kennel",
    email: "jordan@example.com",
    phone: "254-555-0199",
    damName: "Maple"
  };
}

function sampleAudit() {
  return {
    agreementId: "11111111-2222-4333-8444-555555555555",
    signedAtCt: "December 26, 2026 at 12:00:00 PM CST",
    signedAtUtc: "2026-12-26T18:00:00.000Z",
    signerEmail: "jordan@example.com",
    ipAddress: "203.0.113.10",
    userAgent: "StudAgreementTest/1.0"
  };
}

assert.equal(resolveStudName("Wyatt", [{ name: "Wyatt Earp", slug: "wyatt-earp" }]), "Wyatt Earp");
assert.equal(containsForbiddenDash(agreementPlainText(sampleFields())), false);
assert.equal(containsForbiddenDash(AGREEMENT_CHECKBOX_LABEL), false);
assert.match(agreementPlainText(sampleFields()), /Priority of Red Ranch Dogs Females/);
assert.ok(agreementPlainText(sampleFields()).includes("The $1,500 stud fee is nonrefundable once paid; if a booking is bumped or a breeding does not take, the Dam Owner will receive a credit or a rebreed under the terms of this agreement, never a refund."));
assert.match(filledStudAgreement(sampleFields()).intro, /December 26, 2026/);
assert.ok(filledStudAgreement({ ...sampleFields(), damOwnerName: "  " }).intro.endsWith('and the Dam Owner named below:'));
assert.ok(filledStudAgreement(sampleFields()).intro.endsWith('and Jordan Hale ("Dam Owner"):'));
assert.match(filledStudAgreement(sampleFields()).sections[0].blocks[0].text, /Wyatt Earp/);
assert.match(filledStudAgreement(sampleFields()).sections[0].blocks[0].text, /Maple/);

const typedPdf = await buildSignedStudAgreementPdf({
  fields: sampleFields(),
  signature: { mode: "type", typedName: "Jordan Hale", pngBytes: TINY_PNG },
  audit: sampleAudit()
});
assert.equal(typedPdf.subarray(0, 4).toString(), "%PDF");
const typedExtract = await extractPdfText(typedPdf);
assert.ok(typedExtract.pageCount >= 3, "signed agreement should span the full contract");
for (const snippet of [
  "STUD CONTRACT",
  "Jordan Hale",
  "Hale Kennel",
  "jordan@example.com",
  "254-555-0199",
  "Wyatt Earp",
  "Maple",
  FEMALE_PRIORITY_CLAUSE.slice(0, 48),
  "Stud Service Fee: $1,500",
  "The $1,500 stud fee is nonrefundable once paid",
  "This Contract is governed by the laws of the State of Texas.",
  "11111111-2222-4333-8444-555555555555",
  "jordan@example.com",
  "203.0.113.10",
  "StudAgreementTest/1.0",
  "Jordan Hale"
]) {
  assert.ok(typedExtract.text.includes(snippet), `typed PDF missing: ${snippet}`);
}
assert.equal(containsForbiddenDash(typedExtract.text), false);
assert.ok(typedExtract.text.replace(/\s+/g, " ").includes("The $1,500 stud fee is nonrefundable once paid; if a booking is bumped or a breeding does not take, the Dam Owner will receive a credit or a rebreed under the terms of this agreement, never a refund."));

const drawnPdf = await buildSignedStudAgreementPdf({
  fields: sampleFields(),
  signature: { mode: "draw", pngBytes: TINY_PNG },
  audit: sampleAudit()
});
const drawnExtract = await extractPdfText(drawnPdf);
assert.ok(drawnExtract.text.includes(FEMALE_PRIORITY_CLAUSE.slice(0, 48)));
assert.ok(drawnExtract.pageCount >= 3);

const outDir = mkdtempSync(path.join(tmpdir(), "stud-agreement-"));
writeFileSync(path.join(outDir, "typed.pdf"), typedPdf);
writeFileSync(path.join(outDir, "drawn.pdf"), drawnPdf);

// Never touch a configured bridge during tests.
const skipDrive = async () => {};
const sent = [];
const handler = createStudAgreementHandler({
  savePdf: skipDrive,
  now: () => new Date("2026-12-26T18:00:00Z"),
  createId: () => "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee",
  emailConfigured: () => true,
  sendEmail: async (payload) => {
    sent.push(payload);
    return { accepted: payload.to, rejected: [] };
  }
});

const missingEmail = createStudAgreementHandler({
  emailConfigured: () => false
});
const missingResponse = createResponse();
await missingEmail(
  {
    method: "POST",
    headers: { "user-agent": "StudAgreementTest/1.0", "x-forwarded-for": "203.0.113.10" },
    body: {
      studName: "Wyatt Earp",
      damOwnerName: "Jordan Hale",
      email: "jordan@example.com",
      phone: "254-555-0199",
      damName: "Maple",
      agreed: true,
      signatureMode: "type",
      typedSignature: "Jordan Hale",
      signatureImage: `data:image/png;base64,${TINY_PNG.toString("base64")}`
    }
  },
  missingResponse
);
assert.equal(missingResponse.state.statusCode, 500);
assert.match(missingResponse.state.body.message, /not configured/);

const invalidResponse = createResponse();
await handler(
  { method: "POST", headers: {}, body: { email: "bad" } },
  invalidResponse
);
assert.equal(invalidResponse.state.statusCode, 400);

const honeypotResponse = createResponse();
await handler(
  {
    method: "POST",
    headers: {},
    body: { companyWebsite: "https://spam.example", studName: "Wyatt Earp" }
  },
  honeypotResponse
);
assert.equal(honeypotResponse.state.statusCode, 200);
assert.equal(sent.length, 0);

const successResponse = createResponse();
await handler(
  {
    method: "POST",
    headers: {
      "user-agent": "StudAgreementTest/1.0",
      "x-forwarded-for": "203.0.113.10, 10.0.0.1"
    },
    body: {
      studName: "Wyatt Earp",
      damOwnerName: "Jordan Hale",
      programName: "Hale Kennel",
      email: "jordan@example.com",
      phone: "254-555-0199",
      damName: "Maple",
      agreed: true,
      signatureMode: "type",
      typedSignature: "Jordan Hale",
      signatureImage: `data:image/png;base64,${TINY_PNG.toString("base64")}`
    }
  },
  successResponse
);
assert.equal(successResponse.state.statusCode, 200, successResponse.state.body?.message);
assert.deepEqual(successResponse.state.body.delivery, { client: true, owner: true });
assert.equal(sent.length, 1);
assert.deepEqual(sent[0].to, ["adam@redranchdogs.com", "jordan@example.com"]);
assert.equal(sent[0].subject, "Signed Stud Agreement: Wyatt Earp x Maple (Jordan Hale)");
assert.equal(successResponse.state.body.agreementId, "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee");
assert.ok(successResponse.state.body.pdfBase64);
const apiPdf = Buffer.from(successResponse.state.body.pdfBase64, "base64");
const apiExtract = await extractPdfText(apiPdf);
assert.ok(apiExtract.text.includes("Priority of Red Ranch Dogs Females"));
assert.ok(apiExtract.text.includes("aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee"));
assert.ok(apiExtract.text.includes("203.0.113.10"));

const drawnResponse = createResponse();
await handler(
  {
    method: "POST",
    headers: { "user-agent": "StudAgreementTest/1.0" },
    body: {
      studName: "Wyatt Earp",
      damOwnerName: "Jordan Hale",
      email: "jordan@example.com",
      phone: "254-555-0199",
      damName: "Maple",
      agreed: true,
      signatureMode: "draw",
      signatureImage: `data:image/png;base64,${TINY_PNG.toString("base64")}`
    }
  },
  drawnResponse
);
assert.equal(drawnResponse.state.statusCode, 200, drawnResponse.state.body?.message);

const validBody = {
  ...sampleFields(),
  agreed: true,
  signatureMode: "type",
  typedSignature: "Sample Signer",
  signatureImage: `data:image/png;base64,${TINY_PNG.toString("base64")}`
};
const post = (route, body = validBody, ip = "203.0.113.20") =>
  route({ method: "POST", headers: { "x-forwarded-for": ip }, body }, createResponse());

const client = validBody.email;
const owner = STUD_OWNER_EMAIL;
const fixtures = {
  savePdf: skipDrive,
  emailConfigured: () => true,
  buildPdf: async () => typedPdf,
  sendEmail: async ({ to }) => ({ accepted: to })
};
for (const email of [
  "bad", "one,another@example.com", "one;another@example.com", "a@example.org,b@example.org",
  "a@example.org;b@example.org", "a@example.org,extra", "one..two@example.org", "one@-example.org",
  "Name <one@example.org>", "a@example.com\nBcc:other", [client], [client, owner],
  "a@" + "b".repeat(60) + "." + "c".repeat(60) + "." + "d".repeat(32) + ".com,extra"
]) {
  const invalid = await post(createStudAgreementHandler(fixtures), { ...validBody, email });
  assert.equal(invalid.statusCode, 400);
  assert.match(invalid.body.message, /one valid email/);
}
assert.equal((await post(createStudAgreementHandler(fixtures), { ...validBody, email: "first.last+test@example.org" })).statusCode, 200);

const errors = [];
const originalError = console.error;
try {
  console.error = (...args) => errors.push(args);
  for (const [info, expected, message] of [
    [{ accepted: [owner], rejected: [client] }, { client: false, owner: true }, /could not confirm your copy/],
    [{ accepted: [client.toUpperCase()] }, { client: true, owner: false }, /could not confirm the Red Ranch Dogs copy/],
    [{ accepted: [client, owner], rejected: [owner] }, { client: true, owner: false }, /could not confirm the Red Ranch Dogs copy/],
    [undefined, { client: false, owner: false }, /could not confirm either/],
    [new Error("simulated SMTP exception"), { client: false, owner: false }, /could not confirm either/]
  ]) {
    const route = createStudAgreementHandler({
      ...fixtures,
      sendEmail: async () => {
        if (info instanceof Error) throw info;
        return info;
      }
    });
    const result = await post(route);
    assert.equal(result.statusCode, 502);
    assert.deepEqual(result.body.delivery, expected);
    assert.match(result.body.message, message);
    assert.equal(result.body.pdfBase64, typedPdf.toString("base64"));
    assert.deepEqual(errors.pop(), [
      "Stud agreement email acceptance incomplete.", { agreementId: result.body.agreementId, delivery: expected }
    ]);
  }
} finally {
  console.error = originalError;
}

let time = Date.parse("2026-12-26T18:00:00Z");
let pdfCount = 0;
const limited = createStudAgreementHandler({
  ...fixtures,
  now: () => new Date(time),
  buildPdf: async () => { pdfCount += 1; return typedPdf; }
});
for (let i = 0; i < 5; i += 1) assert.equal((await post(limited)).statusCode, 200);
const blocked = await post(limited);
assert.equal(blocked.statusCode, 429);
assert.equal(blocked.headers["Retry-After"], "600");
assert.equal(pdfCount, 5);
assert.equal((await post(limited, validBody, "203.0.113.21")).statusCode, 200);
time += 600000;
assert.equal((await post(limited)).statusCode, 200);

const archiveInput = { agreementId: sampleAudit().agreementId, pdfBase64: typedPdf.toString("base64") };
const env = { RED_RANCH_BRIDGE_URL: "https://example.invalid", RED_RANCH_BRIDGE_SECRET: "fixture" };
let calls = 0;
for (const missing of Object.keys(env)) {
  await saveStudAgreementPdf(archiveInput, {
    env: { ...env, [missing]: "" },
    request: () => { calls += 1; }
  });
}
assert.equal(calls, 0);

const files = [];
const bridge = vm.createContext({
  PropertiesService: { getScriptProperties: () => ({ getProperty: () => env.RED_RANCH_BRIDGE_SECRET }) },
  ContentService: {
    MimeType: { JSON: "json" },
    createTextOutput: (json) => ({ setMimeType: () => JSON.parse(json) })
  },
  Utilities: {
    base64Decode: (data) => Buffer.from(data, "base64"),
    newBlob: (bytes, type, name) => ({ bytes, type, name })
  },
  DriveApp: { getFolderById: (folder) => ({ createFile: (blob) => files.push({ folder, ...blob }) }) }
});
vm.runInContext(readFileSync("scripts/website-bridge-apps-script.js", "utf8"), bridge);
const postBridge = (body) => bridge.doPost({ postData: { contents: JSON.stringify(body) } });
await saveStudAgreementPdf(archiveInput, {
  env,
  request: async (url, options) => {
    assert.equal(url, env.RED_RANCH_BRIDGE_URL);
    const body = JSON.parse(options.body);
    assert.equal(postBridge({ ...body, secret: "" }).ok, false);
    assert.equal(postBridge({ ...body, pdfBase64: "invalid" }).ok, false);
    return { ok: true, json: async () => postBridge({ ...body, folderId: "ignored" }) };
  }
});
assert.equal(files.length, 1);
assert.equal(files[0].folder, "1WEtZla2LrlNK6TdzlaQBOHTMQsCyciGZ");
assert.equal(files[0].name, `Stud-Agreement-${archiveInput.agreementId}.pdf`);
assert.equal(files[0].type, "application/pdf");
assert.ok(files[0].bytes.equals(typedPdf));
await assert.rejects(saveStudAgreementPdf(archiveInput, {
  env, request: async () => ({ ok: true, json: async () => ({ ok: false }) })
}), /archive was not confirmed/);

let background;
let failUpload;
let archived;
const slowArchive = createStudAgreementHandler({
  ...fixtures,
  savePdf: (input) => {
    archived = input;
    return new Promise((resolve, reject) => { failUpload = reject; });
  },
  waitUntil: (task) => { background = task; }
});
const signed = await post(slowArchive);
assert.equal(signed.statusCode, 200);
assert.deepEqual(archived, { agreementId: signed.body.agreementId, pdfBase64: signed.body.pdfBase64 });
try {
  console.error = (...args) => errors.push(args);
  failUpload(new Error("simulated Drive error"));
  await background;
  assert.deepEqual(errors.pop(), ["Stud agreement Drive save unconfirmed.", { agreementId: signed.body.agreementId }]);
} finally {
  console.error = originalError;
}

const sourceFiles = [
  "src/studAgreementContract.js",
  "src/StudAgreement.jsx",
  "lib/stud-agreement-pdf.js",
  "lib/stud-agreement-drive.js",
  "lib/stud-agreement-email.js",
  "api/stud-agreement.js"
];
for (const file of sourceFiles) {
  const source = readFileSync(file, "utf8");
  assert.equal(containsForbiddenDash(source), false, `${file} contains an en dash or em dash`);
}

console.log(`Stud agreement tests passed. Sample PDFs written to ${outDir}`);
console.log(pathToFileURL(path.join(outDir, "typed.pdf")).href);
