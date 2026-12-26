import { createHmac, timingSafeEqual } from "node:crypto";

const defaultPageId = "102979444886196";
const defaultGraphApiVersion = "v23.0";
const graphTimeoutMs = 8000;
const defaultMessageLimit = 10;
const maxMessageLimit = 20;
const maxDmLength = 2000;
const maxCommentLength = 2200;
const dmPlatforms = new Set(["instagram", "facebook"]);
const commentPlatforms = new Set(["instagram_comment", "facebook_comment"]);

function jsonResponse(status, body) {
  return new globalThis.Response(JSON.stringify(body), {
    status,
    headers: {
      "Cache-Control": "no-store",
      "Content-Type": "application/json; charset=utf-8"
    }
  });
}

function fail(status, error, extra = {}) {
  return jsonResponse(status, { ok: false, error, ...extra });
}

function tokensMatch(provided, expected) {
  if (!expected) return false;
  const left = createHmac("sha256", "rrd-meta-reply").update(String(provided)).digest();
  const right = createHmac("sha256", "rrd-meta-reply").update(String(expected)).digest();
  return timingSafeEqual(left, right);
}

function bearerToken(request) {
  const header = request.headers?.get?.("authorization") || "";
  const match = /^Bearer\s+(\S+)$/i.exec(header.trim());
  return match ? match[1] : "";
}

function configured() {
  return Boolean(process.env.META_REPLY_SECRET && process.env.META_PAGE_ACCESS_TOKEN);
}

function authorize(request) {
  if (!configured()) {
    return fail(503, "Meta reply is not configured.");
  }
  if (!tokensMatch(bearerToken(request), process.env.META_REPLY_SECRET)) {
    return fail(401, "Unauthorized");
  }
  return null;
}

function pageId() {
  const configuredId = graphId(process.env.META_PAGE_ID);
  return configuredId || defaultPageId;
}

function graphApiVersion() {
  const version = String(process.env.META_GRAPH_API_VERSION || defaultGraphApiVersion);
  return /^v\d+\.\d+$/.test(version) ? version : defaultGraphApiVersion;
}

function graphId(value) {
  const id = String(value || "");
  return /^[A-Za-z0-9._:-]{1,200}$/.test(id) ? id : "";
}

function clipText(value) {
  if (typeof value !== "string") return "";
  return value.replaceAll("\u0000", "").trim();
}

function maxLengthFor(platform) {
  return commentPlatforms.has(platform) ? maxCommentLength : maxDmLength;
}

function parseLimit(value) {
  if (value === null || value === undefined || value === "") return defaultMessageLimit;
  if (!/^\d+$/.test(String(value))) return 0;
  const limit = Number(value);
  if (!Number.isInteger(limit) || limit < 1 || limit > maxMessageLimit) return 0;
  return limit;
}

function resolveDependencies(dependencies) {
  const provided = dependencies && typeof dependencies === "object" ? dependencies : {};
  return {
    fetch: typeof provided.fetch === "function" ? provided.fetch : globalThis.fetch
  };
}

function graphUrl(path) {
  const url = new globalThis.URL(`https://graph.facebook.com/${graphApiVersion()}/${path}`);
  url.searchParams.set("access_token", process.env.META_PAGE_ACCESS_TOKEN || "");
  return url;
}

async function graphRequest(path, { method = "GET", searchParams, body, fetchImpl }) {
  const url = graphUrl(path);
  if (searchParams) {
    for (const [key, value] of Object.entries(searchParams)) {
      url.searchParams.set(key, value);
    }
  }

  const controller = new globalThis.AbortController();
  const timeoutId = globalThis.setTimeout(() => controller.abort(), graphTimeoutMs);

  try {
    const response = await fetchImpl(url, {
      method,
      redirect: "error",
      signal: controller.signal,
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined
    });

    let payload = null;
    try {
      payload = await response.json();
    } catch {
      payload = null;
    }

    if (!response?.ok || payload?.error) {
      const status = response?.status >= 400 && response?.status <= 599 ? response.status : 502;
      return {
        ok: false,
        status,
        error: payload?.error?.message || "Meta Graph API request failed.",
        metaError: payload?.error || null
      };
    }

    return { ok: true, status: response.status, data: payload || {} };
  } catch {
    return {
      ok: false,
      status: 502,
      error: "Meta Graph API request failed.",
      metaError: null
    };
  } finally {
    globalThis.clearTimeout(timeoutId);
  }
}

function graphFailure(result) {
  return fail(result.status, result.error, { metaError: result.metaError });
}

function ownAccountIds() {
  return [pageId(), process.env.IG_BUSINESS_ID].filter(Boolean).map(String);
}

function mapMessage(item) {
  const fromId = item?.from?.id ? String(item.from.id) : "";
  return {
    id: item?.id ? String(item.id) : "",
    createdTime: item?.created_time || "",
    fromId,
    fromName: item?.from?.name || item?.from?.username || "",
    text: typeof item?.message === "string" ? item.message : "",
    fromPage: Boolean(fromId && ownAccountIds().includes(fromId))
  };
}

