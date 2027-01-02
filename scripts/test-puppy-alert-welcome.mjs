import assert from "node:assert/strict";
import { createFormsHandler } from "../api/forms.js";
import {
  AVAILABLE_PUPPIES_URL,
  UPCOMING_LITTERS_URL,
  buildPuppyAlertWelcomeEmail,
  sendPuppyAlertWelcomeEmail
} from "../lib/puppy-alert-welcome.js";
import { createResponse } from "./handler-response.mjs";

const smtpUser = "adam@redranchdogs.com";
const smtpPass = "test-smtp-pass";

function newsletterPayload(overrides = {}) {
  return {
    email: "family@example.com",
    formTitle: "Puppy Alert Email",
    formType: "newsletter",
    page: "/",
    source: "puppy-alert-welcome-test",
    submissionId: `puppy-alert-${Date.now()}-${Math.random().toString(16).slice(2)}`,
    ...overrides
  };
}

async function post(handler, body, headers = {}) {
  return handler(
    {
      method: "POST",
      headers: {
        "x-forwarded-for": "203.0.113.40",
        ...headers
      },
      body
    },
    createResponse()
  );
}

function withSmtp(run) {
  const previous = {
    SMTP_PASS: process.env.SMTP_PASS,
    SMTP_USER: process.env.SMTP_USER,
    VERCEL_ENV: process.env.VERCEL_ENV
  };
  process.env.SMTP_USER = smtpUser;
  process.env.SMTP_PASS = smtpPass;
  process.env.VERCEL_ENV = "preview";
  return Promise.resolve()
    .then(run)
    .finally(() => {
      for (const [key, value] of Object.entries(previous)) {
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
      }
    });
}

const welcome = buildPuppyAlertWelcomeEmail({ to: "family@example.com" });
assert.equal(welcome.to, "family@example.com");
assert.match(welcome.subject, /Puppy Alerts/i);
assert.equal(welcome.text.includes("<"), false, "welcome email should stay plain text");
assert.match(welcome.text, /Puppy Alerts list/i);
assert.match(welcome.text, /when new litters arrive or puppies become available/i);
assert.match(welcome.text, new RegExp(AVAILABLE_PUPPIES_URL.replaceAll(".", "\\.")));
assert.match(welcome.text, new RegExp(UPCOMING_LITTERS_URL.replaceAll(".", "\\.")));
assert.match(welcome.text, /hit reply/i);
assert.match(welcome.text, /breed, size, or timeframe/i);
assert.match(welcome.text, /alerts are separate from our breed waitlists/i);
assert.match(welcome.text, /deposits.*two-year/i);
assert.match(welcome.text, /agreement is with Red Ranch Dogs LLC.*before you pay/);
assert.match(welcome.text, /Families always pay Red Ranch Dogs by Zelle \(adam@redranchdogs\.com\) for delivery and transport.*never count toward your puppy’s balance/);
assert.match(welcome.text, /^https:\/\/www\.redranchdogs\.com\/process\/application-and-waitlist$/m);
assert.doesNotMatch(welcome.text, /hear from me first|claim a .*spot/i);
assert.match(welcome.text, /Adam Dietlein/);
assert.match(welcome.text, /Red Ranch Dogs/);
assert.doesNotMatch(welcome.text, /Mabel|Bram|Whitley|apply for a puppy/i);

const welcomeLines = welcome.text
  .split("\n")
  .map((line) => line.trim())
  .filter(Boolean);
assert.ok(welcomeLines.length >= 4 && welcomeLines.length <= 10, "welcome email should stay short");

await withSmtp(async () => {
  const sent = [];
  await sendPuppyAlertWelcomeEmail(
    { to: "family@example.com" },
    {
      createTransport(options) {
        assert.equal(options.host, "smtp.gmail.com");
        assert.equal(options.port, 465);
        assert.equal(options.auth.user, smtpUser);
        assert.equal(options.auth.pass, smtpPass);
        return {
          async sendMail(message) {
            sent.push(message);
            return { accepted: [message.to] };
          }
        };
      }
    }
  );
  assert.equal(sent.length, 1);
  assert.equal(sent[0].to, "family@example.com");
  assert.match(String(sent[0].from), /Adam Dietlein/);
  assert.match(String(sent[0].from), /adam@redranchdogs\.com/);
  assert.equal(sent[0].replyTo, "adam@redranchdogs.com");
  assert.equal(sent[0].text, welcome.text);
  assert.equal(sent[0].html, undefined);
});

await withSmtp(async () => {
  const sent = [];
  const handler = createFormsHandler({
    sendPuppyAlertWelcomeEmail: async (message) => {
      sent.push(message);
      return { skipped: false };
    }
  });

  const result = await post(handler, newsletterPayload());
  assert.equal(result.statusCode, 200, "valid Puppy Alerts signup should succeed");
  assert.equal(sent.length, 1, "valid new Puppy Alerts signup should send one welcome email");
  assert.equal(sent[0].to, "family@example.com");
});

