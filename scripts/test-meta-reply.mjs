import assert from "node:assert/strict";
import { after, before, beforeEach, test } from "node:test";
import { GET, POST } from "../api/meta-reply.js";

const replySecret = "test-reply-secret";
const pageToken = "test-page-token";
const pageId = "102979444886196";
const graphVersion = "v23.0";
const envKeys = [
  "META_REPLY_SECRET",
  "META_PAGE_ACCESS_TOKEN",
  "META_PAGE_ID",
  "META_GRAPH_API_VERSION"
];

const savedEnv = new Map();

function applyFakeEnv() {
  process.env.META_REPLY_SECRET = replySecret;
  process.env.META_PAGE_ACCESS_TOKEN = pageToken;
  process.env.META_PAGE_ID = pageId;
  process.env.META_GRAPH_API_VERSION = graphVersion;
}

function jsonResponse(body, status = 200) {
  return new globalThis.Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" }
  });
}

function authHeaders(token = replySecret) {
  return token === null ? {} : { authorization: `Bearer ${token}` };
}

async function readJson(response) {
  return {
    status: response.status,
    body: await response.json(),
    contentType: response.headers.get("content-type")
  };
}

async function getConversation(query, { token = replySecret, fetchImpl } = {}) {
  const fetches = [];
  const url = new globalThis.URL("https://www.redranchdogs.com/api/meta-reply");
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined) url.searchParams.set(key, value);
  }

  const response = await GET(new globalThis.Request(url, {
    method: "GET",
    headers: authHeaders(token)
  }), {
    fetch: fetchImpl || (async (requestUrl, init) => {
      fetches.push({ url: new globalThis.URL(String(requestUrl)), init });
      return jsonResponse({ data: [] });
    })
  });

  return { ...(await readJson(response)), fetches };
}

async function postReply(payload, { token = replySecret, fetchImpl, rawBody } = {}) {
  const fetches = [];
  const response = await POST(new globalThis.Request("https://www.redranchdogs.com/api/meta-reply", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...authHeaders(token)
    },
    body: rawBody === undefined ? JSON.stringify(payload) : rawBody
  }), {
    fetch: fetchImpl || (async (requestUrl, init) => {
      fetches.push({ url: new globalThis.URL(String(requestUrl)), init });
      return jsonResponse({ id: "unused" });
    })
  });

  return { ...(await readJson(response)), fetches };
}

before(() => {
  envKeys.forEach((key) => savedEnv.set(key, process.env[key]));
});

beforeEach(() => {
  applyFakeEnv();
});

after(() => {
  envKeys.forEach((key) => {
    const value = savedEnv.get(key);
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  });
});

test("GET and POST return 503 when META_REPLY_SECRET or META_PAGE_ACCESS_TOKEN is missing", async () => {
  delete process.env.META_REPLY_SECRET;
  const missingSecret = await getConversation({ platform: "facebook", senderId: "PSID_1" });
  assert.equal(missingSecret.status, 503);
  assert.equal(missingSecret.body.ok, false);

  applyFakeEnv();
  delete process.env.META_PAGE_ACCESS_TOKEN;
  const missingToken = await postReply({
    platform: "facebook",
    recipientId: "PSID_1",
    text: "Hello"
  });
  assert.equal(missingToken.status, 503);
  assert.equal(missingToken.body.ok, false);
});

test("GET and POST return 401 when the bearer token is missing or invalid", async () => {
  const missing = await getConversation({ platform: "facebook", senderId: "PSID_1" }, { token: null });
  assert.equal(missing.status, 401);
  assert.equal(missing.body.ok, false);

  const invalid = await postReply({
    platform: "facebook",
    recipientId: "PSID_1",
    text: "Hello"
  }, { token: "wrong-secret" });
  assert.equal(invalid.status, 401);
  assert.equal(invalid.body.ok, false);
  assert.equal(invalid.fetches.length, 0);
});

test("GET rejects a missing or unsafe platform, senderId, or limit", async () => {
  const missingPlatform = await getConversation({ senderId: "PSID_1" });
  assert.equal(missingPlatform.status, 400);

  const badPlatform = await getConversation({ platform: "tiktok", senderId: "PSID_1" });
  assert.equal(badPlatform.status, 400);

  const badSender = await getConversation({ platform: "facebook", senderId: "bad id" });
  assert.equal(badSender.status, 400);

  const badLimit = await getConversation({ platform: "facebook", senderId: "PSID_1", limit: "0" });
  assert.equal(badLimit.status, 400);
});

