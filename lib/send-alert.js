import nodemailer from "nodemailer";

const defaultAlertTo = "adam@redranchdogs.com";

export async function sendAlert({ to, from, subject, text } = {}, dependencies = {}) {
  const host = process.env.SMTP_HOST || "smtp.gmail.com";
  const port = Number(process.env.SMTP_PORT || 465);
  const user = process.env.SMTP_USER || "";
  const pass = process.env.SMTP_PASS || "";
  const recipient = to || process.env.ALERT_TO || defaultAlertTo;
  const sender = from || process.env.ALERT_FROM || user;

  if (!host || !Number.isFinite(port) || !user || !pass || !recipient || !sender || !subject || !text) {
    throw new Error("Alert email is not configured.");
  }

  const createTransport = dependencies.createTransport || nodemailer.createTransport;
  const transporter = createTransport({
    host,
    port,
    secure: port === 465,
    auth: {
      user,
      pass
    },
    connectionTimeout: 4000,
    greetingTimeout: 4000,
    socketTimeout: 4000
  });

  await transporter.sendMail({
    from: sender,
    to: recipient,
    subject,
    text
  });
}
