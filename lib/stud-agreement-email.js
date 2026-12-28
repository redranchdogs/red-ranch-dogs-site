import nodemailer from "nodemailer";
import { STUD_OWNER_EMAIL } from "../src/studAgreementContract.js";

export function studAgreementEmailConfigured() {
  return Boolean(process.env.SMTP_USER && process.env.SMTP_PASS);
}

export async function sendSignedStudAgreementEmail({
  to,
  subject,
  text,
  pdfBytes,
  fileName,
  replyTo
} = {}, dependencies = {}) {
  const host = process.env.SMTP_HOST || "smtp.gmail.com";
  const port = Number(process.env.SMTP_PORT || 465);
  const user = process.env.SMTP_USER || "";
  const pass = process.env.SMTP_PASS || "";
  const sender = process.env.ALERT_FROM || user;
  const recipients = [...new Set((Array.isArray(to) ? to : [to]).map((value) => String(value || "").trim()).filter(Boolean))];

  if (!host || !Number.isFinite(port) || !user || !pass || !sender || !recipients.length || !subject || !text || !pdfBytes || !fileName) {
    throw new Error("Stud agreement email is not configured.");
  }

  const createTransport = dependencies.createTransport || nodemailer.createTransport;
  const transporter = createTransport({
    host,
    port,
    secure: port === 465,
    auth: { user, pass },
    connectionTimeout: 15000,
    greetingTimeout: 15000,
    socketTimeout: 20000
  });

  return transporter.sendMail({
    from: sender,
    to: recipients.join(", "),
    replyTo: replyTo || STUD_OWNER_EMAIL,
    subject,
    text,
    attachments: [
      {
        filename: fileName,
        content: pdfBytes,
        contentType: "application/pdf"
      }
    ]
  });
}
