import { generateKeyPairSync, verify } from "node:crypto";
import handler from "../api/forms.js";

const externalEnvKeys = [
  "WEBSITE_CRM_EXTENDED_INTAKE_ENABLED",
  "FORM_WEBHOOK_URL",
  "FORM_SHEET_ID",
  "FORM_SHEET_NAME",
  "RED_RANCH_BRIDGE_SECRET",
  "RED_RANCH_BRIDGE_URL",
  "RESEND_API_KEY",
  "FORM_TO_EMAIL",
  "FORM_FROM_EMAIL",
  "CRM_INTAKE_URL",
  "CRM_INTAKE_PRIVATE_KEY"
];

externalEnvKeys.forEach((key) => {
  delete process.env[key];
});

process.env.VERCEL_ENV = "preview";

function createResponse() {
  const state = {
    headers: {},
    statusCode: 200
  };

  return {
    setHeader(key, value) {
      state.headers[key] = value;
    },
    status(code) {
      state.statusCode = code;
      return this;
    },
    json(body) {
      return {
        body,
        headers: state.headers,
        statusCode: state.statusCode
      };
    }
  };
}

async function post(body) {
  return handler({ method: "POST", body }, createResponse());
}

async function request(method, body) {
  return handler({ method, body }, createResponse());
}

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

const basePayload = {
  currentUrl: "https://test:fixture@red-ranch-dogs-site.vercel.app/codex-form-handler-test?email=private-query#private-fragment",
  email: "test@example.com",
  firstGclid: "first-test-gclid",
  firstGbraid: "first-test-gbraid",
  firstLandingPage: "https://red-ranch-dogs-site.vercel.app/?utm_source=google&utm_medium=cpc&utm_campaign=tx_doodle_search&gclid=first-test-gclid",
  firstReferrer: "https://www.google.com/",
  firstUtmCampaign: "tx_doodle_search",
  firstUtmContent: "search_ad_a",
  firstUtmMedium: "cpc",
  firstUtmSource: "google",
  firstUtmTerm: "doodle puppies texas",
  firstWbraid: "first-test-wbraid",
  gclid: "last-test-gclid",
  gbraid: "last-test-gbraid",
  landingPage: "https://red-ranch-dogs-site.vercel.app/?utm_source=codex&utm_medium=handler&utm_campaign=forms",
  lastGclid: "last-test-gclid",
  lastGbraid: "last-test-gbraid",
  lastLandingPage: "https://red-ranch-dogs-site.vercel.app/apply?utm_source=google&utm_medium=cpc&utm_campaign=tx_doodle_search&gclid=last-test-gclid",
  lastReferrer: "https://www.redranchdogs.com/puppies/current-litters",
  lastUtmCampaign: "tx_doodle_search",
  lastUtmContent: "search_ad_b",
  lastUtmMedium: "cpc",
  lastUtmSource: "google",
  lastUtmTerm: "cavapoo puppies texas",
  lastWbraid: "last-test-wbraid",
  message: "Codex local handler smoke test.",
  name: "Codex Form Test",
  page: "/codex-form-handler-test",
  phone: "555-0103",
  preferredContactMethod: "Text",
  referrer: "Codex local smoke test",
  source: "local-handler-smoke-test",
  submittedAt: new Date().toISOString(),
  submissionId: `codex-handler-${Date.now()}`,
  utmCampaign: "forms",
  utmContent: "handler_fixture",
  utmMedium: "handler",
  utmSource: "codex",
  utmTerm: "form attribution test",
  userAgent: "Codex local test",
  wbraid: "last-test-wbraid"
};

const validPayloads = [
  {
    ...basePayload,
    formType: "contact",
    inquiryType: "General question",
    preferredBreed: "Goldendoodle"
  },
  {
    ...basePayload,
    formType: "application",
    formTitle: "Application details",
    preferredBreed: "Goldendoodle",
    processAgreement: "Understands process, pricing, deposit policy, and spay/neuter agreement",
    signature: "Codex Form Test"
  },
  {
    ...basePayload,
    formType: "guardian",
    formTitle: "Guardian Application",
    fencedYard: "Yes",
    guardianAgreement: "Understands guardian requirements and phone conversation before placement",
    guardianDistance: "Within 30 minutes",
    guardianType: "Female guardian",
    housing: "Own home",
    location: "Salado, Texas"
  },
  {
    ...basePayload,
    formType: "stud",
    formTitle: "Stud Inquiry",
    brucellosisStatus: "Will complete before service",
    femaleDogBreed: "Goldendoodle",
    femaleDogName: "Test Dam",
    studGoals: "Looking for a compatible Red Ranch Dogs stud.",
    studPolicyAgreement: "Understands negative brucellosis and payment timing requirements"
  },
  {
    ...basePayload,
    formType: "waitlist",
    formTitle: "Join Our Waitlist",
    preferredBreed: "Cavapoo"
  },
  {
    ...basePayload,
    formType: "newsletter",
    formTitle: "Puppy Alert Email"
  }
];

for (const payload of validPayloads) {
  const result = await post(payload);
  if (payload.formType === "application") {
    assert(result.statusCode === 503 && result.body.message.includes("same answers"), "no unverified application success");
    continue;
  }
  assert(result.statusCode === 200, `${payload.formType} should pass validation, received ${result.statusCode}`);
  assert(result.body.submissionId === payload.submissionId, `${payload.formType} response should return submission ID`);
  assert(result.body.formType === payload.formType, `${payload.formType} response should return form type`);
  assert(result.body.leadType, `${payload.formType} response should return lead type`);
}

const puppyInquiry = await post({
  ...basePayload,
  submissionId: `${basePayload.submissionId}-puppy`,
  formType: "contact",
  inquiryType: "Available puppy",
  preferredBreed: "Goldendoodle",
  breedSlug: "goldendoodle-puppies",
  litterSlug: "beatrix-enzo-planned-2026",
  puppySlug: "atticus",
  specificInterest: "Atticus - Beatrix + Enzo",
  timing: "Yes, November 19-21 works"
});
assert(puppyInquiry.statusCode === 200, "puppy inquiry should pass validation");
assert(puppyInquiry.body.leadType === "Puppy Buyer Inquiry", "puppy inquiry should have distinct CRM lead type");

