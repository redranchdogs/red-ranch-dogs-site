import fs from "node:fs";
import path from "node:path";
import { CAMPAIGN_FIELDS } from "../src/lead-source.mjs";

const rootDir = process.cwd();
const appPath = path.join(rootDir, "src/App.jsx");
const formSubmissionPath = path.join(rootDir, "src/formSubmission.js");
const apiPath = path.join(rootDir, "api/forms.js");
const appsScriptPath = path.join(rootDir, "scripts/google-apps-script.js");
const testPath = path.join(rootDir, "scripts/test-form-api-handler.mjs");
const packagePath = path.join(rootDir, "package.json");

const appSource = fs.readFileSync(appPath, "utf8");
const attributionSource = fs.readFileSync(path.join(rootDir, "src/attribution.js"), "utf8");
const formSubmissionSource = fs.readFileSync(formSubmissionPath, "utf8");
const apiSource = fs.readFileSync(apiPath, "utf8");
const appsScriptSource = fs.readFileSync(appsScriptPath, "utf8");
const testSource = fs.readFileSync(testPath, "utf8");
const packageJson = JSON.parse(fs.readFileSync(packagePath, "utf8"));

const publicFormTypes = ["application", "contact", "guardian", "newsletter", "stud"];
const apiFormTypes = [...publicFormTypes, "waitlist"];
const attributionFields = [
  "submittedAt",
  "submissionId",
  "page",
  "currentUrl",
  "landingPage",
  "referrer",
  "utmSource",
  "utmMedium",
  "utmCampaign",
  "utmContent",
  "utmTerm",
  "gclid",
  "gbraid",
  "wbraid",
  "firstLandingPage",
  "firstReferrer",
  "firstUtmSource",
  "firstUtmMedium",
  "firstUtmCampaign",
  "firstUtmContent",
  "firstUtmTerm",
  "firstGclid",
  "firstGbraid",
  "firstWbraid",
  "lastLandingPage",
  "lastReferrer",
  "lastUtmSource",
  "lastUtmMedium",
  "lastUtmCampaign",
  "lastUtmContent",
  "lastUtmTerm",
  "lastGclid",
  "lastGbraid",
  "lastWbraid",
  "source",
  "userAgent"
];
const leadCaptureFields = [
  "preferredContactMethod"
];

const blockerMessages = [];

function addBlocker(condition, message) {
  if (!condition) {
    blockerMessages.push(message);
  }
}

function extractQuotedArray(source, declarationName) {
  const declarationIndex = source.indexOf(declarationName);
  if (declarationIndex === -1) return [];

  const openIndex = source.indexOf("[", declarationIndex);
  const closeIndex = source.indexOf("];", openIndex);
  if (openIndex === -1 || closeIndex === -1) return [];

  return Array.from(source.slice(openIndex, closeIndex).matchAll(/"([^"]+)"/g), (match) => match[1]);
}

