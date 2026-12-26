import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import fs from "node:fs";
import { after, before, beforeEach, test } from "node:test";
import { fileURLToPath } from "node:url";
import { GET, META_GRAPH_API_VERSION, POST, resetMetaWebhookState } from "../api/meta-webhook.js";
import { sendAlert } from "../lib/send-alert.js";

const appSecret = "test-app-secret";
const verifyToken = "test-verify-token";
const pageToken = "test-page-token";
const smtpPass = "test-smtp-pass";
const pageId = "102979444886196";
const igBusinessId = "17841400000000000";
const inboxLink = "https://business.facebook.com/latest/inbox/all?asset_id=102979444886196";
const timestampMs = Date.parse("2026-12-04T12:00:00.000Z");
const envKeys = [
  "META_VERIFY_TOKEN",
  "META_APP_SECRET",
  "META_PAGE_ACCESS_TOKEN",
  "META_PAGE_ID",
  "IG_BUSINESS_ID",
  "ALERT_TO",
  "ALERT_FROM",
  "SMTP_HOST",
  "SMTP_PORT",
  "SMTP_USER",
  "SMTP_PASS",
  "VERCEL"
];

const savedEnv = new Map();
let logs = [];
const originalInfo = console.info;
const originalError = console.error;

function denverTime(value = timestampMs) {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Denver",
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short"
  }).format(new Date(value));
}

function applyFakeEnv() {
  process.env.META_VERIFY_TOKEN = verifyToken;
  process.env.META_APP_SECRET = appSecret;
  process.env.META_PAGE_ACCESS_TOKEN = pageToken;
  process.env.META_PAGE_ID = pageId;
  process.env.IG_BUSINESS_ID = igBusinessId;
  process.env.SMTP_USER = "mailer@example.com";
  process.env.SMTP_PASS = smtpPass;
  delete process.env.ALERT_TO;
  delete process.env.ALERT_FROM;
  delete process.env.SMTP_HOST;
  delete process.env.SMTP_PORT;
  delete process.env.VERCEL;
}

function sign(rawBody, secret = appSecret) {
  return `sha256=${createHmac("sha256", secret).update(rawBody).digest("hex")}`;
}

function jsonResponse(body, status = 200) {
  return new globalThis.Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" }
  });
}

async function postJson(payload, { signature, fetchImpl, sendAlert: alertImpl } = {}) {
  const rawBody = JSON.stringify(payload);
  const alerts = [];
  const fetches = [];
  const response = await POST(new globalThis.Request("https://www.redranchdogs.com/api/meta-webhook", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-hub-signature-256": signature === undefined ? sign(rawBody) : signature
    },
    body: rawBody
  }), {
    awaitDelivery: true,
    sendAlert: alertImpl || (async (message) => {
      alerts.push(message);
    }),
    fetch: fetchImpl || (async (url) => {
      const parsed = new globalThis.URL(String(url));
      fetches.push(parsed);
      if (parsed.pathname.endsWith("/IGSID_1")) {
        return jsonResponse({ username: "neighbor.example", name: "Neighbor Example" });
      }
      if (parsed.pathname.endsWith("/ig-comment-1")) {
        return jsonResponse({ permalink_url: "https://www.instagram.com/p/TESTFIXTURE/" });
      }
      return jsonResponse({ name: "Casey Tester" });
    })
  });

  return {
    alerts,
    body: await response.text(),
    fetches,
    status: response.status
  };
}

function assertLogsOmit(secrets) {
  const joined = logs.join("\n");
  for (const secret of secrets) {
    assert.equal(joined.includes(secret), false, `log contained ${secret}`);
  }
}

before(() => {
  envKeys.forEach((key) => savedEnv.set(key, process.env[key]));
});

beforeEach(() => {
  resetMetaWebhookState();
  applyFakeEnv();
  logs = [];
  console.info = (message) => logs.push(String(message));
  console.error = (message) => logs.push(String(message));
});

after(() => {
  console.info = originalInfo;
  console.error = originalError;
  envKeys.forEach((key) => {
    const value = savedEnv.get(key);
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  });
});