process.env.VERCEL_ENV = "production";
const unconfiguredProduction = await post({
  ...basePayload,
  formType: "newsletter",
  formTitle: "Puppy Alert Email"
});
assert(unconfiguredProduction.statusCode === 500, "production forms without email or sheet delivery should fail loudly");
assert(
  unconfiguredProduction.body.message.includes("not configured"),
  "unconfigured production response should explain that form delivery is not configured"
);
process.env.VERCEL_ENV = "preview";

const missingEmail = await post({ ...basePayload, email: "", formType: "contact" });
assert(missingEmail.statusCode === 400, "contact form without email should fail");
assert(missingEmail.body.message.includes("email"), "missing email response should mention email");

const invalidEmail = await post({ ...basePayload, email: "not-an-email", formType: "newsletter" });
assert(invalidEmail.statusCode === 400, "newsletter form with invalid email should fail");
assert(invalidEmail.body.message.includes("valid email"), "invalid email response should mention a valid email");

const missingContactMessage = await post({ ...basePayload, formType: "contact", message: "" });
assert(missingContactMessage.statusCode === 400, "contact form without a message should fail");
assert(missingContactMessage.body.message.includes("message"), "missing contact message response should mention message");

const missingApplicationAgreement = await post({
  ...basePayload,
  formType: "application",
  preferredBreed: "Goldendoodle",
  signature: "Codex Form Test"
});
assert(missingApplicationAgreement.statusCode === 400, "application without process agreement should fail");
assert(
  missingApplicationAgreement.body.message.includes("process agreement"),
  "missing agreement response should mention process agreement"
);

const spamTrap = await post({ ...basePayload, companyWebsite: "https://example.com", formType: "contact" });
assert(spamTrap.statusCode === 200, "honeypot submissions should return a soft success");

const malformedJson = await post("{");
assert(malformedJson.statusCode === 400, "malformed JSON should fail");
for (const nonObject of [null, "null", "42", "[]"]) {
  const invalid = await post(nonObject);
  assert(invalid.statusCode === 400, "a non-object JSON body should fail before reaching delivery");
}

const wrongMethod = await request("GET", {});
assert(wrongMethod.statusCode === 405, "GET requests should fail with 405");

const originalFetch = globalThis.fetch;
const webhookRequests = [];
process.env.RED_RANCH_BRIDGE_URL = "https://example.test/red-ranch-bridge";
process.env.RED_RANCH_BRIDGE_SECRET = "test-secret";
process.env.VERCEL_ENV = "production";
globalThis.fetch = async (url, options = {}) => {
  const requestBody = JSON.parse(options.body || "{}");
  const valueFor = (header) =>
    requestBody.notificationRow?.[requestBody.submissionHeaders?.indexOf(header)] || "";
  webhookRequests.push({
    body: {
      formType: valueFor("Form Type"),
      leadType: valueFor("Lead Type"),
      routingBucket: valueFor("Routing Bucket"),
      replyPriority: valueFor("Reply Priority"),
      recommendedNextStep: valueFor("Recommended Next Step"),
      leadSummary: valueFor("Lead Summary"),
      gclid: valueFor("Google Click ID"),
      firstLandingPage: valueFor("First Landing Page"),
      firstUtmSource: valueFor("First UTM Source"),
      lastUtmTerm: valueFor("Last UTM Term"),
      preferredBreed: valueFor("Preferred Breed"),
      message: valueFor("Message")
    },
    headers: options.headers,
    method: options.method,
    url
  });

  return { ok: true, text: async () => JSON.stringify({ ok: true, duplicate: false }) };
};

const richApplication = await post({
  ...basePayload,
  formType: "application",
  formTitle: "Application details",
  genderPreference: "No preference",
  hearAbout: "Instagram",
  homeDescription: "Family with children",
  pickupOrDelivery: "We can pick up in Salado, Texas",
  preferredBreed: "Goldendoodle, Cavapoo",
  processAgreement: "Understands process, pricing, deposit policy, and spay/neuter agreement",
  puppyFitNotes: "Looking for a steady family companion.",
  signature: "Codex Form Test",
  sizePreference: "Mini (15-35 lbs)",
  specificInterest: "Birdie + Waylon",
  timing: "Ready now"
});
assert(richApplication.statusCode === 503, "a Sheet alone cannot confirm application intake");
assert(webhookRequests.length === 1, "configured sheet logging should send one webhook request");
assert(webhookRequests[0].method === "POST", "sheet webhook should use POST");
assert(webhookRequests[0].headers["Content-Type"] === "application/json", "sheet webhook should send JSON");
assert(webhookRequests[0].body.formType === "application", "sheet webhook payload should preserve form type");
assert(webhookRequests[0].body.leadType === "Puppy Application", "sheet webhook payload should include lead type");
assert(
  webhookRequests[0].body.routingBucket === "Puppy applications",
  "sheet webhook payload should include the routing bucket"
);
assert(webhookRequests[0].body.replyPriority === "High", "sheet webhook payload should include reply priority");
assert(
  webhookRequests[0].body.recommendedNextStep.includes("Review puppy fit"),
  "sheet webhook payload should include a recommended next step"
);
assert(
  webhookRequests[0].body.leadSummary.includes("Goldendoodle, Cavapoo"),
  "sheet webhook payload should include a compact lead summary"
);
assert(
  webhookRequests[0].body.leadSummary.includes("Size: Mini (15-35 lbs)"),
  "sheet webhook payload should include size preference in the compact lead summary"
);
assert(
  webhookRequests[0].body.leadSummary.includes("Interest: Birdie + Waylon"),
  "sheet webhook payload should include specific puppy or litter interest in the compact lead summary"
);
assert(
  webhookRequests[0].body.leadSummary.includes("Pickup: We can pick up in Salado, Texas"),
  "sheet webhook payload should include pickup or delivery notes in the compact lead summary"
);
assert(
  webhookRequests[0].body.leadSummary.includes("Heard: Instagram"),
  "sheet webhook payload should include source attribution in the compact lead summary"
);
assert(webhookRequests[0].body.gclid === "last-test-gclid", "sheet webhook payload should preserve Google click ID");
assert(
  webhookRequests[0].body.firstLandingPage === "https://red-ranch-dogs-site.vercel.app/",
  "sheet webhook payload should preserve the first landing path without the query"
);
assert(
  webhookRequests[0].body.firstUtmSource === "google",
  "sheet webhook payload should preserve first-touch source"
);
assert(
  webhookRequests[0].body.lastUtmTerm === "cavapoo puppies texas",
  "sheet webhook payload should preserve last-touch keyword"
);
assert(
  webhookRequests[0].body.preferredBreed === "Goldendoodle, Cavapoo",
  "sheet webhook payload should preserve multi-value breed interest"
);
assert(
  webhookRequests[0].body.message === "Codex local handler smoke test.",
  "sheet webhook message should keep the raw family-entered message"
);