function extractLeadFormTypes() {
  return [...new Set(Array.from(appSource.matchAll(/<LeadForm\b[^>]*\bformType="([^"]+)"/g), (match) => match[1]))].sort();
}

function extractAllowedForms() {
  const allowedFormsMatch = apiSource.match(/allowedForms\s*=\s*new Set\(\[([\s\S]*?)\]\)/);
  if (!allowedFormsMatch) return [];

  return Array.from(allowedFormsMatch[1].matchAll(/"([^"]+)"/g), (match) => match[1]).sort();
}

function describeList(values) {
  return values.length ? values.join(", ") : "(none)";
}

function sameMembers(left, right) {
  return left.length === right.length && left.every((value, index) => value === right[index]);
}

const renderedFormTypes = extractLeadFormTypes();
const allowedFormTypes = extractAllowedForms();
const apiSubmissionKeys = extractQuotedArray(apiSource, "submissionHeaderKeys");
const appsScriptHeaders = extractQuotedArray(appsScriptSource, "SUBMISSION_HEADERS");
const selectTags = Array.from(appSource.matchAll(/<select\b[^>]*>/g), (match) => match[0]);

addBlocker(
  sameMembers(renderedFormTypes, [...publicFormTypes].sort()),
  `Public LeadForm types drifted. Expected ${describeList(publicFormTypes)}, found ${describeList(renderedFormTypes)}.`
);
addBlocker(
  sameMembers(allowedFormTypes, [...apiFormTypes].sort()),
  `API allowed form types drifted. Expected ${describeList(apiFormTypes)}, found ${describeList(allowedFormTypes)}.`
);

apiFormTypes.forEach((formType) => {
  addBlocker(
    apiSource.includes(`${formType}: {`),
    `api/forms.js is missing leadRoutingByForm.${formType}.`
  );
  addBlocker(
    testSource.includes(`formType: "${formType}"`),
    `scripts/test-form-api-handler.mjs does not exercise the ${formType} form type.`
  );
});

const frontendTrackingMarkers = [
  'import { captureCurrentAttribution, collectTrackingPayload } from "./attribution.js"',
  "tracking = collectTrackingPayload()",
  "Object.assign(payload, pendingSubmission.current)",
  "captureCurrentAttribution()",
  '<input type="hidden" name="source" value="red-ranch-dogs-site" />'
];

frontendTrackingMarkers.forEach((marker) => {
  addBlocker(appSource.includes(marker), `src/App.jsx is missing frontend form marker: ${marker}`);
});

[
  "utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term",
  "gclid", "gbraid", "wbraid", "fbclid", "ttclid"
].forEach((field) => {
  addBlocker(CAMPAIGN_FIELDS.includes(field), `The capture allowlist is missing ${field}.`);
});
addBlocker(attributionSource.includes("payload.attribution = { firstTouch, lastTouch }"), "The browser must send separate first and last touch objects.");
addBlocker(apiSource.includes("payload.attribution = { firstTouch, lastTouch }"), "The form API must preserve first and last touch in the CRM payload.");
[
  "fbclid", "ttclid", "firstFbclid", "firstTtclid", "lastFbclid", "lastTtclid", "firstCapturedAt", "lastCapturedAt"
].forEach((field) => {
  addBlocker(apiSource.includes(`${field}: clean(body.${field})`), `The CRM event must preserve ${field}.`);
  addBlocker(testSource.includes(field), `The form handler fixture must cover ${field}.`);
});

[
  'import { submitFormPayload } from "./formSubmission.js"',
  "submissionId: crypto.randomUUID()",
  "await submitFormPayload(payload)",
  "pendingSubmission.current = null"
].forEach((marker) => {
  addBlocker(appSource.includes(marker), `src/App.jsx is missing secure submission marker: ${marker}`);
});

[
  'request("/api/forms"',
  'method: "POST"',
  '"Content-Type": "application/json"',
  "response.json().catch",
  "if (response.ok)",
  'throw new Error("Invalid response.")',
  "result?.message",
  "response.status === 429"
].forEach((marker) => {
  addBlocker(
    formSubmissionSource.includes(marker),
    `src/formSubmission.js is missing submission contract marker: ${marker}`
  );
});

selectTags.forEach((selectTag) => {
  addBlocker(
    /\baria-label=/.test(selectTag),
    `src/App.jsx has a form select without an explicit accessible label: ${selectTag}`
  );
});

const attributionUrlFields = new Set([
  "currentUrl", "landingPage", "referrer", "firstLandingPage", "firstReferrer", "lastLandingPage", "lastReferrer"
]);
attributionFields.forEach((field) => {
  addBlocker(
    apiSubmissionKeys.includes(field),
    `api/forms.js submissionHeaderKeys is missing ${field}.`
  );
  const sanitizer = attributionUrlFields.has(field) ? "attributionPage" : "clean";
  addBlocker(apiSource.includes(`${field}: ${sanitizer}(body.${field})`) || field === "submittedAt", `api/forms.js payload is missing sanitized body.${field}.`);
  addBlocker(
    appsScriptSource.includes(`payload.${field}`),
    `scripts/google-apps-script.js append row is missing payload.${field}.`
  );
  addBlocker(
    testSource.includes(field),
    `scripts/test-form-api-handler.mjs fixture/assertions do not mention ${field}.`
  );
});

leadCaptureFields.forEach((field) => {
  addBlocker(
    appSource.includes(`name="${field}"`),
    `src/App.jsx collects ${field}, but the frontend marker was not found.`
  );
  addBlocker(
    field !== "preferredContactMethod" || appSource.includes('name="preferredContactMethod" defaultValue="" aria-label="Preferred reply"'),
    "src/App.jsx should keep preferredContactMethod targetable as Preferred reply for accessible form QA."
  );
  addBlocker(
    apiSubmissionKeys.includes(field),
    `api/forms.js submissionHeaderKeys is missing ${field}.`
  );
  addBlocker(
    apiSource.includes(`${field}: clean(body.${field})`),
    `api/forms.js payload is missing body.${field}.`
  );
  addBlocker(
    appsScriptSource.includes(`payload.${field}`),
    `scripts/google-apps-script.js append row is missing payload.${field}.`
  );
  addBlocker(
    testSource.includes(field),
    `scripts/test-form-api-handler.mjs fixture/assertions do not mention ${field}.`
  );
});

[
  "Google Click ID",
  "GBRAID",
  "WBRAID",
  "Preferred Contact Method",
  "First Landing Page",
  "First UTM Source",
  "Last UTM Source"
].forEach((header) => {
  addBlocker(appsScriptHeaders.includes(header), `Google Apps Script headers are missing ${header}.`);
  addBlocker(testSource.includes(header), `Form handler tests do not assert the ${header} column.`);
});

addBlocker(
  packageJson.scripts?.["test:forms"]?.includes("node scripts/test-form-api-handler.mjs") &&
    packageJson.scripts?.["test:forms"]?.includes("node scripts/test-form-security.mjs"),
  'package.json is missing the "test:forms" local handler smoke test.'
);
addBlocker(
  packageJson.scripts?.["publish:check"]?.includes("npm run check:form-contract"),
  'package.json publish:check must run "npm run check:form-contract".'
);
addBlocker(
  apiSource.includes("sendLeadEventToCrm(payload, body)") && apiSource.includes("WEBSITE_CRM_EXTENDED_INTAKE_ENABLED"),
  "api/forms.js is missing direct CRM application and Puppy Alert delivery."
);
addBlocker(
  apiSource.includes('endpoint.pathname = "/api/intake/website-event"'),
  "api/forms.js is missing the current CRM website-event endpoint."
);
addBlocker(
  apiSource.includes("eventId: payload.submissionId"),
  "api/forms.js is missing the stable CRM event identity contract."
);
addBlocker(apiSource.includes("X-Red-Ranch-Signature"), "api/forms.js is missing the signed CRM intake header.");
addBlocker(apiSource.includes("CRM_INTAKE_PRIVATE_KEY"), "api/forms.js is missing the CRM intake signing-key contract.");
addBlocker(testSource.includes("actualCrmSignature"), "Form handler tests do not verify the CRM signature.");
addBlocker(testSource.includes("directIntakeNewsletter"), "Form handler tests do not cover direct CRM Puppy Alert delivery.");
addBlocker(testSource.includes("transientCrmRequests"), "Form handler tests do not cover stable CRM retry delivery.");
addBlocker(
  apiSource.includes("if (!sheetDelivered || sheetResult.notificationFailed)") &&
    apiSource.includes("sendEmail(payload)"),
  "api/forms.js must reserve Resend for the Sheet delivery fallback path."
);
addBlocker(
  !apiSource.includes("process.env.FORM_WEBHOOK_URL"),
  "api/forms.js must not restore the retired unauthenticated FORM_WEBHOOK_URL delivery path."
);
addBlocker(
  testSource.includes("sheetSuccessResendRequests") && testSource.includes("sheetFailureResendRequests"),
  "Form handler tests do not cover normal-path notification suppression and Resend fallback."
);

if (blockerMessages.length) {
  console.error("Form contract check failed:");
  blockerMessages.forEach((message) => console.error(`- ${message}`));
  process.exit(1);
}

console.log(
  `Form contract check passed: ${publicFormTypes.length} public forms, ${apiFormTypes.length} API form types, and ${attributionFields.length} tracking fields stay aligned.`
);