await withSmtp(async () => {
  const handler = createFormsHandler({
    sendPuppyAlertWelcomeEmail: async () => {
      throw new Error("smtp unavailable");
    }
  });

  const result = await post(handler, newsletterPayload({ email: "retry@example.com" }));
  assert.equal(result.statusCode, 200, "welcome email failure must not fail the Puppy Alerts signup");
  assert.match(result.body.message, /Thank you|Preview submission received/);
});

{
  const previousPass = process.env.SMTP_PASS;
  const previousUser = process.env.SMTP_USER;
  delete process.env.SMTP_PASS;
  delete process.env.SMTP_USER;
  process.env.VERCEL_ENV = "preview";

  const sent = [];
  const handler = createFormsHandler({
    sendPuppyAlertWelcomeEmail: async (message) => {
      sent.push(message);
      return sendPuppyAlertWelcomeEmail(message);
    }
  });
  const result = await post(handler, newsletterPayload({ email: "preview@example.com" }));
  assert.equal(result.statusCode, 200, "preview signup should succeed when SMTP is unset");
  assert.equal(sent.length, 1, "handler still attempts welcome delivery so the sender can skip safely");

  if (previousUser === undefined) delete process.env.SMTP_USER;
  else process.env.SMTP_USER = previousUser;
  if (previousPass === undefined) delete process.env.SMTP_PASS;
  else process.env.SMTP_PASS = previousPass;
}

await withSmtp(async () => {
  const sent = [];
  const handler = createFormsHandler({
    sendPuppyAlertWelcomeEmail: async (message) => {
      sent.push(message);
      return { skipped: false };
    }
  });

  const first = await post(handler, newsletterPayload({ email: "Same.Family@Example.com" }));
  const second = await post(handler, newsletterPayload({ email: "same.family@example.com" }));
  assert.equal(first.statusCode, 200);
  assert.equal(second.statusCode, 200, "duplicate Puppy Alerts signup should still succeed");
  assert.equal(sent.length, 1, "duplicate immediate welcome emails for the same address should be skipped");
});

await withSmtp(async () => {
  const sent = [];
  let releaseSend;
  const sendGate = new Promise((resolve) => {
    releaseSend = resolve;
  });
  const handler = createFormsHandler({
    sendPuppyAlertWelcomeEmail: async (message) => {
      sent.push(message);
      await sendGate;
      return { skipped: false };
    }
  });

  const first = post(handler, newsletterPayload({ email: "concurrent@example.com" }));
  const second = post(handler, newsletterPayload({ email: "Concurrent@Example.com" }));
  await Promise.resolve();
  await Promise.resolve();
  releaseSend();
  const [firstResult, secondResult] = await Promise.all([first, second]);
  assert.equal(firstResult.statusCode, 200);
  assert.equal(secondResult.statusCode, 200, "concurrent duplicate Puppy Alerts signups should still succeed");
  assert.equal(sent.length, 1, "concurrent signups for the same address should send only one welcome email");
});

await withSmtp(async () => {
  const sent = [];
  const handler = createFormsHandler({
    sendPuppyAlertWelcomeEmail: async (message) => {
      sent.push(message);
      return { skipped: false };
    }
  });

  const honeypot = await post(handler, newsletterPayload({ companyWebsite: "https://spam.example" }));
  assert.equal(honeypot.statusCode, 200);
  assert.equal(sent.length, 0, "honeypot submissions should not send a welcome email");

  const invalid = await post(handler, newsletterPayload({ email: "not-an-email" }));
  assert.equal(invalid.statusCode, 400);
  assert.equal(sent.length, 0, "invalid emails should not send a welcome email");

  const contact = await post(handler, {
    email: "family@example.com",
    formType: "contact",
    message: "Hello",
    name: "Family",
    submissionId: "contact-should-not-welcome"
  });
  assert.equal(contact.statusCode, 200);
  assert.equal(sent.length, 0, "non-newsletter forms should not send a Puppy Alerts welcome email");
});

await withSmtp(async () => {
  const sent = [];
  const handler = createFormsHandler({
    sendPuppyAlertWelcomeEmail: async (message) => {
      sent.push(message);
      return { skipped: false };
    }
  });

  for (let index = 0; index < 6; index += 1) {
    const result = await post(
      handler,
      newsletterPayload({ email: `rate-limit-${index}@example.com` }),
      { "x-forwarded-for": "198.51.100.20" }
    );
    assert.equal(result.statusCode, 200, "rate limiting welcome emails must not fail the signup");
  }

  assert.equal(sent.length, 5, "welcome emails should reuse the existing per-IP rate-limit pattern");
});

console.log("Puppy Alert welcome email tests passed.");