delete process.env.RED_RANCH_BRIDGE_URL;
delete process.env.RED_RANCH_BRIDGE_SECRET;
process.env.RESEND_API_KEY = "test-resend-key";
process.env.FORM_TO_EMAIL = "team@example.test";
process.env.FORM_FROM_EMAIL = "Red Ranch Dogs <forms@example.test>";
const emailRequests = [];
globalThis.fetch = async (url, options = {}) => {
  emailRequests.push({
    body: JSON.parse(options.body || "{}"),
    headers: options.headers,
    method: options.method,
    url
  });

  return { ok: true };
};

const emailOnlyApplication = await post({
  ...basePayload,
  formType: "application",
  formTitle: "Application details",
  hearAbout: "Instagram",
  name: "=Dangerous Sheet Name",
  preferredBreed: "Goldendoodle, Cavapoo",
  processAgreement: "Understands process, pricing, deposit policy, and spay/neuter agreement",
  signature: "Codex Form Test"
});
assert(emailOnlyApplication.statusCode === 503, "email alone cannot confirm application intake");
assert(emailRequests.length === 1, "email-only path should send one email request");
assert(
  emailRequests[0].headers["Idempotency-Key"] === basePayload.submissionId,
  "Resend fallback should use submissionId as its Idempotency-Key"
);
assert(
  emailRequests[0].body.text.includes("name: =Dangerous Sheet Name"),
  "Sheet escaping must not alter the original email payload"
);
assert(emailRequests[0].body.text.includes("Lead Routing"), "notification email should include routing details");
assert(emailRequests[0].body.text.includes("Application Details"), "notification email should include expanded application details");
assert(
  emailRequests[0].body.text.includes("How they heard about us: Instagram"),
  "notification email should include expanded detail fields"
);
assert(!/private-query|private-fragment|test:fixture@/.test(emailRequests[0].body.text), "email should exclude URL query, fragment and credentials");

process.env.CRM_INTAKE_URL = "https://crm.example.test/api/intake/website-application";
const crmWebsiteEventUrl = "https://crm.example.test/api/intake/website-event";
const crmIntakeTestKeys = generateKeyPairSync("ed25519");
process.env.CRM_INTAKE_PRIVATE_KEY = crmIntakeTestKeys.privateKey.export({ type: "pkcs8", format: "der" }).toString("base64");
function applicationReceipt(body, status = "imported") {
  const { eventId, submissionId, formType } = JSON.parse(body);
  return globalThis.Response.json({
    ok: true,
    result: { eventId, submissionId, formType, status, familyId: "fixture-family", leadId: "fixture-lead" }
  }, { status: status === "duplicate" ? 200 : 201 });
}

const directIntakeRequests = [];
globalThis.fetch = async (url, options = {}) => {
  directIntakeRequests.push({
    body: options.body || "",
    headers: options.headers || {},
    method: options.method,
    redirect: options.redirect,
    signal: options.signal,
    url: String(url)
  });
  if (String(url) === crmWebsiteEventUrl) return applicationReceipt(options.body);
  return { ok: true, status: 200 };
};

const directIntakeApplication = await post({
  ...basePayload,
  submissionId: `codex-direct-intake-${Date.now()}`,
  formType: "application",
  formTitle: "Application details",
  name: "=Dangerous CRM Name",
  preferredBreed: "Cavapoo",
  processAgreement: "Understands process, pricing, deposit policy, and spay/neuter agreement",
  signature: "Codex Form Test"
});
assert(directIntakeApplication.statusCode === 200, "signed CRM intake should preserve public application success");
assert(directIntakeRequests.length === 2, "application should preserve email and add one direct CRM delivery");
const crmRequest = directIntakeRequests.find((request) => request.url === crmWebsiteEventUrl);
assert(crmRequest, "application should call the current CRM website-event endpoint");
assert(crmRequest.method === "POST", "CRM intake should use POST");
assert(crmRequest.redirect === "error", "signed intake must not forward a form body to a redirect destination");
assert(crmRequest.signal, "CRM intake should use a bounded request signal");
const crmTimestamp = crmRequest.headers["X-Red-Ranch-Timestamp"];
const actualCrmSignature = globalThis.Buffer.from(crmRequest.headers["X-Red-Ranch-Signature"].replace(/^ed25519=/, ""), "base64");
assert(
  verify(null, globalThis.Buffer.from(`${crmTimestamp}.${crmRequest.body}`), crmIntakeTestKeys.publicKey, actualCrmSignature),
  "CRM intake payload should carry a valid Ed25519 signature"
);
const directApplicationPayload = JSON.parse(crmRequest.body);
assert(directApplicationPayload.formType === "application", "CRM intake should receive the normalized application payload");
assert(directApplicationPayload.currentUrl === "https://red-ranch-dogs-site.vercel.app/codex-form-handler-test", "legacy CRM URLs must keep only origin and path");
assert(directApplicationPayload.lastLandingPage === "https://red-ranch-dogs-site.vercel.app/apply", "legacy landing URLs must drop the query");
assert(
  directApplicationPayload.name === "=Dangerous CRM Name",
  "Sheet escaping must not alter the original CRM payload"
);
assert(
  directApplicationPayload.eventId === directApplicationPayload.submissionId,
  "CRM application delivery should use submissionId as the stable eventId"
);
assert(
  directIntakeRequests.filter((request) => request.url === "https://api.resend.com/emails").length === 1,
  "application should retain exactly one existing email-notification request"
);

const directIntakeNewsletter = await post({
  ...basePayload,
  submissionId: `codex-direct-newsletter-${Date.now()}`,
  formType: "newsletter",
  formTitle: "Puppy Alert Email",
  preferredBreed: "Goldendoodle"
});
assert(directIntakeNewsletter.statusCode === 200, "signed CRM intake should preserve public Puppy Alert success");
const newsletterCrmRequests = directIntakeRequests
  .filter((request) => request.url === crmWebsiteEventUrl)
  .filter((request) => JSON.parse(request.body).formType === "newsletter");