test("GET handshake returns the challenge when the verify token matches", async () => {
  const challenge = "1234567890";
  const response = await GET(new globalThis.Request(
    `https://www.redranchdogs.com/api/meta-webhook?hub.mode=subscribe&hub.verify_token=${verifyToken}&hub.challenge=${challenge}`
  ));

  assert.equal(response.status, 200);
  assert.equal(response.headers.get("content-type"), "text/plain; charset=utf-8");
  assert.equal(await response.text(), challenge);
});

test("GET handshake is forbidden for a bad token, a bad mode, or a missing token", async () => {
  const badToken = await GET(new globalThis.Request(
    "https://www.redranchdogs.com/api/meta-webhook?hub.mode=subscribe&hub.verify_token=wrong-token&hub.challenge=999"
  ));
  assert.equal(badToken.status, 403);
  assert.equal(await badToken.text(), "Forbidden");

  const badMode = await GET(new globalThis.Request(
    `https://www.redranchdogs.com/api/meta-webhook?hub.mode=unsubscribe&hub.verify_token=${verifyToken}&hub.challenge=999`
  ));
  assert.equal(badMode.status, 403);

  delete process.env.META_VERIFY_TOKEN;
  const missing = await GET(new globalThis.Request(
    "https://www.redranchdogs.com/api/meta-webhook?hub.mode=subscribe&hub.verify_token=&hub.challenge=999"
  ));
  assert.equal(missing.status, 403);
});

test("POST accepts a valid signature and rejects an invalid one", async () => {
  const payload = { object: "page", entry: [] };
  const valid = await postJson(payload);
  assert.equal(valid.status, 200);
  assert.equal(valid.body, "ok");
  assert.equal(valid.alerts.length, 0);

  const rawBody = JSON.stringify(payload);
  const invalid = await postJson(payload, { signature: sign(rawBody, "wrong-secret") });
  assert.equal(invalid.status, 401);
  assert.equal(invalid.alerts.length, 0);
  assert.equal(invalid.fetches.length, 0);
  assertLogsOmit(["wrong-secret", appSecret]);
});

test("POST parses a Page message and looks the sender up by name", async () => {
  const text = "Hello from the test fixture";
  const result = await postJson({
    object: "page",
    entry: [{
      id: pageId,
      messaging: [{
        sender: { id: "PSID_1" },
        recipient: { id: pageId },
        timestamp: timestampMs,
        message: { mid: "mid.page.1", text }
      }]
    }]
  });

  assert.equal(result.status, 200);
  assert.equal(result.alerts.length, 1);
  assert.equal(result.alerts[0].subject, "[RRD-DM] Facebook Casey Tester");
  assert.match(result.alerts[0].text, /^Platform: Facebook\nSender: Casey Tester\nSender ID: PSID_1\nTime: /);
  assert.ok(result.alerts[0].text.includes("Sender ID: PSID_1"));
  assert.equal(result.alerts[0].text.includes("Comment ID:"), false);
  assert.ok(result.alerts[0].text.includes(denverTime()));
  assert.ok(result.alerts[0].text.includes("5:00 AM"));
  assert.ok(result.alerts[0].text.includes(`Message: ${text}`));
  assert.ok(result.alerts[0].text.includes(`Link: ${inboxLink}`));
  assert.equal(result.fetches.length, 1);
  assert.equal(result.fetches[0].pathname, `/${META_GRAPH_API_VERSION}/PSID_1`);
  assert.equal(result.fetches[0].searchParams.get("fields"), "name");
  assert.equal(result.fetches[0].searchParams.get("access_token"), pageToken);
  assert.ok(logs.some((line) => line.includes("\"eventType\":\"page_message\"") && line.includes("\"mid\":\"mid.page.1\"")));
  assertLogsOmit([text, pageToken, appSecret, verifyToken, smtpPass]);
});

