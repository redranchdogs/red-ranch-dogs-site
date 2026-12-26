import { createHmac, timingSafeEqual } from "node:crypto";
import { waitUntil } from "@vercel/functions";
import { sendAlert } from "../lib/send-alert.js";

const inboxLink = "https://business.facebook.com/latest/inbox/all?asset_id=102979444886196";
const defaultPageId = "102979444886196";
export const META_GRAPH_API_VERSION = "v23.0";
const graphTimeoutMs = 1500;
const maxSeenEventIds = 500;
const maxMessageLength = 2000;
const seenEventIds = new Map();

export function resetMetaWebhookState() {
  seenEventIds.clear();
}

function textResponse(status, body, extraHeaders = {}) {
  return new globalThis.Response(body, {
    status,
    headers: {
      "Cache-Control": "no-store",
      "Content-Type": "text/plain; charset=utf-8",
      ...extraHeaders
    }
  });
}

function logMeta(eventType, ids = {}, level = "info") {
  const entry = {
    source: "meta-webhook",
    eventType: String(eventType)
  };

  for (const key of ["mid", "commentId", "senderId", "postId"]) {
    if (ids[key]) entry[key] = String(ids[key]).slice(0, 200);
  }

  const line = JSON.stringify(entry);
  if (level === "error") console.error(line);
  else console.info(line);
}

function tokensMatch(provided, expected) {
  if (!expected) return false;
  const left = createHmac("sha256", "rrd-meta-verify").update(String(provided)).digest();
  const right = createHmac("sha256", "rrd-meta-verify").update(String(expected)).digest();
  return timingSafeEqual(left, right);
}

function signaturesMatch(rawBody, header, secret) {
  if (!secret || typeof header !== "string" || !header.startsWith("sha256=")) return false;
  const receivedHex = header.slice("sha256=".length);
  if (!/^[0-9a-f]{64}$/i.test(receivedHex)) return false;
  const expectedHex = createHmac("sha256", secret).update(rawBody).digest("hex");
  return timingSafeEqual(globalThis.Buffer.from(receivedHex, "hex"), globalThis.Buffer.from(expectedHex, "hex"));
}

function pageId() {
  return process.env.META_PAGE_ID || defaultPageId;
}

function isOwnAccount(senderId, entryId) {
  if (!senderId) return false;
  const sender = String(senderId);
  return [pageId(), process.env.IG_BUSINESS_ID, entryId].filter(Boolean).map(String).includes(sender);
}

function actorId(actor) {
  if (!actor || actor.id === undefined || actor.id === null || actor.id === "") return "";
  return String(actor.id);
}

function graphId(value) {
  const id = String(value || "");
  return /^[A-Za-z0-9._:-]{1,200}$/.test(id) ? id : "";
}

function httpsUrl(value) {
  if (typeof value !== "string" || !value) return "";
  try {
    const url = new globalThis.URL(value);
    return url.protocol === "https:" ? url.toString() : "";
  } catch {
    return "";
  }
}

function clip(value) {
  const text = String(value || "").replaceAll("\u0000", "").trim();
  return text.length <= maxMessageLength ? text : text.slice(0, maxMessageLength);
}

function sanitizeHeader(value) {
  const cleaned = String(value || "Unknown").replaceAll(/[\r\n]+/g, " ").replaceAll(/\s+/g, " ").trim().slice(0, 120);
  return cleaned || "Unknown";
}

function toDate(value) {
  if (value === undefined || value === null || value === "") return null;
  if (typeof value === "string" && !/^\d+$/.test(value)) {
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return null;
  return new Date(numeric < 1e12 ? numeric * 1000 : numeric);
}

function formatDenver(value) {
  const date = toDate(value);
  if (!date) return "Unknown";
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Denver",
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short"
  }).format(date);
}

function messageSummary(message, postback) {
  const text = typeof message?.text === "string" ? message.text : "";
  const attachmentTypes = Array.isArray(message?.attachments)
    ? message.attachments.map((item) => (typeof item?.type === "string" ? item.type : "")).filter(Boolean)
    : [];

  if (!attachmentTypes.length && Array.isArray(message?.attachments) && message.attachments.length) {
    attachmentTypes.push("attachment");
  }

  if (text && attachmentTypes.length) return `${text} (${attachmentTypes.join(", ")})`;
  if (text) return text;
  if (attachmentTypes.length) return attachmentTypes.join(", ");
  if (message?.sticker_id) return "sticker";
  if (postback) return postback.title || postback.payload || "";
  return "";
}

function claimEventId(id) {
  if (!id) return true;
  if (seenEventIds.has(id)) return false;
  seenEventIds.set(id, Date.now());
  while (seenEventIds.size > maxSeenEventIds) {
    seenEventIds.delete(seenEventIds.keys().next().value);
  }
  return true;
}

