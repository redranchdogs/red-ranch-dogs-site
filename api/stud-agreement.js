import { randomUUID } from "node:crypto";
import { waitUntil } from "@vercel/functions";
import { saveStudAgreementPdf } from "../lib/stud-agreement-drive.js";
import { buildSignedStudAgreementPdf } from "../lib/stud-agreement-pdf.js";
import { sendSignedStudAgreementEmail, studAgreementEmailConfigured } from "../lib/stud-agreement-email.js";
import {
  chicagoDateParts,
  chicagoTimestamp,
  containsForbiddenDash,
  isStudAgreementEmail,
  STUD_OWNER_EMAIL
} from "../src/studAgreementContract.js";

const MAX_SIGNATURE_BYTES = 400000;

function clean(value, maxLength = 240) {
  if (value === null || value === undefined) return "";
  return String(value).trim().replace(/\s+/g, " ").slice(0, maxLength);
}

// Best effort per warm instance. Expirations stay ordered by insertion time.
// Cold starts, other instances and eviction at capacity reset the allowance.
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

function smtpAccepted(info, address) {
  const matches = (entry) => typeof entry === "string" && entry.trim().toLowerCase() === address;
  return Array.isArray(info?.accepted) && info.accepted.some(matches)
    && !info.rejected?.some(matches) && !info.pending?.some(matches);
}

function emailMessage({ client, owner }) {
  if (client && owner) return "The email server accepted both copies of the signed PDF.";
  const advice = "Download the signed PDF and contact Red Ranch Dogs. Please do not sign again.";
  if (client) return `The email server accepted your copy, but we could not confirm the Red Ranch Dogs copy. ${advice}`;
  if (owner) return `The email server accepted the Red Ranch Dogs copy, but we could not confirm your copy. ${advice}`;
  return `We could not confirm either email copy. ${advice}`;
}

function phoneDigits(value) {
  return String(value || "").replace(/\D/g, "");
}

function clientIp(request) {
  const forwarded = clean(request.headers?.["x-vercel-forwarded-for"] || request.headers?.["x-forwarded-for"] || request.headers?.["X-Forwarded-For"], 200);
  if (forwarded) return forwarded.split(",")[0].trim();
  return clean(request.headers?.["x-real-ip"] || request.socket?.remoteAddress, 80) || "unknown";
}

function decodeSignaturePng(dataUrl) {
  const match = String(dataUrl || "").match(/^data:image\/png;base64,([A-Za-z0-9+/=]+)$/);
  if (!match) return null;
  const bytes = Buffer.from(match[1], "base64");
  if (!bytes.length || bytes.length > MAX_SIGNATURE_BYTES) return null;
  if (bytes.subarray(0, 8).toString("hex") !== "89504e470d0a1a0a") return null;
  return bytes;
}

function validate(body) {
  if (clean(body.companyWebsite)) return { honeypot: true };
  const studName = clean(body.studName, 80);
  const damOwnerName = clean(body.damOwnerName, 120);
  const programName = clean(body.programName, 120);
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const phone = clean(body.phone, 40);
  const damName = clean(body.damName, 80);
  const signatureMode = clean(body.signatureMode, 12);
  const typedSignature = clean(body.typedSignature, 120);
  const agreed = body.agreed === true || body.agreed === "true" || body.agreed === "on";

  if (!studName) return { error: "Enter the Stud Dog name." };
  if (!damOwnerName) return { error: "Enter the Dam Owner full name." };
  if (!isStudAgreementEmail(email)) return { error: "Enter one valid email address." };
  if (phoneDigits(phone).length < 7) return { error: "Enter a valid phone number." };
  if (!damName) return { error: "Enter the Dam's name." };
  if (!agreed) return { error: "Confirm that you have read and agree to the Red Ranch Dogs Stud Agreement." };
  if (signatureMode !== "draw" && signatureMode !== "type") return { error: "Choose Draw or Type for the signature." };

  if (signatureMode === "type" && !typedSignature) {
    return { error: "Type your signature before signing." };
  }
  const pngBytes = decodeSignaturePng(body.signatureImage);
  if (!pngBytes) {
    return { error: signatureMode === "draw" ? "Draw your signature before signing." : "Type your signature before signing." };
  }

  const fields = { studName, damOwnerName, programName, email, phone, damName };
  if (Object.values(fields).some((value) => containsForbiddenDash(value)) || containsForbiddenDash(typedSignature)) {
    return { error: "Please remove special dash characters from the form fields." };
  }

  return {
    fields,
    signature: {
      mode: signatureMode,
      typedName: typedSignature,
      pngBytes
    }
  };
}

function safeFilePart(value) {
  return clean(value, 40).replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "") || "agreement";
}

