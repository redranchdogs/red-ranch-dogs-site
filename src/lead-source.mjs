export const LEAD_SOURCE_LABELS = Object.freeze({
  google_ads: "Google Ads",
  google_organic: "Google organic",
  instagram: "Instagram",
  facebook: "Facebook",
  tiktok: "TikTok",
  youtube: "YouTube",
  other_organic_or_referral: "Other organic or referral",
  direct: "Direct",
  unknown: "Unknown"
});

export const LEAD_SOURCES = Object.freeze(Object.keys(LEAD_SOURCE_LABELS));

export const CAMPAIGN_FIELDS = Object.freeze([
  "utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term",
  "gclid", "gbraid", "wbraid", "fbclid", "ttclid"
]);

function clean(value) {
  return typeof value === "string" ? value.trim().slice(0, 512) : "";
}

export function attributionPage(value) {
  try {
    const url = new globalThis.URL(clean(value));
    return ["http:", "https:"].includes(url.protocol)
      ? `${url.origin}${url.pathname}`.slice(0, 512)
      : "";
  } catch {
    return "";
  }
}

export function sanitizeLeadTouch(value) {
  const touch = {};
  for (const field of CAMPAIGN_FIELDS) {
    const text = clean(value?.[field]);
    if (text) touch[field] = text;
  }
  const referrer = attributionPage(value?.referrer);
  const landingPage = attributionPage(value?.landing_page);
  const capturedAt = clean(value?.captured_at);
  if (referrer) touch.referrer = referrer;
  if (landingPage) touch.landing_page = landingPage;
  if (capturedAt && Number.isFinite(Date.parse(capturedAt))) touch.captured_at = capturedAt;
  return Object.keys(touch).length ? touch : null;
}

function within(host, domain) {
  return host === domain || host.endsWith(`.${domain}`);
}

function channel(value) {
  const token = clean(value).toLowerCase().replace(/\.$/, "");
  if (["google", "googleadwords", "googleads", "google_ads", "google ads", "adwords"].includes(token)
      || /(?:^|\.)google\.(?:com|[a-z]{2}|(?:co|com)\.[a-z]{2})$/.test(token)) return "google";
  if (["instagram", "ig"].includes(token) || within(token, "instagram.com")) return "instagram";
  if (["facebook", "fb", "meta"].includes(token) || within(token, "facebook.com") || within(token, "fb.com")) return "facebook";
  if (token === "tiktok" || within(token, "tiktok.com")) return "tiktok";
  if (["youtube", "yt"].includes(token) || within(token, "youtube.com") || within(token, "youtu.be")) return "youtube";
  return "";
}

export function normalizeLeadSource(rawTouch) {
  const touch = sanitizeLeadTouch(rawTouch);
  if (!touch) return "unknown";

  const source = (touch.utm_source || "").toLowerCase();
  const medium = (touch.utm_medium || "").toLowerCase();
  const referrerHost = touch.referrer ? new globalThis.URL(touch.referrer).hostname : "";
  const landingHost = touch.landing_page ? new globalThis.URL(touch.landing_page).hostname : "";
  const externalHost = referrerHost && referrerHost !== landingHost
    && !within(referrerHost, "redranchdogs.com") ? referrerHost : "";
  const sourceChannel = channel(source);
  const referrerChannel = channel(externalHost);
  const isPaid = /^(cpc|ppc|cpm|sem|paid(?:[\s_-](?:search|social))?|display|retargeting)$/.test(medium);
  const isGoogleAd = ["googleadwords", "googleads", "google_ads", "google ads", "adwords"].includes(source);

  if (touch.gclid || touch.gbraid || touch.wbraid || isGoogleAd
      || (isPaid && (sourceChannel === "google" || (!sourceChannel && referrerChannel === "google")))) return "google_ads";
  if (touch.ttclid) return "tiktok";
  if (sourceChannel) return sourceChannel === "google" ? "google_organic" : sourceChannel;
  if (touch.fbclid) return referrerChannel === "instagram" ? "instagram" : "facebook";
  if (referrerChannel) return referrerChannel === "google" ? "google_organic" : referrerChannel;
  if (isPaid) return "unknown";
  if (externalHost || /^(organic|referral|social)$/.test(medium)) return "other_organic_or_referral";
  if (["direct", "(direct)"].includes(source)) return "direct";
  if (["unknown", "(not set)"].includes(source) || ["unknown", "(not set)"].includes(medium)) return "unknown";
  if (source || (medium && !["none", "(none)", "direct"].includes(medium))) return "other_organic_or_referral";
  if (touch.utm_campaign || touch.utm_content || touch.utm_term) return "unknown";
  return touch.landing_page || touch.captured_at ? "direct" : "unknown";
}