test("GET looks up a Facebook conversation and returns recent messages", async () => {
  const result = await getConversation({
    platform: "facebook",
    senderId: "PSID_1"
  }, {
    fetchImpl: async (requestUrl) => {
      const url = new globalThis.URL(String(requestUrl));
      if (url.pathname === `/${graphVersion}/${pageId}/conversations`) {
        assert.equal(url.searchParams.get("platform"), "messenger");
        assert.equal(url.searchParams.get("user_id"), "PSID_1");
        assert.equal(url.searchParams.get("access_token"), pageToken);
        return jsonResponse({ data: [{ id: "t_conv_1" }] });
      }
      if (url.pathname === `/${graphVersion}/t_conv_1`) {
        assert.match(url.searchParams.get("fields") || "", /messages/);
        return jsonResponse({
          id: "t_conv_1",
          messages: {
            data: [
              {
                id: "m_page_1",
                created_time: "2026-12-04T12:05:00+0000",
                from: { id: pageId, name: "Red Ranch Dogs" },
                message: "Thanks for writing"
              },
              {
                id: "m_user_1",
                created_time: "2026-12-04T12:00:00+0000",
                from: { id: "PSID_1", name: "Casey Tester" },
                message: "Do you have puppies?"
              }
            ]
          }
        });
      }
      throw new Error(`unexpected url ${url.pathname}`);
    }
  });

  assert.equal(result.status, 200);
  assert.equal(result.body.ok, true);
  assert.equal(result.body.platform, "facebook");
  assert.equal(result.body.senderId, "PSID_1");
  assert.equal(result.body.conversationId, "t_conv_1");
  assert.equal(result.body.messages.length, 2);
  assert.equal(result.body.messages[0].id, "m_page_1");
  assert.equal(result.body.messages[0].text, "Thanks for writing");
  assert.equal(result.body.messages[0].fromPage, true);
  assert.equal(result.body.messages[1].fromId, "PSID_1");
  assert.equal(result.body.messages[1].fromPage, false);
  assert.equal(result.contentType, "application/json; charset=utf-8");
});

test("GET looks up an Instagram conversation with the default limit of 10", async () => {
  const seen = [];
  const result = await getConversation({
    platform: "instagram",
    senderId: "IGSID_1"
  }, {
    fetchImpl: async (requestUrl) => {
      const url = new globalThis.URL(String(requestUrl));
      seen.push(url);
      if (url.pathname.endsWith("/conversations")) {
        assert.equal(url.searchParams.get("platform"), "instagram");
        assert.equal(url.searchParams.get("user_id"), "IGSID_1");
        return jsonResponse({ data: [{ id: "t_ig_1" }] });
      }
      return jsonResponse({
        id: "t_ig_1",
        messages: { data: [{ id: "m_ig_1", from: { id: "IGSID_1" }, message: "Hi" }] }
      });
    }
  });

  assert.equal(result.status, 200);
  assert.equal(result.body.ok, true);
  assert.equal(result.body.messages.length, 1);
  const conversationCall = seen.find((url) => url.pathname.endsWith("/t_ig_1"));
  assert.ok(conversationCall);
  assert.match(conversationCall.searchParams.get("fields") || "", /limit\(10\)|messages\.limit\(10\)/);
});

test("GET returns an empty history when Meta has no conversation for that sender", async () => {
  const result = await getConversation({
    platform: "facebook",
    senderId: "PSID_missing"
  }, {
    fetchImpl: async () => jsonResponse({ data: [] })
  });

  assert.equal(result.status, 200);
  assert.equal(result.body.ok, true);
  assert.equal(result.body.conversationId, null);
  assert.deepEqual(result.body.messages, []);
});

test("GET passes through a Meta Graph API error", async () => {
  const result = await getConversation({
    platform: "instagram",
    senderId: "IGSID_1"
  }, {
    fetchImpl: async () => jsonResponse({
      error: { message: "Invalid OAuth access token.", type: "OAuthException", code: 190 }
    }, 401)
  });

  assert.equal(result.status, 401);
  assert.equal(result.body.ok, false);
  assert.equal(typeof result.body.error, "string");
  assert.equal(result.body.metaError.code, 190);
});

test("POST rejects invalid JSON, empty text, unsafe ids, and unknown platforms", async () => {
  const invalidJson = await postReply({}, { rawBody: "{nope" });
  assert.equal(invalidJson.status, 400);

  const emptyText = await postReply({
    platform: "facebook",
    recipientId: "PSID_1",
    text: "   "
  });
  assert.equal(emptyText.status, 400);

  const tooLong = await postReply({
    platform: "facebook",
    recipientId: "PSID_1",
    text: "x".repeat(2001)
  });
  assert.equal(tooLong.status, 400);

  const badRecipient = await postReply({
    platform: "instagram",
    recipientId: "bad id",
    text: "Hello"
  });
  assert.equal(badRecipient.status, 400);

  const badComment = await postReply({
    platform: "instagram_comment",
    commentId: "comment/1",
    text: "Hello"
  });
  assert.equal(badComment.status, 400);

  const unknown = await postReply({
    platform: "sms",
    recipientId: "PSID_1",
    text: "Hello"
  });
  assert.equal(unknown.status, 400);
});

