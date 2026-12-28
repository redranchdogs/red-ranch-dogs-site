import { createPrivateKey, sign } from "node:crypto";
import { sendPuppyAlertWelcomeEmail } from "../lib/puppy-alert-welcome.js";
import { attributionPage, sanitizeLeadTouch } from "../src/lead-source.mjs";

const allowedForms = new Set(["application", "contact", "guardian", "newsletter", "stud", "waitlist"]);
const defaultFormSheetId = "1872yXbOwwtio73bK5wlZJKEaBez4czsGuU0bcYaxriE";
const defaultLeadSheetName = "Website Leads";
const leadQueueSheetName = "Lead Queue";

const submissionHeaders = [
  "Submitted At",
  "Submission ID",
  "Form Type",
  "Form Title",
  "Lead Type",
  "Lead Label",
  "Routing Bucket",
  "Reply Priority",
  "Recommended Next Step",
  "Lead Summary",
  "Page",
  "Current URL",
  "Landing Page",
  "Referrer",
  "UTM Source",
  "UTM Medium",
  "UTM Campaign",
  "UTM Content",
  "UTM Term",
  "Name",
  "Email",
  "Phone",
  "Preferred Contact Method",
  "Inquiry Type",
  "Preferred Breed",
  "Program Name",
  "Preferred Stud",
  "Service Type",
  "Cycle Timing",
  "Female Dog Name",
  "Female Dog Breed",
  "Brucellosis Status",
  "Stud Goals",
  "Stud Policy Agreement",
  "Guardian Type",
  "Guardian Distance",
  "Location",
  "Housing",
  "Fenced Yard",
  "Children In Home",
  "Other Pets",
  "Dog Experience",
  "Gender Preference",
  "Size Preference",
  "Timing",
  "Specific Interest",
  "Home Description",
  "Puppy Fit Notes",
  "Pickup Or Delivery",
  "Process Agreement",
  "Hear About",
  "Guardian Reason",
  "Phone Call Timing",
  "Guardian Agreement",
  "Signature",
  "Message",
  "Source",
  "User Agent",
  "Google Click ID",
  "GBRAID",
  "WBRAID",
  "First Landing Page",
  "First Referrer",
  "First UTM Source",
  "First UTM Medium",
  "First UTM Campaign",
  "First UTM Content",
  "First UTM Term",
  "First Google Click ID",
  "First GBRAID",
  "First WBRAID",
  "Last Landing Page",
  "Last Referrer",
  "Last UTM Source",
  "Last UTM Medium",
  "Last UTM Campaign",
  "Last UTM Content",
  "Last UTM Term",
  "Last Google Click ID",
  "Last GBRAID",
  "Last WBRAID"
];

const submissionHeaderKeys = [
  "submittedAt",
  "submissionId",
  "formType",
  "formTitle",
  "leadType",
  "leadLabel",
  "routingBucket",
  "replyPriority",
  "recommendedNextStep",
  "leadSummary",
  "page",
  "currentUrl",
  "landingPage",
  "referrer",
  "utmSource",
  "utmMedium",
  "utmCampaign",
  "utmContent",
  "utmTerm",
  "name",
  "email",
  "phone",
  "preferredContactMethod",
  "inquiryType",
  "preferredBreed",
  "programName",
  "preferredStud",
  "serviceType",
  "cycleTiming",
  "femaleDogName",
  "femaleDogBreed",
  "brucellosisStatus",
  "studGoals",
  "studPolicyAgreement",
  "guardianType",
  "guardianDistance",
  "location",
  "housing",
  "fencedYard",
  "childrenInHome",
  "otherPets",
  "dogExperience",
  "genderPreference",
  "sizePreference",
  "timing",
  "specificInterest",
  "homeDescription",
  "puppyFitNotes",
  "pickupOrDelivery",
  "processAgreement",
  "hearAbout",
  "guardianReason",
  "phoneCallTiming",
  "guardianAgreement",
  "signature",
  "message",
  "source",
  "userAgent",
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
  "lastWbraid"
];

const leadQueueHeaders = [
  "Status",
  "Follow Up Date",
  "Owner",
  "Next Action",
  "Outcome",
  "Submitted At",
  "Name",
  "Email",
  "Phone",
  "Lead Type",
  "Priority",
  "Breed / Interest",
  "Timing",
  "Location",
  "Recommended Next Step",
  "Lead Summary",
  "Submission ID",
  "Notes"
];