assert(newsletterCrmRequests.length === 1, "Puppy Alert should add one direct CRM delivery");
const directNewsletterPayload = JSON.parse(newsletterCrmRequests[0].body);
assert(
  directNewsletterPayload.eventId === directNewsletterPayload.submissionId,
  "CRM Puppy Alert delivery should use submissionId as the stable eventId"
);
assert(
  directIntakeRequests.filter((request) => request.url === "https://api.resend.com/emails").length === 2,
  "application and Puppy Alert should each retain one existing email-notification request"
);

for (const payload of validPayloads.filter(({ formType }) => !["application", "newsletter"].includes(formType))) {
  await post(payload);
}
assert(directIntakeRequests.filter(({ url }) => url === crmWebsiteEventUrl).length === 2,
  "extra form types must remain off by default");

process.env.WEBSITE_CRM_EXTENDED_INTAKE_ENABLED = "true";
for (const payload of validPayloads) {
  const requests = [];
  const notifications = [];
  globalThis.fetch = async (url, options) => {
    if (String(url) === crmWebsiteEventUrl) {
      requests.push(options);
      return { ok: false, status: 503 };
    }
    notifications.push(options);
    return { ok: true, status: 200 };
  };
  const { formType } = payload;
  const submissionId = globalThis.crypto.randomUUID();
  const evidence = formType === "contact"
    ? { contactConsent: false, smsConsent: "No", emailConsent: true, marketingConsent: "declined" } : {};
  const result = await post({ ...payload, submissionId, ...evidence });
  assert(result.statusCode === (formType === "application" ? 503 : 200) && notifications.length === 1, formType + " retains fallback notification");
  assert(requests.length === 2 && requests[0].body === requests[1].body, formType + " retries identical bytes");
  for (const { headers, body } of requests) {
    const signature = headers["X-Red-Ranch-Signature"];
    const timestamp = headers["X-Red-Ranch-Timestamp"];
    assert(signature.startsWith("ed25519=") && verify(null, globalThis.Buffer.from(timestamp + "." + body),
      crmIntakeTestKeys.publicKey, globalThis.Buffer.from(signature.slice(8), "base64")), formType + " signed retry");
    const event = JSON.parse(body);
    assert(event.formType === formType && event.eventId === submissionId && event.submissionId === submissionId,
      formType + " stable CRM identity");
    assert(event.preferredContactMethod === payload.preferredContactMethod, "retain reply preference");
    for (const key of ["contactConsent", "smsConsent", "emailConsent", "marketingConsent"]) {
      assert(event[key] === evidence[key], formType + " preserves only explicit " + key);
    }
  }
}

const attribution = {
  firstTouch: {
    utm_source: "facebook", utm_medium: "paid_social", utm_campaign: "fictional-campaign",
    utm_content: "fictional-image", utm_term: "fictional-term", fbclid: "fixture-fb",
    referrer: "https://lm.facebook.com/link", landing_page: "https://www.redranchdogs.com/",
    captured_at: "2026-12-01T12:00:00.000Z"
  },
  lastTouch: {
    ttclid: "fixture-tt", referrer: "https://www.tiktok.com/", landing_page: "https://www.redranchdogs.com/stud-services",
    captured_at: "2026-12-02T12:00:00.000Z"
  }
};
const attributionRequests = [];
globalThis.fetch = async (url, options = {}) => {
  attributionRequests.push({
    body: options.body || "",
    headers: options.headers || {},
    url: String(url)
  });
  if (String(url) === crmWebsiteEventUrl) return applicationReceipt(options.body);
  return { ok: true, status: 200 };
};
for (const payload of validPayloads) {
  const submissionId = `source-fixture-${payload.formType}`;
  const result = await post({
    ...payload,
    submissionId,
    fbclid: "legacy-fb", ttclid: "legacy-tt",
    firstFbclid: "legacy-first-fb", firstTtclid: "legacy-first-tt", firstCapturedAt: "2026-12-01T12:00:00.000Z",
    lastFbclid: "legacy-last-fb", lastTtclid: "legacy-last-tt", lastCapturedAt: "2026-12-02T12:00:00.000Z",
    attribution: {
      ...attribution,
      firstTouch: { ...attribution.firstTouch, untrusted: "field excluded", referrer: `${attribution.firstTouch.referrer}?query=excluded#section` }
    }
  });
  assert(result.statusCode === 200, `${payload.formType} should retain its existing success contract`);
  const routeRequests = attributionRequests.filter((request) => request.url === crmWebsiteEventUrl)
    .map((request) => JSON.parse(request.body)).filter((event) => event.eventId === submissionId);
  assert(routeRequests.length === 1, `${payload.formType} should deliver one signed source payload`);
  const [event] = routeRequests;
  assert(JSON.stringify(event.attribution) === JSON.stringify(attribution), "nested touch payload should preserve known fields only");
  assert(event.fbclid === "legacy-fb" && event.ttclid === "legacy-tt", "top-level social click IDs should survive");
  assert(event.firstFbclid === "legacy-first-fb" && event.firstTtclid === "legacy-first-tt", "legacy first touch should survive");
  assert(event.lastFbclid === "legacy-last-fb" && event.lastTtclid === "legacy-last-tt", "legacy last touch should survive");
  assert(event.firstCapturedAt === attribution.firstTouch.captured_at && event.lastCapturedAt === attribution.lastTouch.captured_at,
    "legacy capture timestamps should survive");
  const notification = attributionRequests.find((request) => request.url === "https://api.resend.com/emails"
    && request.headers["Idempotency-Key"] === submissionId);
  assert(notification, "an unavailable Sheet should still use the existing email fallback");
  const emailText = JSON.parse(notification.body).text;
  assert(!/legacy-(?:first-|last-)?(?:fb|tt)|fixture-(?:fb|tt)|attribution: \[object Object\]|CapturedAt:/.test(emailText),
    "email fallback should omit signed-intake-only attribution fields");
}
assert(!Object.hasOwn(directApplicationPayload, "attribution"), "old payloads without nested attribution must still be delivered");
delete process.env.WEBSITE_CRM_EXTENDED_INTAKE_ENABLED;

