import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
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
  resolveStudName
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

const sent = [];
const handler = createStudAgreementHandler({
  now: () => new Date("2026-12-26T18:00:00Z"),
  createId: () => "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee",
  emailConfigured: () => true,
  sendEmail: async (payload) => {
    sent.push(payload);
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

const failedEmail = createStudAgreementHandler({
  emailConfigured: () => true,
  sendEmail: async () => {
    throw new Error("smtp unavailable");
  }
});
const failedResponse = createResponse();
await failedEmail(
  {
    method: "POST",
    headers: {},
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
  failedResponse
);
assert.equal(failedResponse.state.statusCode, 502);
assert.match(failedResponse.state.body.message, /email could not be sent/);

const sourceFiles = [
  "src/studAgreementContract.js",
  "src/StudAgreement.jsx",
  "lib/stud-agreement-pdf.js",
  "lib/stud-agreement-email.js",
  "api/stud-agreement.js"
];
for (const file of sourceFiles) {
  const source = readFileSync(file, "utf8");
  assert.equal(containsForbiddenDash(source), false, `${file} contains an en dash or em dash`);
}

console.log(`Stud agreement tests passed. Sample PDFs written to ${outDir}`);
console.log(pathToFileURL(path.join(outDir, "typed.pdf")).href);
