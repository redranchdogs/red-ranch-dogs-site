import nodemailer from "nodemailer";
import { deliveryFees, seller } from "../src/data/puppyPolicy.js";

export const PUPPY_ALERT_OWNER_EMAIL = "adam@redranchdogs.com";
export const AVAILABLE_PUPPIES_URL = "https://www.redranchdogs.com/puppies/available";
export const UPCOMING_LITTERS_URL = "https://www.redranchdogs.com/puppies/upcoming-litters";

export function puppyAlertWelcomeConfigured() {
  return Boolean(process.env.SMTP_USER && process.env.SMTP_PASS);
}

export function buildPuppyAlertWelcomeEmail({ to } = {}) {
  const recipient = String(to || "").trim();
  return {
    to: recipient,
    subject: "You're on the Puppy Alerts list",
    text: [
      "Hi,",
      "",
      "You're on the Puppy Alerts list. I'll let you know when new litters arrive or puppies become available.",
      "",
      `Available puppies and upcoming litters: ${AVAILABLE_PUPPIES_URL} and ${UPCOMING_LITTERS_URL}`,
      "",
      "Puppy Alerts are separate from our breed waitlists. Here’s how deposits, puppy picks and the two-year window work.",
      "https://www.redranchdogs.com/process/application-and-waitlist",
      "",
      seller,
      deliveryFees,
      "",
      "Just hit reply with the breed, size, or timeframe you have in mind.",
      "",
      "Adam Dietlein",
      "Red Ranch Dogs"
    ].join("\n")
  };
}

export async function sendPuppyAlertWelcomeEmail({ to } = {}, dependencies = {}) {
  if (!puppyAlertWelcomeConfigured()) {
    return { skipped: true };
  }

  const host = process.env.SMTP_HOST || "smtp.gmail.com";
  const port = Number(process.env.SMTP_PORT || 465);
  const user = process.env.SMTP_USER || "";
  const pass = process.env.SMTP_PASS || "";
  const senderAddress = process.env.ALERT_FROM || user;
  const welcome = buildPuppyAlertWelcomeEmail({ to });

  if (!host || !Number.isFinite(port) || !user || !pass || !senderAddress || !welcome.to || !welcome.subject || !welcome.text) {
    return { skipped: true };
  }

  const createTransport = dependencies.createTransport || nodemailer.createTransport;
  const transporter = createTransport({
    host,
    port,
    secure: port === 465,
    auth: { user, pass },
    connectionTimeout: 4000,
    greetingTimeout: 4000,
    socketTimeout: 4000
  });

  await transporter.sendMail({
    from: `Adam Dietlein <${senderAddress}>`,
    to: welcome.to,
    replyTo: PUPPY_ALERT_OWNER_EMAIL,
    subject: welcome.subject,
    text: welcome.text
  });

  return { skipped: false };
}