const formLabels = {
  application: "puppy application",
  contact: "contact form",
  guardian: "guardian application",
  newsletter: "puppy alert signup",
  stud: "stud inquiry",
  waitlist: "waitlist note"
};

const leadRoutingByForm = {
  application: {
    leadType: "Puppy Application",
    leadLabel: "Puppy application",
    routingBucket: "Puppy applications",
    replyPriority: "High",
    nextStep: "Review puppy fit, availability, and waitlist timing."
  },
  contact: {
    leadType: "Website Contact",
    leadLabel: "Website contact",
    routingBucket: "General inquiries",
    replyPriority: "Normal",
    nextStep: "Reply to the family's question or route it to the right follow-up."
  },
  guardian: {
    leadType: "Guardian Application",
    leadLabel: "Guardian application",
    routingBucket: "Guardian program",
    replyPriority: "High",
    nextStep: "Review location, fenced yard, housing, and schedule fit before a phone call."
  },
  newsletter: {
    leadType: "Puppy Alert Signup",
    leadLabel: "Puppy alert signup",
    routingBucket: "Email list",
    replyPriority: "Low",
    nextStep: "Add this family to puppy alert updates."
  },
  stud: {
    leadType: "Stud Inquiry",
    leadLabel: "Stud inquiry",
    routingBucket: "Stud services",
    replyPriority: "High",
    nextStep: "Review preferred stud, cycle timing, brucellosis status, and service type."
  },
  waitlist: {
    leadType: "Waitlist Interest",
    leadLabel: "Waitlist interest",
    routingBucket: "Waitlist",
    replyPriority: "High",
    nextStep: "Confirm preferred breed and explain deposit and waitlist timing."
  }
};

const requiredFieldsByForm = {
  application: [
    ["name", "name"],
    ["email", "email"],
    ["phone", "phone number"],
    ["preferredBreed", "breed interest"],
    ["processAgreement", "process agreement"],
    ["signature", "electronic signature"]
  ],
  contact: [
    ["name", "name"],
    ["email", "email"],
    ["message", "message"]
  ],
  guardian: [
    ["name", "name"],
    ["email", "email"],
    ["phone", "phone number"],
    ["location", "city or area"],
    ["guardianType", "guardian interest"],
    ["guardianDistance", "distance from Salado"],
    ["housing", "housing"],
    ["fencedYard", "fenced yard"],
    ["guardianAgreement", "guardian agreement"]
  ],
  newsletter: [["email", "email"]],
  stud: [
    ["name", "name"],
    ["email", "email"],
    ["phone", "phone number"],
    ["femaleDogName", "female dog name"],
    ["femaleDogBreed", "female dog breed"],
    ["brucellosisStatus", "brucellosis status"],
    ["studGoals", "what you are looking for"],
    ["studPolicyAgreement", "stud policy agreement"]
  ],
  waitlist: [
    ["name", "name"],
    ["email", "email"],
    ["preferredBreed", "breed interest"]
  ]
};

function clean(value) {
  if (typeof value !== "string") return "";
  return value.trim().slice(0, 4000);
}

export function sanitizeSpreadsheetCell(value) {
  const cell = value === null || value === undefined ? "" : String(value);

  if (/^[\t\r\n ]*[=+\-@]/.test(cell)) {
    return `'${cell}`;
  }

  return cell;
}