export function createStudAgreementHandler(dependencies = {}) {
  const limitPost = createPostLimiter();
  const savePdf = dependencies.savePdf || saveStudAgreementPdf;
  const schedule = dependencies.waitUntil || waitUntil;
  const buildPdf = dependencies.buildPdf || buildSignedStudAgreementPdf;
  const sendEmail = dependencies.sendEmail || sendSignedStudAgreementEmail;
  const emailConfigured = dependencies.emailConfigured || studAgreementEmailConfigured;
  const nowFn = dependencies.now || (() => new Date());
  const idFn = dependencies.createId || (() => randomUUID());

  return async function handler(request, response) {
    if (request.method !== "POST") {
      response.setHeader("Allow", "POST");
      return response.status(405).json({ message: "Method not allowed." });
    }

    const now = nowFn();
    const ipAddress = clientIp(request);
    const retryAfter = limitPost(ipAddress, now.getTime());
    if (retryAfter) {
      response.setHeader("Retry-After", String(retryAfter));
      return response.status(429).json({ message: "Too many attempts. Please wait a few minutes before trying again." });
    }

    let body;
    try {
      body = typeof request.body === "object" ? request.body : JSON.parse(request.body || "{}");
    } catch {
      return response.status(400).json({ message: "Invalid agreement payload." });
    }
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return response.status(400).json({ message: "Invalid agreement payload." });
    }

    const parsed = validate(body);
    if (parsed.honeypot) {
      return response.status(200).json({ message: "Thank you. We received your submission." });
    }
    if (parsed.error) {
      return response.status(400).json({ message: parsed.error });
    }

    if (!emailConfigured()) {
      return response.status(500).json({
        message: "Stud agreement email is not configured. The signed PDF was not sent."
      });
    }

    const chicago = chicagoDateParts(now);
    const agreementId = idFn();
    const fields = {
      ...parsed.fields,
      date: chicago.longDate
    };
    const audit = {
      agreementId,
      signedAtCt: chicagoTimestamp(now),
      signedAtUtc: now.toISOString(),
      signerEmail: fields.email,
      ipAddress,
      userAgent: clean(request.headers?.["user-agent"] || request.headers?.["User-Agent"], 300) || "unknown"
    };

    let pdfBytes;
    try {
      pdfBytes = await buildPdf({ fields, signature: parsed.signature, audit });
    } catch {
      console.error("Stud agreement PDF generation failed.", { agreementId });
      return response.status(500).json({ message: "Unable to generate the signed PDF. Please call or text us." });
    }

    // Schedule independently of SMTP. Neither a failed upload nor a missing
    // platform lifecycle hook should prevent the signer receiving their PDF.
    const pdfBase64 = Buffer.from(pdfBytes).toString("base64");
    const archive = Promise.resolve()
      .then(() => savePdf({ agreementId, pdfBase64 }))
      .catch(() => console.error("Stud agreement Drive save unconfirmed.", { agreementId }));
    try {
      schedule(archive);
    } catch {
      console.error("Stud agreement background scheduling failed.", { agreementId });
    }

    const fileName = `Red-Ranch-Dogs-Stud-Agreement-${safeFilePart(fields.studName)}-${safeFilePart(fields.damName)}.pdf`;
    const subject = `Signed Stud Agreement: ${fields.studName} x ${fields.damName} (${fields.damOwnerName})`;
    const text = [
      "A Red Ranch Dogs stud agreement was signed.",
      "",
      `Agreement ID: ${agreementId}`,
      `Signed: ${audit.signedAtCt}`,
      `Stud Dog: ${fields.studName}`,
      `Dam: ${fields.damName}`,
      `Dam Owner: ${fields.damOwnerName}`,
      fields.programName ? `Program: ${fields.programName}` : "",
      `Email: ${fields.email}`,
      `Phone: ${fields.phone}`,
      "",
      "The signed PDF is attached."
    ].filter(Boolean).join("\n");

    let delivery = { client: false, owner: false };
    try {
      const info = await sendEmail({
        to: [STUD_OWNER_EMAIL, fields.email],
        subject,
        text,
        pdfBytes,
        fileName,
        replyTo: fields.email
      });
      delivery = {
        client: smtpAccepted(info, fields.email),
        owner: smtpAccepted(info, STUD_OWNER_EMAIL)
      };
    } catch {
      // SMTP exceptions can include addresses and credentials. Log only the outcome below.
    }
    const complete = delivery.client && delivery.owner;
    if (!complete) {
      console.error("Stud agreement email acceptance incomplete.", { agreementId, delivery });
    }

    response.setHeader("Cache-Control", "no-store");
    return response.status(complete ? 200 : 502).json({
      message: emailMessage(delivery),
      delivery,
      agreementId,
      signedAtCt: audit.signedAtCt,
      signedAtUtc: audit.signedAtUtc,
      studName: fields.studName,
      damName: fields.damName,
      damOwnerName: fields.damOwnerName,
      signerEmail: fields.email,
      fileName,
      pdfBase64
    });
  };
}

export default createStudAgreementHandler();