const transientCrmRequests = [];
const transientNotificationRequests = [];
globalThis.fetch = async (url, options = {}) => {
  const requestUrl = String(url);
  if (requestUrl === crmWebsiteEventUrl) {
    transientCrmRequests.push({
      body: options.body || "",
      headers: options.headers || {},
      url: requestUrl
    });
    return transientCrmRequests.length === 1
      ? { ok: false, status: 503 }
      : applicationReceipt(options.body);
  }
  transientNotificationRequests.push(requestUrl);
  return { ok: true, status: 200 };
};
const transientCrmApplication = await post({
  ...basePayload,
  submissionId: `codex-direct-intake-retry-${Date.now()}`,
  formType: "application",
  formTitle: "Application details",
  preferredBreed: "Goldendoodle",
  processAgreement: "Understands process, pricing, deposit policy, and spay/neuter agreement",
  signature: "Codex Form Test"
});
assert(transientCrmApplication.statusCode === 200, "transient CRM retry should preserve public application success");
assert(transientCrmRequests.length === 2, "transient CRM failure should make one bounded retry");
assert(
  transientCrmRequests[0].body === transientCrmRequests[1].body,
  "CRM retry should preserve the exact serialized request body"
);
assert(
  transientCrmRequests[0].headers["X-Red-Ranch-Timestamp"] !==
    transientCrmRequests[1].headers["X-Red-Ranch-Timestamp"],
  "CRM retry should use a fresh signature timestamp"
);
transientCrmRequests.forEach((request) => {
  const signature = globalThis.Buffer.from(
    request.headers["X-Red-Ranch-Signature"].replace(/^ed25519=/, ""),
    "base64"
  );
  assert(
    verify(
      null,
      globalThis.Buffer.from(`${request.headers["X-Red-Ranch-Timestamp"]}.${request.body}`),
      crmIntakeTestKeys.publicKey,
      signature
    ),
    "each CRM retry should carry a valid fresh Ed25519 signature"
  );
});
assert(
  transientNotificationRequests.filter((url) => url === "https://api.resend.com/emails").length === 1,
  "CRM retries must not duplicate the existing notification path"
);

const failedCrmRequests = [];
const failedCrmNotificationRequests = [];
globalThis.fetch = async (url) => {
  const requestUrl = String(url);
  if (requestUrl === crmWebsiteEventUrl) {
    failedCrmRequests.push(requestUrl);
    return { ok: false, status: 503 };
  }
  failedCrmNotificationRequests.push(requestUrl);
  return { ok: true, status: 200 };
};
const crmFailureEmailSuccess = await post({
  ...basePayload,
  submissionId: `codex-direct-intake-fallback-${Date.now()}`,
  formType: "application",
  formTitle: "Application details",
  preferredBreed: "Goldendoodle",
  processAgreement: "Understands process, pricing, deposit policy, and spay/neuter agreement",
  signature: "Codex Form Test"
});
assert(
  crmFailureEmailSuccess.statusCode === 503,
  "CRM intake failure must not return a false application confirmation"
);
assert(failedCrmRequests.length === 2, "persistent transient CRM failure should stop after one retry");
assert(
  failedCrmNotificationRequests.filter((url) => url === "https://api.resend.com/emails").length === 1,
  "persistent CRM failure must not duplicate the existing notification path"
);
delete process.env.RESEND_API_KEY;
globalThis.fetch = async (url, options) => {
  assert(String(url) === crmWebsiteEventUrl, "CRM-only case must have no external fallback");
  return applicationReceipt(options.body);
};
const crmOnlyContact = await post({ ...validPayloads[0], submissionId: "fictional-crm-only", attribution });
assert(crmOnlyContact.statusCode >= 400, "a CRM receipt alone must not confirm public delivery");
const crmOnlyApplication = await post({
  ...basePayload,
  submissionId: "fictional-crm-only-application",
  formType: "application",
  formTitle: "Application details",
  preferredBreed: "Goldendoodle",
  processAgreement: "Understands process, pricing, deposit policy, and spay/neuter agreement",
  signature: "Codex Form Test",
  attribution
});
assert(crmOnlyApplication.statusCode === 503, "a linked CRM receipt without email or Sheets must not confirm an application");
process.env.RESEND_API_KEY = "test-resend-key";
const lostReceipts = [];
globalThis.fetch = async (url, options) => {
  if (String(url) === crmWebsiteEventUrl) {
    lostReceipts.push(options);
    return lostReceipts.length === 1
      ? { ok: true, status: 201, json: async () => { throw new SyntaxError("Truncated fixture receipt"); } }
      : applicationReceipt(options.body, "duplicate");
  }
  return { ok: true, status: 200 };
};
const recoveredCrmApplication = await post({
  ...basePayload,
  submissionId: "fictional-lost-receipt",
  formType: "application",
  formTitle: "Application details",
  preferredBreed: "Goldendoodle",
  processAgreement: "Understands process, pricing, deposit policy, and spay/neuter agreement",
  signature: "Codex Form Test",
  attribution
});
assert(recoveredCrmApplication.statusCode === 200, "a retry should recover a lost application receipt after the CRM recorded the event");
assert(lostReceipts.length === 2 && lostReceipts[0].body === lostReceipts[1].body, "a lost response should retry once with the identical event");
assert(lostReceipts[0].headers["X-Red-Ranch-Timestamp"] !== lostReceipts[1].headers["X-Red-Ranch-Timestamp"],
  "a lost response should retry with a fresh signature");
delete process.env.RESEND_API_KEY;
globalThis.fetch = async () => ({
  ok: true, status: 201, json: async () => ({
    ok: true, result: { status: "imported", eventId: "wrong-event", submissionId: "wrong-event", familyId: "fixture-family", leadId: "fixture-lead" }
  })
});
const unconfirmedCrmApplication = await post({
  ...basePayload,
  submissionId: "fictional-wrong-receipt",
  formType: "application",
  formTitle: "Application details",
  preferredBreed: "Goldendoodle",
  processAgreement: "Understands process, pricing, deposit policy, and spay/neuter agreement",
  signature: "Codex Form Test",
  attribution
});
assert(unconfirmedCrmApplication.statusCode === 503, "an HTTP success with a mismatched receipt must not confirm an application");
process.env.VERCEL_ENV = "preview";
const unconfirmedPreviewApplication = await post({
  ...basePayload,
  submissionId: "fictional-preview-receipt",
  formType: "application",
  formTitle: "Application details",
  preferredBreed: "Goldendoodle",
  processAgreement: "Understands process, pricing, deposit policy, and spay/neuter agreement",
  signature: "Codex Form Test",
  attribution
});
assert(unconfirmedPreviewApplication.statusCode === 503, "a configured preview must not confirm an application from a mismatched receipt");
process.env.VERCEL_ENV = "production";
delete process.env.CRM_INTAKE_URL;
delete process.env.CRM_INTAKE_PRIVATE_KEY;
delete process.env.RESEND_API_KEY;
delete process.env.FORM_TO_EMAIL;
delete process.env.FORM_FROM_EMAIL;