test("POST parses a Page postback", async () => {
  const result = await postJson({
    object: "page",
    entry: [{
      id: pageId,
      messaging: [{
        sender: { id: "PSID_2" },
        recipient: { id: pageId },
        timestamp: timestampMs,
        postback: { title: "Available puppies", payload: "PUPPIES", mid: "mid.postback.1" }
      }]
    }]
  });

  assert.equal(result.alerts.length, 1);
  assert.equal(result.alerts[0].subject, "[RRD-DM] Facebook Casey Tester");
  assert.ok(result.alerts[0].text.includes("Platform: Facebook"));
  assert.ok(result.alerts[0].text.includes("Sender ID: PSID_2"));
  assert.equal(result.alerts[0].text.includes("Comment ID:"), false);
  assert.ok(result.alerts[0].text.includes("Message: Available puppies"));
  assert.ok(result.alerts[0].text.includes(`Link: ${inboxLink}`));
  assert.equal(result.fetches[0].searchParams.get("fields"), "name");
});

test("POST parses a Page feed comment and keeps the permalink", async () => {
  const permalink = "https://www.facebook.com/redranchdogs/posts/999";
  const result = await postJson({
    object: "page",
    entry: [{
      id: pageId,
      time: Math.floor(timestampMs / 1000),
      changes: [{
        field: "feed",
        value: {
          item: "comment",
          verb: "add",
          comment_id: "comment-1",
          post_id: `${pageId}_999`,
          created_time: Math.floor(timestampMs / 1000),
          message: "What colors are available?",
          from: { id: "user-9", name: "Riley Example" },
          post: { permalink_url: permalink }
        }
      }]
    }]
  });

  assert.equal(result.alerts.length, 1);
  assert.equal(result.alerts[0].subject, "[RRD-DM] Facebook Comment Riley Example");
  assert.ok(result.alerts[0].text.includes("Platform: Facebook Comment"));
  assert.ok(result.alerts[0].text.includes("Sender: Riley Example"));
  assert.ok(result.alerts[0].text.includes("Sender ID: user-9"));
  assert.ok(result.alerts[0].text.includes("Comment ID: comment-1"));
  assert.ok(result.alerts[0].text.includes("Message: What colors are available?"));
  assert.ok(result.alerts[0].text.includes(`Link: ${permalink}`));
  assert.equal(result.fetches.length, 0);
  assert.ok(logs.some((line) => line.includes("\"eventType\":\"page_comment\"") && line.includes("\"commentId\":\"comment-1\"")));
  assertLogsOmit(["What colors are available?"]);
});

test("POST parses an Instagram DM", async () => {
  const result = await postJson({
    object: "instagram",
    entry: [{
      id: igBusinessId,
      messaging: [{
        sender: { id: "IGSID_1" },
        recipient: { id: igBusinessId },
        timestamp: timestampMs,
        message: { mid: "mid.ig.1", text: "Do you have cavapoos?" }
      }]
    }]
  });

  assert.equal(result.alerts.length, 1);
  assert.equal(result.alerts[0].subject, "[RRD-DM] Instagram Neighbor Example");
  assert.ok(result.alerts[0].text.includes("Platform: Instagram"));
  assert.ok(result.alerts[0].text.includes("Sender: Neighbor Example"));
  assert.ok(result.alerts[0].text.includes("Sender ID: IGSID_1"));
  assert.equal(result.alerts[0].text.includes("Comment ID:"), false);
  assert.ok(result.alerts[0].text.includes("Message: Do you have cavapoos?"));
  assert.ok(result.alerts[0].text.includes(`Link: ${inboxLink}`));
  assert.equal(result.fetches[0].searchParams.get("fields"), "username,name");
});