function messagingEvents(object, entry) {
  const events = [];
  const entryId = entry?.id ? String(entry.id) : "";
  const platform = object === "instagram" ? "Instagram" : "Facebook";

  for (const item of entry?.messaging || []) {
    if (!item || typeof item !== "object") continue;
    const senderId = actorId(item.sender);

    if (item.read) {
      logMeta("ignored_read", { senderId });
      continue;
    }
    if (item.delivery) {
      logMeta("ignored_delivery", { senderId });
      continue;
    }
    if (item.reaction) {
      logMeta("ignored_reaction", { mid: item.reaction.mid || "", senderId });
      continue;
    }

    const message = item.message;
    const postback = item.postback;
    if (!message && !postback) continue;

    const mid = message?.mid || postback?.mid || "";
    if (message?.is_echo === true) {
      logMeta("ignored_echo", { mid, senderId });
      continue;
    }
    if (isOwnAccount(senderId, entryId)) {
      logMeta("ignored_own_sender", { mid, senderId });
      continue;
    }

    const postbackOnly = Boolean(postback && !message);
    events.push({
      eventType: postbackOnly
        ? (object === "instagram" ? "instagram_postback" : "page_postback")
        : (object === "instagram" ? "instagram_message" : "page_message"),
      platform,
      dedupeId: mid ? `m:${mid}` : `p:${senderId}:${item.timestamp || ""}`,
      mid: mid ? String(mid) : "",
      commentId: "",
      postId: "",
      senderId,
      senderName: "",
      lookupFields: object === "instagram" ? "username,name" : "name",
      time: item.timestamp,
      message: clip(messageSummary(message, postback)),
      link: inboxLink,
      permalinkIds: []
    });
  }

  return events;
}

function changeEvents(object, entry) {
  const events = [];
  const entryId = entry?.id ? String(entry.id) : "";

  for (const change of entry?.changes || []) {
    if (!change || typeof change !== "object") continue;

    if (object === "page" && change.field === "feed") {
      const value = change.value || {};
      const senderId = actorId(value.from) || (value.sender_id ? String(value.sender_id) : "");
      const commentId = value.comment_id ? String(value.comment_id) : "";

      if (value.item === "reaction") {
        logMeta("ignored_reaction", { commentId, postId: value.post_id || "", senderId });
        continue;
      }
      if (value.item !== "comment" || value.verb !== "add") continue;
      if (isOwnAccount(senderId, entryId)) {
        logMeta("ignored_own_sender", { commentId, senderId });
        continue;
      }

      const permalink = httpsUrl(value.permalink_url) || httpsUrl(value.post?.permalink_url);
      const postId = value.post_id || value.post?.id || "";
      events.push({
        eventType: "page_comment",
        platform: "Facebook Comment",
        dedupeId: commentId ? `c:${commentId}` : "",
        mid: "",
        commentId,
        postId: postId ? String(postId) : "",
        mediaId: "",
        senderId,
        senderName: value.from?.name || value.sender_name || "",
        lookupFields: "",
        time: value.created_time || entry.time,
        message: clip(typeof value.message === "string" ? value.message : ""),
        link: permalink,
        permalinkIds: permalink ? [] : [commentId, postId].filter(Boolean)
      });
      continue;
    }

    if (object === "instagram" && change.field === "comments") {
      const value = change.value || {};
      const senderId = actorId(value.from);
      const commentId = value.id || value.comment_id ? String(value.id || value.comment_id) : "";

      if (isOwnAccount(senderId, entryId)) {
        logMeta("ignored_own_sender", { commentId, senderId });
        continue;
      }

      const senderName = value.from?.name || value.from?.username || "";
      const mediaId = value.media?.id ? String(value.media.id) : "";
      const permalink = httpsUrl(value.permalink_url);
      events.push({
        eventType: "instagram_comment",
        platform: "Instagram Comment",
        dedupeId: commentId ? `c:${commentId}` : "",
        mid: "",
        commentId,
        postId: "",
        mediaId,
        senderId,
        senderName,
        lookupFields: senderName ? "" : "username,name",
        time: value.created_time || entry.time,
        message: clip(typeof value.text === "string" ? value.text : (typeof value.message === "string" ? value.message : "")),
        link: permalink,
        permalinkIds: permalink ? [] : [commentId, mediaId].filter(Boolean)
      });
    }
  }

  return events;
}

function collectInboundEvents(payload) {
  const payloads = Array.isArray(payload) ? payload : [payload];
  const events = [];

  for (const item of payloads) {
    if (!item || (item.object !== "page" && item.object !== "instagram")) continue;
    for (const entry of item.entry || []) {
      events.push(...messagingEvents(item.object, entry));
      events.push(...changeEvents(item.object, entry));
    }
  }

  return events;
}

async function fetchJson(url, fetchImpl) {
  const controller = new globalThis.AbortController();
  const timeoutId = globalThis.setTimeout(() => controller.abort(), graphTimeoutMs);

  try {
    const response = await fetchImpl(url, {
      redirect: "error",
      signal: controller.signal
    });
    if (!response?.ok) return null;
    return await response.json();
  } catch {
    return null;
  } finally {
    globalThis.clearTimeout(timeoutId);
  }
}

function graphUrl(id, fields) {
  const url = new globalThis.URL(`https://graph.facebook.com/${META_GRAPH_API_VERSION}/${encodeURIComponent(id)}`);
  url.searchParams.set("fields", fields);
  url.searchParams.set("access_token", process.env.META_PAGE_ACCESS_TOKEN || "");
  return url;
}