delete process.env.FORM_WEBHOOK_URL;
process.env.RED_RANCH_BRIDGE_URL = "https://example.test/red-ranch-bridge";
process.env.RED_RANCH_BRIDGE_SECRET = "test-secret";
process.env.FORM_SHEET_ID = "test-form-sheet";
process.env.FORM_SHEET_NAME = "Website Leads";
process.env.RESEND_API_KEY = "test-resend-key";
process.env.FORM_TO_EMAIL = "team@example.test";
process.env.FORM_FROM_EMAIL = "Red Ranch Dogs <forms@example.test>";

const bridgeRequests = [];
globalThis.fetch = async (url, options = {}) => {
  const body = JSON.parse(options.body || "{}");

  bridgeRequests.push({
    body,
    headers: options.headers,
    method: options.method,
    url
  });

  if (body.action === "appendWebsiteSubmission") {
    return {
      ok: true,
      text: async () => JSON.stringify({ ok: true, duplicate: false })
    };
  }

  return {
    ok: false,
    text: async () => JSON.stringify({ ok: false, error: `Unexpected bridge action: ${body.action}` })
  };
};

const bridgeNewsletter = await post({
  ...basePayload,
  formType: "newsletter",
  formTitle: "Puppy Alert Email",
  preferredBreed: "Goldendoodle, Cavapoo"
});
assert(bridgeNewsletter.statusCode === 200, "bridge configured newsletter should submit successfully");
assert(
  bridgeRequests.map((request) => request.body.action).join(",") === "appendWebsiteSubmission",
  "bridge logging should use one atomic Website Leads and Lead Queue action"
);

const atomicRequest = bridgeRequests.find((request) => request.body.action === "appendWebsiteSubmission");

assert(atomicRequest.body.submissionHeaders.includes("Lead Type"), "bridge header row should include lead routing columns");
assert(atomicRequest.body.submissionHeaders.includes("Google Click ID"), "bridge header row should include Google click ID");
assert(atomicRequest.body.submissionHeaders.includes("GBRAID"), "bridge header row should include GBRAID");
assert(atomicRequest.body.submissionHeaders.includes("WBRAID"), "bridge header row should include WBRAID");
assert(
  atomicRequest.body.submissionHeaders.includes("Preferred Contact Method"),
  "bridge header row should include preferred contact method"
);
assert(atomicRequest.body.submissionHeaders.includes("First Landing Page"), "bridge header row should include first-touch attribution");
assert(atomicRequest.body.submissionHeaders.includes("First UTM Source"), "bridge header row should include first-touch UTM source");
assert(atomicRequest.body.submissionHeaders.includes("Last UTM Source"), "bridge header row should include last-touch attribution");
assert(
  atomicRequest.body.submissionHeaders.indexOf("Google Click ID") >
    atomicRequest.body.submissionHeaders.indexOf("User Agent"),
  "new attribution columns should be appended after historical form columns"
);
assert(atomicRequest.body.spreadsheetId === "test-form-sheet", "bridge append should use configured sheet ID");
assert(atomicRequest.body.sheetName === "Website Leads", "bridge append should use configured sheet name");
const websiteLeadHeaders = atomicRequest.body.submissionHeaders;
const websiteLeadRow = atomicRequest.body.submissionRow;
function websiteLeadValue(header) {
  const index = websiteLeadHeaders.indexOf(header);
  assert(index !== -1, `Website Leads header should include ${header}`);
  return websiteLeadRow[index];
}
assert(websiteLeadValue("Lead Type") === "Puppy Alert Signup", "bridge row should include lead type");
assert(
  websiteLeadValue("Lead Summary").includes("Codex Form Test"),
  "bridge row should include the compact lead summary"
);
assert(websiteLeadValue("Name") === "Codex Form Test", "bridge row should preserve the contact name");
assert(websiteLeadValue("Preferred Contact Method") === "Text", "bridge row should include preferred contact method");
assert(
  websiteLeadRow.includes("Goldendoodle, Cavapoo"),
  "bridge newsletter row should preserve checked breed interests"
);
assert(websiteLeadValue("Google Click ID") === "last-test-gclid", "bridge row should include Google click ID");
assert(websiteLeadValue("GBRAID") === "last-test-gbraid", "bridge row should include GBRAID");
assert(websiteLeadValue("WBRAID") === "last-test-wbraid", "bridge row should include WBRAID");
assert(websiteLeadValue("First Landing Page") === "https://red-ranch-dogs-site.vercel.app/", "bridge row should include a stripped first landing URL");
assert(atomicRequest.body.leadQueueHeaders.includes("Next Action"), "lead queue header row should include workflow columns");
assert(atomicRequest.body.leadQueueSheetName === "Lead Queue", "lead queue append should use the queue sheet");
assert(atomicRequest.body.leadQueueRow[9] === "Puppy Alert Signup", "lead queue row should include lead type");
assert(atomicRequest.body.leadQueueRow[15].includes("Codex Form Test"), "lead queue row should include lead summary");
assert(
  bridgeRequests.filter((request) => String(request.url) === "https://api.resend.com/emails").length === 0,
  "successful primary bridge delivery should not also invoke Resend"
);

const formulaSubmission = await post({
  ...basePayload,
  formType: "contact",
  inquiryType: "Formula security regression",
  message: "+cmd",
  name: "=Dangerous Sheet Name",
  submissionId: `codex-formula-${Date.now()}`
});
assert(formulaSubmission.statusCode === 200, "formula-like contact input should remain a valid form submission");
const formulaRequest = bridgeRequests.at(-1).body;
const formulaNameIndex = formulaRequest.submissionHeaders.indexOf("Name");
const formulaMessageIndex = formulaRequest.submissionHeaders.indexOf("Message");
const formulaSummaryIndex = formulaRequest.submissionHeaders.indexOf("Lead Summary");
assert(formulaRequest.submissionRow[formulaNameIndex] === "'=Dangerous Sheet Name", "direct Sheet cells should be escaped");
assert(formulaRequest.submissionRow[formulaMessageIndex] === "'+cmd", "all dangerous formula prefixes should be escaped");
assert(
  formulaRequest.notificationRow[formulaNameIndex] === "=Dangerous Sheet Name" &&
    formulaRequest.notificationRow[formulaMessageIndex] === "+cmd",
  "bridge notification payload should retain the original normalized form values"
);
assert(
  formulaRequest.submissionRow[formulaSummaryIndex].startsWith("'=Dangerous Sheet Name"),
  "derived Website Leads summary cells should be escaped"
);
assert(formulaRequest.leadQueueRow[6] === "'=Dangerous Sheet Name", "direct Lead Queue cells should be escaped");
assert(
  formulaRequest.leadQueueRow[15].startsWith("'=Dangerous Sheet Name"),
  "derived Lead Queue summary cells should be escaped"
);