test("POST parses an Instagram comment and fetches permalink_url", async () => {
  const result = await postJson({
    object: "instagram",
    entry: [{
      id: igBusinessId,
      time: Math.floor(timestampMs / 1000),
      changes: [{
        field: "comments",
        value: {
          id: "ig-comment-1",
          text: "Love this litter",
          from: { id: "ig-user-1", username: "neighbor.example" },
          media: { id: "media-1", media_product_type: "FEED" }
        }
      }]
    }]
  });

  assert.equal(result.alerts.length, 1);
  assert.equal(result.alerts[0].subject, "[RRD-DM] Instagram Comment neighbor.example");
  assert.ok(result.alerts[0].text.includes("Platform: Instagram Comment"));
  assert.ok(result.alerts[0].text.includes("Sender ID: ig-user-1"));
  assert.ok(result.alerts[0].text.includes("Comment ID: ig-comment-1"));
  assert.ok(result.alerts[0].text.includes("Message: Love this litter"));
  assert.ok(result.alerts[0].text.includes("Link: https://www.instagram.com/p/TESTFIXTURE/"));
  assert.equal(result.fetches.length, 1);
  assert.equal(result.fetches[0].pathname, `/${META_GRAPH_API_VERSION}/ig-comment-1`);
  assert.equal(result.fetches[0].searchParams.get("fields"), "permalink_url,permalink");
});

test("POST ignores message echoes", async () => {
  const text = "Thanks for writing";
  const result = await postJson({
    object: "page",
    entry: [{
      id: pageId,
      messaging: [{
        sender: { id: pageId },
        recipient: { id: "PSID_1" },
        timestamp: timestampMs,
        message: { mid: "mid.echo.1", text, is_echo: true }
      }]
    }]
  });

  assert.equal(result.status, 200);
  assert.equal(result.alerts.length, 0);
  assert.equal(result.fetches.length, 0);
  assert.ok(logs.some((line) => line.includes("\"eventType\":\"ignored_echo\"") && line.includes("\"mid\":\"mid.echo.1\"")));
  assertLogsOmit([text]);
});

test("POST ignores reads, deliveries, reactions, and our own sender", async () => {
  const result = await postJson([{
    object: "page",
    entry: [{
      id: pageId,
      messaging: [
        { sender: { id: "PSID_1" }, read: { watermark: timestampMs } },
        { sender: { id: "PSID_1" }, delivery: { mids: ["mid.delivered"], watermark: timestampMs } },
        { sender: { id: "PSID_1" }, reaction: { mid: "mid.reacted", action: "react", reaction: "like" } },
        {
          sender: { id: pageId },
          recipient: { id: "PSID_1" },
          timestamp: timestampMs,
          message: { mid: "mid.own.1", text: "Sent from the Page" }
        }
      ],
      changes: [{
        field: "feed",
        value: {
          item: "comment",
          verb: "add",
          comment_id: "own-comment",
          message: "Our own comment",
          from: { id: pageId, name: "Red Ranch Dogs" }
        }
      }, {
        field: "feed",
        value: {
          item: "reaction",
          verb: "add",
          reaction_type: "like",
          post_id: `${pageId}_1`,
          from: { id: "PSID_1", name: "Casey Tester" }
        }
      }]
    }]
  }, {
    object: "instagram",
    entry: [{
      id: igBusinessId,
      changes: [{
        field: "comments",
        value: {
          id: "own-ig-comment",
          text: "Our instagram reply",
          from: { id: igBusinessId, username: "redranchdogs" }
        }
      }]
    }]
  }]);

  assert.equal(result.alerts.length, 0);
  assert.ok(logs.some((line) => line.includes("ignored_read")));
  assert.ok(logs.some((line) => line.includes("ignored_delivery")));
  assert.ok(logs.some((line) => line.includes("ignored_reaction")));
  assert.ok(logs.some((line) => line.includes("ignored_own_sender")));
  assertLogsOmit(["Sent from the Page", "Our own comment", "Our instagram reply"]);
});

test("POST dedupes a repeated message id inside one warm process", async () => {
  const payload = {
    object: "page",
    entry: [{
      id: pageId,
      messaging: [{
        sender: { id: "PSID_1" },
        recipient: { id: pageId },
        timestamp: timestampMs,
        message: { mid: "mid.dupe.1", text: "First copy" }
      }]
    }]
  };

  const first = await postJson(payload);
  const second = await postJson(payload);
  assert.equal(first.alerts.length, 1);
  assert.equal(second.alerts.length, 0);
  assert.ok(logs.some((line) => line.includes("\"eventType\":\"duplicate\"") && line.includes("\"mid\":\"mid.dupe.1\"")));
});