function createSubmissionId() {
  const cryptoApi = globalThis.crypto;

  if (cryptoApi?.randomUUID) {
    return cryptoApi.randomUUID();
  }

  return `rrd-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function submissionText(payload) {
  const crmOnlyFields = ["attribution", "fbclid", "ttclid", "firstFbclid", "firstTtclid", "lastFbclid", "lastTtclid", "firstCapturedAt", "lastCapturedAt"];
  return Object.entries(payload)
    .filter(([key]) => !crmOnlyFields.includes(key))
    .map(([key, value]) => `${key}: ${value}`)
    .join("\n");
}

function submissionRow(payload) {
  return submissionHeaderKeys.map((key) => sanitizeSpreadsheetCell(payload[key] || ""));
}

function notificationRow(payload) {
  return submissionHeaderKeys.map((key) => payload[key] || "");
}

function leadQueueInterest(payload) {
  return (
    payload.preferredBreed ||
    payload.programName ||
    payload.preferredStud ||
    payload.specificInterest ||
    payload.inquiryType ||
    ""
  );
}

function leadQueueRow(payload) {
  return [
    "",
    "",
    "",
    "",
    "",
    payload.submittedAt || "",
    payload.name || "",
    payload.email || "",
    payload.phone || "",
    payload.leadType || payload.formType || "",
    payload.replyPriority || "",
    leadQueueInterest(payload),
    payload.timing || payload.cycleTiming || payload.phoneCallTiming || "",
    payload.location || "",
    payload.recommendedNextStep || "",
    payload.leadSummary || "",
    payload.submissionId || "",
    ""
  ].map(sanitizeSpreadsheetCell);
}

async function postBridge(payload) {
  const response = await fetch(process.env.RED_RANCH_BRIDGE_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      secret: process.env.RED_RANCH_BRIDGE_SECRET,
      ...payload
    })
  });
  const text = await response.text();

  let body;

  try {
    body = JSON.parse(text);
  } catch {
    throw new Error("Bridge returned a non-JSON response.");
  }

  if (!response.ok || !body.ok) {
    const error = new Error(body.error || "Bridge sheet logging failed.");
    error.code = body.code || "";
    throw error;
  }

  return body;
}

function isValidEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

function validatePayload(payload) {
  const requiredFields = requiredFieldsByForm[payload.formType] || [["email", "email"]];
  const missingLabels = requiredFields
    .filter(([key]) => !payload[key])
    .map(([, label]) => label);

  if (missingLabels.length > 0) {
    return `Please add ${missingLabels.join(", ")} before submitting this ${formLabels[payload.formType] || "form"}.`;
  }

  if (!isValidEmail(payload.email)) {
    return "Please enter a valid email address before submitting.";
  }

  return "";
}

function routingFor(formType) {
  return (
    leadRoutingByForm[formType] || {
      leadType: "Website Lead",
      leadLabel: "Website lead",
      routingBucket: "General inquiries",
      replyPriority: "Normal",
      nextStep: "Review and route to the right follow-up."
    }
  );
}

function summaryItem(label, value, maxLength = 180) {
  const cleaned = clean(value);
  if (!cleaned) return "";
  const trimmed = cleaned.length > maxLength ? `${cleaned.slice(0, maxLength - 1).trim()}...` : cleaned;
  return label ? `${label}: ${trimmed}` : trimmed;
}

function compactLeadSummary(payload) {
  const summaryParts = [
    summaryItem("", payload.name),
    summaryItem("Email", payload.email),
    summaryItem("Phone", payload.phone),
    summaryItem("Reply", payload.preferredContactMethod),
    summaryItem("Breed", payload.preferredBreed),
    summaryItem("Size", payload.sizePreference),
    summaryItem("Timing", payload.timing),
    summaryItem("Interest", payload.specificInterest),
    summaryItem("Breed ID", payload.breedSlug),
    summaryItem("Litter ID", payload.litterSlug),
    summaryItem("Puppy ID", payload.puppySlug),
    summaryItem("Inquiry", payload.inquiryType),
    summaryItem("Pickup", payload.pickupOrDelivery),
    summaryItem("Preferred stud", payload.preferredStud),
    summaryItem("Service", payload.serviceType),
    summaryItem("Cycle", payload.cycleTiming),
    summaryItem("Female", payload.femaleDogName),
    summaryItem("Female breed", payload.femaleDogBreed),
    summaryItem("Brucellosis", payload.brucellosisStatus),
    summaryItem("Stud goals", payload.studGoals),
    summaryItem("Guardian", payload.guardianType),
    summaryItem("Distance", payload.guardianDistance),
    summaryItem("Housing", payload.housing),
    summaryItem("Fence", payload.fencedYard),
    summaryItem("Guardian note", payload.guardianReason || payload.dogExperience),
    summaryItem("Heard", payload.hearAbout),
    summaryItem("Location", payload.location),
    summaryItem("Note", payload.message)
  ].filter(Boolean);

  return summaryParts.join(" | ");
}

const detailFieldsByForm = {
  application: [
    ["Preferred breed", "preferredBreed"],
    ["Gender preference", "genderPreference"],
    ["Size preference", "sizePreference"],
    ["Timing", "timing"],
    ["Specific interest", "specificInterest"],
    ["Home description", "homeDescription"],
    ["Puppy fit notes", "puppyFitNotes"],
    ["Pickup or delivery", "pickupOrDelivery"],
    ["Process agreement", "processAgreement"],
    ["How they heard about us", "hearAbout"],
    ["Signature", "signature"]
  ],
  contact: [
    ["Preferred contact method", "preferredContactMethod"],
    ["Inquiry type", "inquiryType"],
    ["Preferred breed", "preferredBreed"],
    ["Location", "location"]
  ],
  guardian: [
    ["Guardian interest", "guardianType"],
    ["Distance from Salado", "guardianDistance"],
    ["Preferred breed", "preferredBreed"],
    ["Location", "location"],
    ["Housing", "housing"],
    ["Fenced yard", "fencedYard"],
    ["Children in home", "childrenInHome"],
    ["Other pets", "otherPets"],
    ["Dog experience", "dogExperience"],
    ["Guardian reason", "guardianReason"],
    ["Phone call timing", "phoneCallTiming"],
    ["Guardian agreement", "guardianAgreement"]
  ],
  stud: [
    ["Program / kennel", "programName"],
    ["Preferred stud", "preferredStud"],
    ["Service type", "serviceType"],
    ["Cycle timing", "cycleTiming"],
    ["Female dog name", "femaleDogName"],
    ["Female dog breed", "femaleDogBreed"],
    ["Brucellosis status", "brucellosisStatus"],
    ["Stud goals", "studGoals"],
    ["Stud policy agreement", "studPolicyAgreement"]
  ]
};

function expandedMessage(payload) {
  const originalMessage = payload.message;
  const routingDetails = [
    ["Lead type", "leadType"],
    ["Routing bucket", "routingBucket"],
    ["Reply priority", "replyPriority"],
    ["Recommended next step", "recommendedNextStep"],
    ["Lead summary", "leadSummary"]
  ]
    .map(([label, key]) => [label, payload[key]])
    .filter(([, value]) => value)
    .map(([label, value]) => `${label}: ${value}`)
    .join("\n");
  const fields = detailFieldsByForm[payload.formType];

  if (!fields) {
    return [routingDetails && `Lead Routing:\n${routingDetails}`, originalMessage].filter(Boolean).join("\n\n");
  }

  const details = fields
    .map(([label, key]) => [label, payload[key]])
    .filter(([, value]) => value)
    .map(([label, value]) => `${label}: ${value}`)
    .join("\n");

  const heading = payload.formType === "application" ? "Application Details" : "Submission Details";
  return [
    routingDetails && `Lead Routing:\n${routingDetails}`,
    originalMessage,
    details && `${heading}:\n${details}`
  ]
    .filter(Boolean)
    .join("\n\n");
}

async function sendEmail(payload) {
  if (!process.env.RESEND_API_KEY || !process.env.FORM_TO_EMAIL || !process.env.FORM_FROM_EMAIL) {
    return { skipped: true };
  }

  const emailPayload = {
    from: process.env.FORM_FROM_EMAIL,
    to: process.env.FORM_TO_EMAIL,
    subject: ["Red Ranch Dogs", payload.leadType || payload.formType, payload.preferredBreed || payload.inquiryType]
      .filter(Boolean)
      .join(" - "),
    text: submissionText({ ...payload, message: expandedMessage(payload) })
  };

  if (isValidEmail(payload.email)) {
    emailPayload.reply_to = payload.email;
  }

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
      "Content-Type": "application/json",
      "Idempotency-Key": payload.submissionId
    },
    body: JSON.stringify(emailPayload)
  });

  if (!response.ok) {
    throw new Error("Email delivery failed.");
  }

  return { skipped: false };
}

// Forward explicit evidence only on the signed path. Reply preferences and
// program agreements are not permission to contact or market to a visitor.
function consentEvidence(body) {
  const evidence = {};
  for (const key of ["contactConsent", "emailConsent", "smsConsent", "marketingConsent"]) {
    const value = body[key];
    if (typeof value === "boolean" || value === 0 || value === 1) evidence[key] = value;
    else if (clean(value)) evidence[key] = clean(value);
  }
  return evidence;
}

function linkedApplicationReceipt(response, envelope, id) {
  const result = envelope?.result;
  return envelope?.ok === true && result?.formType === "application" &&
    result.eventId === id && result.submissionId === id &&
    Boolean(clean(result.familyId) && clean(result.leadId)) &&
    ((response.status === 200 && result.status === "duplicate") ||
      (response.status === 201 && ["imported", "retried"].includes(result.status)));
}

async function sendLeadEventToCrm(payload, form) {
  const extended = process.env.WEBSITE_CRM_EXTENDED_INTAKE_ENABLED === "true";
  if (!extended && !["application", "newsletter"].includes(payload.formType)) {
    return { skipped: true };
  }
  if (!process.env.CRM_INTAKE_URL || !process.env.CRM_INTAKE_PRIVATE_KEY) {
    return { skipped: true };
  }

  const endpoint = new globalThis.URL(process.env.CRM_INTAKE_URL);
  endpoint.pathname = "/api/intake/website-event";
  endpoint.search = "";
  endpoint.hash = "";

  const body = JSON.stringify({
    ...payload,
    ...(extended ? consentEvidence(form) : {}),
    eventId: payload.submissionId
  });
  const privateKey = createPrivateKey({
    key: globalThis.Buffer.from(process.env.CRM_INTAKE_PRIVATE_KEY, "base64"),
    format: "der",
    type: "pkcs8"
  });
  let previousTimestamp = 0;

  for (let attempt = 1; attempt <= 2; attempt += 1) {
    const timestampNumber = Math.max(Date.now(), previousTimestamp + 1);
    const timestamp = String(timestampNumber);
    previousTimestamp = timestampNumber;
    const signature = sign(null, globalThis.Buffer.from(`${timestamp}.${body}`), privateKey).toString("base64");
    const controller = new AbortController();
    const timeoutId = globalThis.setTimeout(() => controller.abort(), 1800);
    let response;
    let receipt;

    try {
      response = await fetch(endpoint, {
        method: "POST",
        redirect: "error",
        headers: {
          "Content-Type": "application/json",
          "X-Red-Ranch-Timestamp": timestamp,
          "X-Red-Ranch-Signature": `ed25519=${signature}`
        },
        body,
        signal: controller.signal
      });
      if (response.ok && payload.formType === "application") {
        const receipt = await response.json();
        if (!linkedApplicationReceipt(response, receipt, payload.submissionId)) {
          throw new Error("Unverified application receipt.");
        }
        return { skipped: false, linked: true };
      }
      if (response.ok) receipt = await response.json();
    } catch (error) {
      if (attempt < 2) {
        continue;
      }
      throw new Error("CRM intake request or receipt could not be read.", { cause: error });
    } finally {
      globalThis.clearTimeout(timeoutId);
    }

    if (response.ok) {
      const result = receipt?.result;
      if (receipt?.ok !== true || !["imported", "retried", "duplicate"].includes(result?.status)
        || result.submissionId !== payload.submissionId || result.eventId !== payload.submissionId
        || typeof result.familyId !== "string" || !result.familyId.trim()
        || typeof result.leadId !== "string" || !result.leadId.trim()) {
        if (attempt < 2) continue;
        throw new Error("CRM intake returned an unconfirmed receipt.");
      }
      return { skipped: false };
    }

    if ((response.status === 401 || response.status >= 500) && attempt < 2) {
      continue;
    }

    const error = new Error(`CRM intake delivery failed with status ${response.status || "unknown"}.`);
    error.status = response.status;
    throw error;
  }

  throw new Error("CRM intake delivery failed.");
}

async function appendSheet(payload) {
  if (!process.env.RED_RANCH_BRIDGE_URL || !process.env.RED_RANCH_BRIDGE_SECRET) {
    return { skipped: true };
  }

  const spreadsheetId = process.env.FORM_SHEET_ID || defaultFormSheetId;
  const sheetName = process.env.FORM_SHEET_NAME || defaultLeadSheetName;

  const result = await postBridge({
    action: "appendWebsiteSubmission",
    spreadsheetId,
    sheetName,
    submissionHeaders,
    submissionRow: submissionRow(payload),
    notificationRow: notificationRow(payload),
    leadQueueSheetName,
    leadQueueHeaders,
    leadQueueRow: leadQueueRow(payload)
  });

  return {
    duplicate: Boolean(result.duplicate),
    notificationFailed: Boolean(result.notifications?.error && !result.notifications?.sent),
    skipped: false
  };
}

function clientIp(request) {
  const forwarded = String(
    request.headers?.["x-vercel-forwarded-for"] ||
      request.headers?.["x-forwarded-for"] ||
      request.headers?.["X-Forwarded-For"] ||
      ""
  ).trim();
  if (forwarded) return forwarded.split(",")[0].trim();
  return String(request.headers?.["x-real-ip"] || request.socket?.remoteAddress || "").trim() || "unknown";
}

// Best effort per warm instance. Same pattern as the Stud Agreement POST limiter.
function createPostLimiter() {
  const buckets = new Map();
  return (ip, now) => {
    for (const [key, bucket] of buckets) {
      if (bucket.expires > now) break;
      buckets.delete(key);
    }
    let bucket = buckets.get(ip);
    if (!bucket) {
      if (buckets.size >= 4096) buckets.delete(buckets.keys().next().value);
      bucket = { count: 0, expires: now + 10 * 60 * 1000 };
      buckets.set(ip, bucket);
    }
    bucket.count += 1;
    return bucket.count > 5 ? Math.ceil((bucket.expires - now) / 1000) : 0;
  };
}

function createWelcomeDedupe() {
  const seen = new Map();
  return {
    has(email, now) {
      for (const [key, expires] of seen) {
        if (expires > now) break;
        seen.delete(key);
      }
      const normalized = String(email || "").trim().toLowerCase();
      return Boolean(normalized && seen.get(normalized) > now);
    },
    remember(email, now) {
      const normalized = String(email || "").trim().toLowerCase();
      if (!normalized) return;
      if (seen.size >= 4096) seen.delete(seen.keys().next().value);
      seen.set(normalized, now + 24 * 60 * 60 * 1000);
    },
    forget(email) {
      const normalized = String(email || "").trim().toLowerCase();
      if (normalized) seen.delete(normalized);
    }
  };
}

export function createFormsHandler(dependencies = {}) {
  const sendWelcome = dependencies.sendPuppyAlertWelcomeEmail || sendPuppyAlertWelcomeEmail;
  const limitWelcome = createPostLimiter();
  const welcomedEmails = createWelcomeDedupe();

  async function maybeSendPuppyAlertWelcome(payload, request, sheetResult) {
    if (payload.formType !== "newsletter") return;
    if (sheetResult?.duplicate) return;

    const now = Date.now();
    if (limitWelcome(clientIp(request), now)) return;
    if (welcomedEmails.has(payload.email, now)) return;

    welcomedEmails.remember(payload.email, now);
    try {
      const result = await sendWelcome({ to: payload.email });
      if (result?.skipped) welcomedEmails.forget(payload.email);
    } catch {
      welcomedEmails.forget(payload.email);
      console.error("Puppy Alert welcome email failed.", {
        formType: payload.formType,
        submissionId: payload.submissionId
      });
    }
  }

  return async function handler(request, response) {
  if (request.method !== "POST") {
    response.setHeader("Allow", "POST");
    return response.status(405).json({ message: "Method not allowed." });
  }

  let body;

  try {
    body = typeof request.body === "object" ? request.body : JSON.parse(request.body || "{}");
  } catch {
    return response.status(400).json({ message: "Invalid form payload." });
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return response.status(400).json({ message: "Invalid form payload." });
  }

  if (clean(body.companyWebsite)) {
    return response.status(200).json({ message: "Thank you. We received your submission." });
  }

  const formType = clean(body.formType);

  if (!allowedForms.has(formType)) {
    return response.status(400).json({ message: "Unknown form type." });
  }

  // Match the signed receiver's ID bound. Never mint a new ID on an application retry.
  const application = formType === "application";
  if (application && (!clean(body.submissionId) || clean(body.submissionId).length > 180)) {
    return response.status(400).json({ message: "We couldn’t verify this application. Please call or text us for help." });
  }

  const routing = formType === "contact" && clean(body.inquiryType) === "Available puppy"
    ? { leadType: "Puppy Buyer Inquiry", leadLabel: "Puppy buyer inquiry", routingBucket: "Puppy inquiries", replyPriority: "High", nextStep: "Confirm current puppy availability and follow up with the family." }
    : routingFor(formType);
  const payload = {
    submittedAt: new Date().toISOString(),
    submissionId: clean(body.submissionId) || createSubmissionId(),
    formType,
    leadType: routing.leadType,
    leadLabel: routing.leadLabel,
    routingBucket: routing.routingBucket,
    replyPriority: routing.replyPriority,
    recommendedNextStep: routing.nextStep,
    formTitle: clean(body.formTitle),
    page: clean(body.page),
    currentUrl: attributionPage(body.currentUrl),
    landingPage: attributionPage(body.landingPage),
    referrer: attributionPage(body.referrer),
    utmSource: clean(body.utmSource),
    utmMedium: clean(body.utmMedium),
    utmCampaign: clean(body.utmCampaign),
    utmContent: clean(body.utmContent),
    utmTerm: clean(body.utmTerm),
    gclid: clean(body.gclid),
    fbclid: clean(body.fbclid),
    ttclid: clean(body.ttclid),
    gbraid: clean(body.gbraid),
    wbraid: clean(body.wbraid),
    firstLandingPage: attributionPage(body.firstLandingPage),
    firstReferrer: attributionPage(body.firstReferrer),
    firstUtmSource: clean(body.firstUtmSource),
    firstUtmMedium: clean(body.firstUtmMedium),
    firstUtmCampaign: clean(body.firstUtmCampaign),
    firstUtmContent: clean(body.firstUtmContent),
    firstUtmTerm: clean(body.firstUtmTerm),
    firstGclid: clean(body.firstGclid),
    firstFbclid: clean(body.firstFbclid),
    firstTtclid: clean(body.firstTtclid),
    firstCapturedAt: clean(body.firstCapturedAt),
    firstGbraid: clean(body.firstGbraid),
    firstWbraid: clean(body.firstWbraid),
    lastLandingPage: attributionPage(body.lastLandingPage),
    lastReferrer: attributionPage(body.lastReferrer),
    lastUtmSource: clean(body.lastUtmSource),
    lastUtmMedium: clean(body.lastUtmMedium),
    lastUtmCampaign: clean(body.lastUtmCampaign),
    lastUtmContent: clean(body.lastUtmContent),
    lastUtmTerm: clean(body.lastUtmTerm),
    lastGclid: clean(body.lastGclid),
    lastFbclid: clean(body.lastFbclid),
    lastTtclid: clean(body.lastTtclid),
    lastCapturedAt: clean(body.lastCapturedAt),
    lastGbraid: clean(body.lastGbraid),
    lastWbraid: clean(body.lastWbraid),
    userAgent: clean(body.userAgent),
    source: clean(body.source),
    name: clean(body.name),
    email: clean(body.email),
    phone: clean(body.phone),
    preferredContactMethod: clean(body.preferredContactMethod),
    inquiryType: clean(body.inquiryType),
    programName: clean(body.programName),
    preferredStud: clean(body.preferredStud),
    serviceType: clean(body.serviceType),
    cycleTiming: clean(body.cycleTiming),
    femaleDogName: clean(body.femaleDogName),
    femaleDogBreed: clean(body.femaleDogBreed),
    brucellosisStatus: clean(body.brucellosisStatus),
    studGoals: clean(body.studGoals),
    studPolicyAgreement: clean(body.studPolicyAgreement),
    preferredBreed: clean(body.preferredBreed),
    location: clean(body.location),
    guardianType: clean(body.guardianType),
    guardianDistance: clean(body.guardianDistance),
    housing: clean(body.housing),
    fencedYard: clean(body.fencedYard),
    childrenInHome: clean(body.childrenInHome),
    otherPets: clean(body.otherPets),
    dogExperience: clean(body.dogExperience),
    genderPreference: clean(body.genderPreference),
    sizePreference: clean(body.sizePreference),
    timing: clean(body.timing),
    specificInterest: clean(body.specificInterest),
    breedSlug: clean(body.breedSlug),
    litterSlug: clean(body.litterSlug),
    puppySlug: clean(body.puppySlug),
    homeDescription: clean(body.homeDescription),
    puppyFitNotes: clean(body.puppyFitNotes),
    pickupOrDelivery: clean(body.pickupOrDelivery),
    processAgreement: clean(body.processAgreement),
    hearAbout: clean(body.hearAbout),
    guardianReason: clean(body.guardianReason),
    phoneCallTiming: clean(body.phoneCallTiming),
    guardianAgreement: clean(body.guardianAgreement),
    signature: clean(body.signature),
    message: clean(body.message)
  };

  const firstTouch = sanitizeLeadTouch(body.attribution?.firstTouch);
  const lastTouch = sanitizeLeadTouch(body.attribution?.lastTouch);
  if (firstTouch || lastTouch) payload.attribution = { firstTouch, lastTouch };

  const validationMessage = validatePayload(payload);
  if (validationMessage) {
    return response.status(400).json({ message: validationMessage });
  }

  payload.leadSummary = compactLeadSummary(payload);

  try {
    let sheetDelivery;

    try {
      sheetDelivery = { status: "fulfilled", value: await appendSheet(payload) };
    } catch (error) {
      if (error?.code === "SUBMISSION_ID_CONFLICT") {
        return response.status(400).json({
          message: application
            ? "This application’s details have changed. Please call or text us before submitting again."
            : "This submission ID was already used for different form details. Please refresh and try again."
        });
      }

      sheetDelivery = { status: "rejected", reason: error };
    }

    const sheetResult = sheetDelivery.status === "fulfilled" ? sheetDelivery.value : { skipped: true };
    const sheetDelivered = sheetDelivery.status === "fulfilled" && !sheetResult.skipped;

    const [crmDelivery] = await Promise.allSettled([sendLeadEventToCrm(payload, body)]);
    let emailDelivery = { status: "fulfilled", value: { skipped: true } };

    if (!sheetDelivered || sheetResult.notificationFailed) {
      // A bridge or mail error can arrive after delivery. Another provider
      // cannot deduplicate that notification. Hold ambiguous sends for review.
      if (application && (sheetDelivery.status === "rejected" || sheetResult.notificationFailed)) {
        console.error("Application notification needs review.", { submissionId: payload.submissionId });
      } else {
        [emailDelivery] = await Promise.allSettled([sendEmail(payload)]);
      }
    }

    const emailResult = emailDelivery.status === "fulfilled" ? emailDelivery.value : { skipped: true };
    const emailDelivered = emailDelivery.status === "fulfilled" && !emailResult.skipped;

    if (emailDelivery.status === "rejected") {
      console.error("Form email delivery failed.", {
        error: emailDelivery.reason?.message || String(emailDelivery.reason),
        formType: payload.formType,
        submissionId: payload.submissionId
      });
    }

    if (sheetDelivery.status === "rejected") {
      console.error("Form sheet delivery failed.", {
        error: sheetDelivery.reason?.message || String(sheetDelivery.reason),
        formType: payload.formType,
        submissionId: payload.submissionId
      });
    }

    if (crmDelivery.status === "rejected") {
      console.error(application ? "Application receipt unconfirmed." : "Form CRM intake delivery failed safely; email and Sheets remain authoritative fallbacks.", {
        formType: payload.formType
      });
    }

    if (application) {
      if (crmDelivery.status === "rejected" && crmDelivery.reason?.status === 409) {
        return response.status(409).json({
          message: "We couldn’t match this application to the original. Please call or text us before submitting again."
        });
      }
      if (crmDelivery.status !== "fulfilled" || !crmDelivery.value.linked || !(emailDelivered || sheetDelivered)) {
        return response.status(503).json({
          message: "We couldn’t confirm your application. Keep this page open and retry with the same answers. If that doesn’t work, please call or text us."
        });
      }
    }

    if (emailDelivered || sheetDelivered) {
      await maybeSendPuppyAlertWelcome(payload, request, sheetResult);
      return response.status(200).json({
        message: "Thank you. We received your submission.",
        formType: payload.formType,
        leadType: payload.leadType,
        routingBucket: payload.routingBucket,
        submissionId: payload.submissionId
      });
    }

    if (emailDelivery.status === "rejected" || sheetDelivery.status === "rejected" || crmDelivery.status === "rejected") {
      return response.status(502).json({
        message: "Unable to submit right now. Please call or text us, and we can help."
      });
    }

    if (emailResult.skipped && sheetResult.skipped && process.env.VERCEL_ENV === "production") {
      return response.status(500).json({ message: "Form delivery is not configured yet." });
    }

    await maybeSendPuppyAlertWelcome(payload, request, sheetResult);
    return response.status(200).json({
      message:
        emailResult.skipped && sheetResult.skipped
          ? "Preview submission received. Configure production form credentials before launch."
          : "Thank you. We received your submission.",
      formType: payload.formType,
      leadType: payload.leadType,
      routingBucket: payload.routingBucket,
      submissionId: payload.submissionId
    });
  } catch (error) {
    console.error("Unexpected form delivery failure.", {
      error: error?.message || String(error),
      formType: payload.formType,
      submissionId: payload.submissionId
    });
    return response.status(502).json({
      message: "Unable to submit right now. Please call or text us, and we can help."
    });
  }
  };
}

export default createFormsHandler();