const notificationFallbackRequests = [];
globalThis.fetch = async (url, options = {}) => {
  const requestUrl = String(url);
  const body = JSON.parse(options.body || "{}");
  notificationFallbackRequests.push({ body, headers: options.headers || {}, url: requestUrl });

  if (requestUrl.includes("red-ranch-bridge") && body.action === "appendWebsiteSubmission") {
    return {
      ok: true,
      text: async () =>
        JSON.stringify({
          ok: true,
          duplicate: false,
          notifications: { sent: 0, error: "Mail quota unavailable" }
        })
    };
  }

  return { ok: true, status: 200 };
};
const bridgeNotificationFallback = await post({
  ...basePayload,
  formType: "contact",
  inquiryType: "Bridge notification fallback",
  submissionId: `codex-notification-fallback-${Date.now()}`
});
assert(bridgeNotificationFallback.statusCode === 200, "Sheet success should survive a bridge notification failure");
const notificationResend = notificationFallbackRequests.find(
  (request) => request.url === "https://api.resend.com/emails"
);
assert(notificationResend, "bridge notification failure should invoke the Resend fallback");
assert(
  notificationResend.headers["Idempotency-Key"] === bridgeNotificationFallback.body.submissionId,
  "notification fallback should retain the submission idempotency key"
);

process.env.CRM_INTAKE_URL = "https://crm.example.test/api/intake/website-event";
process.env.CRM_INTAKE_PRIVATE_KEY = crmIntakeTestKeys.privateKey
  .export({ type: "pkcs8", format: "der" })
  .toString("base64");
const duplicateSideEffects = [];
globalThis.fetch = async (url, options = {}) => {
  const requestUrl = String(url);
  const body = JSON.parse(options.body || "{}");

  if (requestUrl.includes("red-ranch-bridge") && body.action === "appendWebsiteSubmission") {
    return {
      ok: true,
      text: async () => JSON.stringify({ ok: true, duplicate: true })
    };
  }

  duplicateSideEffects.push(requestUrl);
  if (requestUrl === crmWebsiteEventUrl) return applicationReceipt(options.body, "duplicate");
  return { ok: true, status: 200 };
};
const exactDuplicate = await post({
  ...basePayload,
  formType: "application",
  formTitle: "Application details",
  preferredBreed: "Goldendoodle",
  processAgreement: "Understands process, pricing, deposit policy, and spay/neuter agreement",
  signature: "Codex Form Test",
  submissionId: `codex-exact-duplicate-${Date.now()}`
});
assert(exactDuplicate.statusCode === 200, "exact logical duplicate should retain normal public success");
assert(
  duplicateSideEffects.filter((url) => url === crmWebsiteEventUrl).length === 1,
  "exact duplicate should replay the stable CRM event once so a missing event can repair idempotently"
);
assert(
  duplicateSideEffects.filter((url) => url === "https://api.resend.com/emails").length === 0,
  "exact duplicate should not duplicate notification side effects"
);

process.env.FORM_WEBHOOK_URL = "https://example.test/red-ranch-dogs-form-webhook";
const conflictRequests = [];
globalThis.fetch = async (url, options = {}) => {
  const requestUrl = String(url);
  const body = JSON.parse(options.body || "{}");
  conflictRequests.push(requestUrl);

  if (requestUrl.includes("red-ranch-bridge") && body.action === "appendWebsiteSubmission") {
    return {
      ok: true,
      text: async () =>
        JSON.stringify({
          ok: false,
          code: "SUBMISSION_ID_CONFLICT",
          error: "Submission ID already exists with materially different data."
        })
    };
  }

  return { ok: true, status: 200, text: async () => JSON.stringify({ ok: true }) };
};
const conflictingSubmission = await post({
  ...basePayload,
  formType: "contact",
  inquiryType: "Conflicting retry",
  submissionId: `codex-conflict-${Date.now()}`
});
assert(conflictingSubmission.statusCode === 400, "same ID with different material data should return 400");
assert(conflictRequests.length === 1, "submission ID conflict should not fall through to webhook, CRM, or Resend");
delete process.env.CRM_INTAKE_URL;
delete process.env.CRM_INTAKE_PRIVATE_KEY;

delete process.env.FORM_WEBHOOK_URL;
delete process.env.RESEND_API_KEY;
delete process.env.FORM_TO_EMAIL;
delete process.env.FORM_FROM_EMAIL;
const mismatchBridgeActions = [];
globalThis.fetch = async (url, options = {}) => {
  const body = JSON.parse(options.body || "{}");
  mismatchBridgeActions.push(body.action);

  if (body.action === "appendWebsiteSubmission") {
    return {
      ok: true,
      text: async () =>
        JSON.stringify({
          ok: false,
          error: "Sheet header mismatch for Website Leads. Existing rows were preserved."
        })
    };
  }

  return {
    ok: true,
    text: async () => JSON.stringify({ ok: true })
  };
};

const headerMismatch = await post({
  ...basePayload,
  formType: "newsletter",
  formTitle: "Puppy Alert Email"
});
assert(headerMismatch.statusCode === 502, "header mismatch on an existing sheet should fail closed");
assert(
  !mismatchBridgeActions.includes("replaceSheet"),
  "header mismatch with existing rows must not trigger destructive replaceSheet"
);

process.env.FORM_WEBHOOK_URL = "https://example.test/red-ranch-dogs-form-webhook";

let bridgeOnlyWebhookCalls = 0;
globalThis.fetch = async (url, options = {}) => {
  const body = JSON.parse(options.body || "{}");

  if (!String(url).includes("red-ranch-bridge")) {
    bridgeOnlyWebhookCalls += 1;
    return { ok: true };
  }

  if (body.action === "appendWebsiteSubmission") {
    return {
      ok: true,
      text: async () => JSON.stringify({ ok: true, duplicate: false })
    };
  }

  return {
    ok: false,
    text: async () => JSON.stringify({ ok: false, error: `Unexpected bridge action: ${body.action}` })
  };
};