test("a failed alert is retried on the next delivery of the same id", async () => {
  const payload = {
    object: "page",
    entry: [{
      id: pageId,
      messaging: [{
        sender: { id: "PSID_1" },
        recipient: { id: pageId },
        timestamp: timestampMs,
        message: { mid: "mid.retry.1", text: "Please retry" }
      }]
    }]
  };
  let calls = 0;
  const sent = [];
  const send = async (message) => {
    calls += 1;
    if (calls === 1) throw new Error("smtp unavailable");
    sent.push(message);
  };

  const first = await postJson(payload, { sendAlert: send });
  const second = await postJson(payload, { sendAlert: send });
  assert.equal(first.status, 200);
  assert.equal(second.status, 200);
  assert.equal(sent.length, 1);
  assert.equal(sent[0].subject, "[RRD-DM] Facebook Casey Tester");
  assert.ok(logs.some((line) => line.includes("\"eventType\":\"alert_failed\"")));
  assertLogsOmit(["smtp unavailable", "Please retry"]);
});

test("sendAlert uses SMTP defaults and does not require a caller to name the provider", async () => {
  const sent = [];
  await sendAlert({ subject: "[RRD-DM] Facebook Casey Tester", text: "Platform: Facebook" }, {
    createTransport(options) {
      assert.equal(options.host, "smtp.gmail.com");
      assert.equal(options.port, 465);
      assert.equal(options.secure, true);
      assert.equal(options.auth.user, "mailer@example.com");
      assert.equal(options.auth.pass, smtpPass);
      return {
        async sendMail(message) {
          sent.push(message);
        }
      };
    }
  });

  assert.equal(sent.length, 1);
  assert.equal(sent[0].from, "mailer@example.com");
  assert.equal(sent[0].to, "adam@redranchdogs.com");
  assert.equal(sent[0].subject, "[RRD-DM] Facebook Casey Tester");
});

test("the default Page id still filters our own Page when META_PAGE_ID is unset", async () => {
  delete process.env.META_PAGE_ID;
  const result = await postJson({
    object: "page",
    entry: [{
      id: "some-other-entry",
      messaging: [{
        sender: { id: pageId },
        recipient: { id: "PSID_1" },
        timestamp: timestampMs,
        message: { mid: "mid.default-page.1", text: "From the default page id" }
      }]
    }]
  });

  assert.equal(result.alerts.length, 0);
});

test("POST still emails when VERCEL is set but the platform waitUntil hook is absent", async () => {
  process.env.VERCEL = "1";
  const rawBody = JSON.stringify({
    object: "page",
    entry: [{
      id: pageId,
      messaging: [{
        sender: { id: "PSID_1" },
        recipient: { id: pageId },
        timestamp: timestampMs,
        message: { mid: "mid.vercel-fallback.1", text: "Still deliver this" }
      }]
    }]
  });
  const alerts = [];
  const response = await POST(new globalThis.Request("https://www.redranchdogs.com/api/meta-webhook", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-hub-signature-256": sign(rawBody)
    },
    body: rawBody
  }), {
    sendAlert: async (message) => {
      alerts.push(message);
    },
    fetch: async () => jsonResponse({ name: "Casey Tester" })
  });

  assert.equal(response.status, 200);
  assert.equal(alerts.length, 1);
  assert.equal(alerts[0].subject, "[RRD-DM] Facebook Casey Tester");
  assertLogsOmit(["Still deliver this"]);
});

test("vercel.json does not let the SPA rewrite swallow /api/*", () => {
  const vercelPath = fileURLToPath(new globalThis.URL("../vercel.json", import.meta.url));
  const config = JSON.parse(fs.readFileSync(vercelPath, "utf8"));
  const sources = config.rewrites.map((rewrite) => rewrite.source);
  const apiIndex = sources.indexOf("/api/(.*)");
  const spaIndex = sources.indexOf("/(.*)");

  assert.notEqual(apiIndex, -1);
  assert.equal(spaIndex, -1, "Unknown routes must return HTTP 404 instead of rewriting to index.html");
  assert.equal(config.rewrites[apiIndex].destination, "/api/$1");
});