async function hydrateMessage(item, fetchImpl) {
  if (item?.from && typeof item.message === "string") return mapMessage(item);
  const id = graphId(item?.id);
  if (!id) return mapMessage(item);

  const detail = await graphRequest(encodeURIComponent(id), {
    searchParams: { fields: "id,created_time,from,to,message" },
    fetchImpl
  });
  if (!detail.ok) return mapMessage(item);
  return mapMessage(detail.data);
}

async function lookupConversation(platform, senderId, limit, fetchImpl) {
  const conversations = await graphRequest(`${encodeURIComponent(pageId())}/conversations`, {
    searchParams: {
      platform: platform === "instagram" ? "instagram" : "messenger",
      user_id: senderId
    },
    fetchImpl
  });
  if (!conversations.ok) return conversations;

  const conversationId = graphId(conversations.data?.data?.[0]?.id);
  if (!conversationId) {
    return {
      ok: true,
      data: {
        conversationId: null,
        messages: []
      }
    };
  }

  const thread = await graphRequest(encodeURIComponent(conversationId), {
    searchParams: {
      fields: `messages.limit(${limit}){id,created_time,from,message}`
    },
    fetchImpl
  });
  if (!thread.ok) return thread;

  const rawMessages = Array.isArray(thread.data?.messages?.data) ? thread.data.messages.data : [];
  const messages = [];
  for (const item of rawMessages.slice(0, limit)) {
    messages.push(await hydrateMessage(item, fetchImpl));
  }

  return {
    ok: true,
    data: {
      conversationId,
      messages
    }
  };
}

async function sendReply(platform, ids, text, fetchImpl) {
  if (dmPlatforms.has(platform)) {
    return graphRequest(`${encodeURIComponent(pageId())}/messages`, {
      method: "POST",
      body: {
        messaging_type: "RESPONSE",
        recipient: { id: ids.recipientId },
        message: { text }
      },
      fetchImpl
    });
  }

  if (platform === "instagram_comment") {
    return graphRequest(`${encodeURIComponent(ids.commentId)}/replies`, {
      method: "POST",
      body: { message: text },
      fetchImpl
    });
  }

  return graphRequest(`${encodeURIComponent(ids.commentId)}/comments`, {
    method: "POST",
    body: { message: text },
    fetchImpl
  });
}

export async function GET(request, dependencies) {
  const denied = authorize(request);
  if (denied) return denied;

  let params;
  try {
    params = new globalThis.URL(request.url).searchParams;
  } catch {
    return fail(400, "Invalid request URL.");
  }

  const platform = params.get("platform") || "";
  const senderId = graphId(params.get("senderId"));
  const limit = parseLimit(params.get("limit"));

  if (!dmPlatforms.has(platform)) return fail(400, "platform must be instagram or facebook.");
  if (!senderId) return fail(400, "senderId is missing or invalid.");
  if (!limit) return fail(400, "limit must be an integer from 1 to 20.");

  const deps = resolveDependencies(dependencies);
  const result = await lookupConversation(platform, senderId, limit, deps.fetch);
  if (!result.ok) return graphFailure(result);

  return jsonResponse(200, {
    ok: true,
    platform,
    senderId,
    conversationId: result.data.conversationId,
    messages: result.data.messages
  });
}

export async function POST(request, dependencies) {
  const denied = authorize(request);
  if (denied) return denied;

  let payload;
  try {
    payload = await request.json();
  } catch {
    return fail(400, "Request body must be JSON.");
  }

  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return fail(400, "Request body must be a JSON object.");
  }

  const platform = typeof payload.platform === "string" ? payload.platform : "";
  if (!dmPlatforms.has(platform) && !commentPlatforms.has(platform)) {
    return fail(400, "platform must be instagram, facebook, instagram_comment, or facebook_comment.");
  }

  const text = clipText(payload.text);
  if (!text) return fail(400, "text is required.");
  if (text.length > maxLengthFor(platform)) {
    return fail(400, `text must be ${maxLengthFor(platform)} characters or fewer.`);
  }

  const recipientId = graphId(payload.recipientId);
  const commentId = graphId(payload.commentId);

  if (dmPlatforms.has(platform) && !recipientId) {
    return fail(400, "recipientId is missing or invalid.");
  }
  if (commentPlatforms.has(platform) && !commentId) {
    return fail(400, "commentId is missing or invalid.");
  }

  const deps = resolveDependencies(dependencies);
  const result = await sendReply(platform, { recipientId, commentId }, text, deps.fetch);
  if (!result.ok) return graphFailure(result);

  if (dmPlatforms.has(platform)) {
    const id = result.data?.message_id || result.data?.id || "";
    return jsonResponse(200, {
      ok: true,
      id,
      recipientId: result.data?.recipient_id || recipientId,
      messageId: id
    });
  }

  return jsonResponse(200, {
    ok: true,
    id: result.data?.id || "",
    commentId
  });
}