async function lookupSenderName(senderId, fields, fetchImpl) {
  const id = graphId(senderId);
  if (!id || !process.env.META_PAGE_ACCESS_TOKEN || !fields) return "";
  const data = await fetchJson(graphUrl(id, fields), fetchImpl);
  return data?.name || data?.username || "";
}

async function lookupPermalink(event, fetchImpl) {
  if (!process.env.META_PAGE_ACCESS_TOKEN) return "";
  for (const candidate of event.permalinkIds || []) {
    const id = graphId(candidate);
    if (!id) continue;
    const data = await fetchJson(graphUrl(id, "permalink_url,permalink"), fetchImpl);
    const link = httpsUrl(data?.permalink_url) || httpsUrl(data?.permalink);
    if (link) return link;
  }
  return "";
}

async function deliverEvent(event, deps) {
  let senderName = event.senderName;
  if (!senderName && event.lookupFields) {
    senderName = await lookupSenderName(event.senderId, event.lookupFields, deps.fetch);
  }
  if (!senderName) senderName = event.senderId || "Unknown";

  const link = event.link || (await lookupPermalink(event, deps.fetch)) || inboxLink;
  const safeSender = sanitizeHeader(senderName);
  logMeta(event.eventType, {
    mid: event.mid,
    commentId: event.commentId,
    senderId: event.senderId,
    postId: event.postId
  });

  const alertLines = [
    `Platform: ${event.platform}`,
    `Sender: ${safeSender}`
  ];
  if (event.senderId) alertLines.push(`Sender ID: ${sanitizeHeader(event.senderId)}`);
  if (event.commentId) alertLines.push(`Comment ID: ${sanitizeHeader(event.commentId)}`);
  alertLines.push(
    `Time: ${formatDenver(event.time)}`,
    `Message: ${event.message || ""}`,
    `Link: ${link}`
  );

  await deps.sendAlert({
    subject: `[RRD-DM] ${event.platform} ${safeSender}`,
    text: alertLines.join("\n")
  });
}

async function dispatchEvents(events, deps) {
  const pending = [];

  for (const event of events) {
    if (!claimEventId(event.dedupeId)) {
      logMeta("duplicate", {
        mid: event.mid,
        commentId: event.commentId,
        senderId: event.senderId
      });
      continue;
    }
    pending.push(event);
  }

  await Promise.all(pending.map(async (event) => {
    try {
      await deliverEvent(event, deps);
    } catch {
      if (event.dedupeId) seenEventIds.delete(event.dedupeId);
      logMeta("alert_failed", {
        mid: event.mid,
        commentId: event.commentId,
        senderId: event.senderId
      }, "error");
    }
  }));
}

function resolveDependencies(dependencies) {
  const provided = dependencies && typeof dependencies === "object" ? dependencies : {};
  return {
    sendAlert: typeof provided.sendAlert === "function" ? provided.sendAlert : sendAlert,
    fetch: typeof provided.fetch === "function" ? provided.fetch : globalThis.fetch,
    awaitDelivery: typeof provided.awaitDelivery === "boolean" ? provided.awaitDelivery : process.env.VERCEL !== "1",
    waitUntil: typeof provided.waitUntil === "function" ? provided.waitUntil : waitUntil
  };
}

export async function GET(request) {
  let params;
  try {
    params = new globalThis.URL(request.url).searchParams;
  } catch {
    logMeta("verify_rejected");
    return textResponse(403, "Forbidden");
  }

  const mode = params.get("hub.mode") || "";
  const token = params.get("hub.verify_token") || "";
  const challenge = params.get("hub.challenge") ?? "";

  if (mode === "subscribe" && tokensMatch(token, process.env.META_VERIFY_TOKEN || "")) {
    return textResponse(200, challenge);
  }

  logMeta("verify_rejected");
  return textResponse(403, "Forbidden");
}

export async function POST(request, dependencies) {
  const deps = resolveDependencies(dependencies);
  let rawBody = "";

  try {
    rawBody = await request.text();
  } catch {
    logMeta("body_unreadable", {}, "error");
    return textResponse(400, "Bad Request");
  }

  const signatureHeader = request.headers?.get?.("x-hub-signature-256") || "";
  if (!signaturesMatch(rawBody, signatureHeader, process.env.META_APP_SECRET || "")) {
    logMeta("signature_rejected");
    return textResponse(401, "Unauthorized");
  }

  let payload;
  try {
    payload = rawBody ? JSON.parse(rawBody) : {};
  } catch {
    logMeta("invalid_json", {}, "error");
    return textResponse(400, "Bad Request");
  }

  const delivery = dispatchEvents(collectInboundEvents(payload), deps);
  const requestContext = globalThis[Symbol.for("@vercel/request-context")]?.get?.();

  if (!deps.awaitDelivery && typeof requestContext?.waitUntil === "function") {
    try {
      deps.waitUntil(delivery);
      return textResponse(200, "ok");
    } catch {
      await delivery;
      return textResponse(200, "ok");
    }
  }

  await delivery;
  return textResponse(200, "ok");
}