const bridgePreferred = await post({
  ...basePayload,
  formType: "contact",
  inquiryType: "Bridge preferred route test"
});
assert(bridgePreferred.statusCode === 200, "bridge should remain the primary route when webhook is also configured");
assert(bridgeOnlyWebhookCalls === 0, "legacy webhook should not run after a successful bridge write");

process.env.FORM_WEBHOOK_URL = "https://example.test/red-ranch-dogs-form-webhook";

const fallbackRequests = [];
globalThis.fetch = async (url, options = {}) => {
  const body = JSON.parse(options.body || "{}");

  fallbackRequests.push({ body, url });

  if (String(url).includes("red-ranch-bridge")) {
    return {
      ok: true,
      text: async () => JSON.stringify({ ok: false, error: "Temporary bridge outage" })
    };
  }

  return { ok: true };
};

const retiredWebhookFallback = await post({
  ...basePayload,
  formType: "contact",
  inquiryType: "Fallback route test",
  message: "Codex bridge fallback test."
});
assert(retiredWebhookFallback.statusCode === 502, "bridge errors should fail closed when no supported fallback is configured");
assert(
  fallbackRequests.some((request) => request.body.action === "appendWebsiteSubmission"),
  "fallback test should attempt bridge logging first"
);
assert(
  fallbackRequests.length === 1 && !fallbackRequests.some((request) => String(request.url).includes("form-webhook")),
  "retired FORM_WEBHOOK_URL must not receive public form payloads"
);

delete process.env.RED_RANCH_BRIDGE_URL;
delete process.env.RED_RANCH_BRIDGE_SECRET;
delete process.env.FORM_SHEET_ID;
delete process.env.FORM_SHEET_NAME;
process.env.FORM_WEBHOOK_URL = "https://example.test/red-ranch-dogs-form-webhook";

process.env.CRM_INTAKE_URL = "https://crm.example.test/api/intake/website-event";
process.env.CRM_INTAKE_PRIVATE_KEY = crmIntakeTestKeys.privateKey
  .export({ type: "pkcs8", format: "der" })
  .toString("base64");
process.env.RESEND_API_KEY = "test-resend-key";
process.env.FORM_TO_EMAIL = "team@example.test";
process.env.FORM_FROM_EMAIL = "Red Ranch Dogs <forms@example.test>";
const legacyDuplicateRequests = [];
globalThis.fetch = async (url, options) => {
  legacyDuplicateRequests.push(String(url));
  if (String(url) === crmWebsiteEventUrl) return applicationReceipt(options.body);
  return {
    ok: true,
    text: async () => JSON.stringify({ ok: true, duplicate: true })
  };
};
const retiredLegacyConfiguration = await post({
  ...basePayload,
  formType: "application",
  formTitle: "Application details",
  preferredBreed: "Cavapoo",
  processAgreement: "Understands process, pricing, deposit policy, and spay/neuter agreement",
  signature: "Codex Form Test",
  submissionId: `codex-legacy-duplicate-${Date.now()}`
});
assert(retiredLegacyConfiguration.statusCode === 200, "supported CRM and Resend fallbacks should retain public success");
assert(
  legacyDuplicateRequests.filter((url) => url === process.env.FORM_WEBHOOK_URL).length === 0,
  "retired FORM_WEBHOOK_URL should not receive submissions"
);
assert(
  legacyDuplicateRequests.filter((url) => url === crmWebsiteEventUrl).length === 1,
  "application should retain one stable CRM delivery when the bridge is not configured"
);
assert(
  legacyDuplicateRequests.filter((url) => url === "https://api.resend.com/emails").length === 1,
  "Resend should remain the supported notification fallback"
);

delete process.env.CRM_INTAKE_URL;
delete process.env.CRM_INTAKE_PRIVATE_KEY;
delete process.env.RESEND_API_KEY;
delete process.env.FORM_TO_EMAIL;
delete process.env.FORM_FROM_EMAIL;

globalThis.fetch = async () => ({ ok: false });
const failedSheetDelivery = await post({
  ...basePayload,
  formType: "newsletter",
  formTitle: "Puppy Alert Email"
});
assert(failedSheetDelivery.statusCode === 500, "retired webhook-only production delivery should fail as unconfigured");
assert(
  failedSheetDelivery.body.message.includes("not configured"),
  "retired webhook-only production delivery should explain that supported delivery is not configured"
);

process.env.RESEND_API_KEY = "test-resend-key";
process.env.FORM_TO_EMAIL = "team@example.test";
process.env.FORM_FROM_EMAIL = "Red Ranch Dogs <forms@example.test>";
process.env.FORM_WEBHOOK_URL = "https://example.test/red-ranch-dogs-form-webhook";

const sheetSuccessResendRequests = [];
globalThis.fetch = async (url) => {
  sheetSuccessResendRequests.push(String(url));

  if (String(url).includes("api.resend.com")) {
    return { ok: false };
  }

  return { ok: true };
};

const emailFailureWithoutSheet = await post({
  ...basePayload,
  formType: "contact",
  inquiryType: "Partial delivery test",
  message: "The sheet can still receive this submission."
});
assert(
  emailFailureWithoutSheet.statusCode === 502,
  "email failure without bridge Sheet delivery should return a delivery error"
);
assert(
  sheetSuccessResendRequests.filter((url) => url === "https://api.resend.com/emails").length === 1,
  "retired webhook configuration should fall through to the supported Resend notification path"
);

const sheetFailureResendRequests = [];
globalThis.fetch = async (url) => {
  sheetFailureResendRequests.push(String(url));

  if (String(url).includes("api.resend.com")) {
    return { ok: true };
  }

  return { ok: false };
};

const sheetFailureEmailSuccess = await post({
  ...basePayload,
  formType: "contact",
  inquiryType: "Partial delivery test",
  message: "Email can still receive this submission."
});
assert(
  sheetFailureEmailSuccess.statusCode === 200,
  "email delivery should prevent duplicate-resubmission error when sheet delivery fails"
);
assert(
  sheetFailureResendRequests.filter((url) => url === "https://api.resend.com/emails").length === 1,
  "failed sheet delivery should invoke exactly one Resend fallback notification"
);

globalThis.fetch = originalFetch;
externalEnvKeys.forEach((key) => {
  delete process.env[key];
});
process.env.VERCEL_ENV = "preview";

console.log("Local form API handler smoke tests passed without sending external emails or sheet rows.");