test("POST sends an Instagram DM through the Page messages edge", async () => {
  const result = await postReply({
    platform: "instagram",
    recipientId: "IGSID_1",
    text: "We have cavapoos available."
  }, {
    fetchImpl: async (requestUrl, init) => {
      const url = new globalThis.URL(String(requestUrl));
      assert.equal(url.pathname, `/${graphVersion}/${pageId}/messages`);
      assert.equal(init.method, "POST");
      const payload = JSON.parse(init.body);
      assert.equal(payload.messaging_type, "RESPONSE");
      assert.deepEqual(payload.recipient, { id: "IGSID_1" });
      assert.deepEqual(payload.message, { text: "We have cavapoos available." });
      return jsonResponse({ recipient_id: "IGSID_1", message_id: "mid.ig.reply.1" });
    }
  });

  assert.equal(result.status, 200);
  assert.equal(result.body.ok, true);
  assert.equal(result.body.id, "mid.ig.reply.1");
  assert.equal(result.body.recipientId, "IGSID_1");
});

test("POST sends a Facebook DM through the Page messages edge", async () => {
  const result = await postReply({
    platform: "facebook",
    recipientId: "PSID_1",
    text: "Happy to help."
  }, {
    fetchImpl: async (requestUrl, init) => {
      const url = new globalThis.URL(String(requestUrl));
      assert.equal(url.pathname, `/${graphVersion}/${pageId}/messages`);
      const payload = JSON.parse(init.body);
      assert.equal(payload.messaging_type, "RESPONSE");
      assert.deepEqual(payload.recipient, { id: "PSID_1" });
      assert.deepEqual(payload.message, { text: "Happy to help." });
      return jsonResponse({ recipient_id: "PSID_1", message_id: "mid.page.reply.1" });
    }
  });

  assert.equal(result.status, 200);
  assert.equal(result.body.ok, true);
  assert.equal(result.body.id, "mid.page.reply.1");
});

test("POST replies to an Instagram comment", async () => {
  const result = await postReply({
    platform: "instagram_comment",
    commentId: "ig-comment-1",
    text: "Thank you!"
  }, {
    fetchImpl: async (requestUrl, init) => {
      const url = new globalThis.URL(String(requestUrl));
      assert.equal(url.pathname, `/${graphVersion}/ig-comment-1/replies`);
      assert.equal(init.method, "POST");
      const payload = JSON.parse(init.body);
      assert.equal(payload.message, "Thank you!");
      return jsonResponse({ id: "ig-reply-1" });
    }
  });

  assert.equal(result.status, 200);
  assert.equal(result.body.ok, true);
  assert.equal(result.body.id, "ig-reply-1");
  assert.equal(result.body.commentId, "ig-comment-1");
});

test("POST replies to a Facebook comment", async () => {
  const result = await postReply({
    platform: "facebook_comment",
    commentId: "comment-1",
    text: "Colors vary by litter."
  }, {
    fetchImpl: async (requestUrl, init) => {
      const url = new globalThis.URL(String(requestUrl));
      assert.equal(url.pathname, `/${graphVersion}/comment-1/comments`);
      const payload = JSON.parse(init.body);
      assert.equal(payload.message, "Colors vary by litter.");
      return jsonResponse({ id: "fb-reply-1" });
    }
  });

  assert.equal(result.status, 200);
  assert.equal(result.body.ok, true);
  assert.equal(result.body.id, "fb-reply-1");
});

test("POST passes through a Meta Graph API send error", async () => {
  const result = await postReply({
    platform: "facebook",
    recipientId: "PSID_1",
    text: "Hello"
  }, {
    fetchImpl: async () => jsonResponse({
      error: { message: "This message is sent outside of allowed window.", code: 10, error_subcode: 2018278 }
    }, 400)
  });

  assert.equal(result.status, 400);
  assert.equal(result.body.ok, false);
  assert.equal(typeof result.body.error, "string");
  assert.equal(result.body.metaError.code, 10);
});

test("POST uses the default Page id when META_PAGE_ID is unset", async () => {
  delete process.env.META_PAGE_ID;
  const result = await postReply({
    platform: "facebook",
    recipientId: "PSID_1",
    text: "Hello"
  }, {
    fetchImpl: async (requestUrl) => {
      const url = new globalThis.URL(String(requestUrl));
      assert.equal(url.pathname, `/${graphVersion}/102979444886196/messages`);
      return jsonResponse({ recipient_id: "PSID_1", message_id: "mid.default.1" });
    }
  });

  assert.equal(result.status, 200);
  assert.equal(result.body.id, "mid.default.1");
});
