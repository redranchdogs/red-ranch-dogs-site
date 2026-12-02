const storageKey = "rrdAttributionV2";
const lifetimeMs = 90 * 24 * 60 * 60 * 1000;
const queryKeys = {
  utm_source: "UtmSource", utm_medium: "UtmMedium", utm_campaign: "UtmCampaign",
  utm_content: "UtmContent", utm_term: "UtmTerm", fbclid: "Fbclid",
  gclid: "Gclid", gbraid: "Gbraid", wbraid: "Wbraid"
};
const fields = Object.values(queryKeys);
const clean = (value) => String(value || "").trim().slice(0, 512);
export const cleanTrackingValue = clean;

function externalReferrer(referrer, page) {
  try {
    return referrer && new globalThis.URL(referrer).host !== new globalThis.URL(page).host ? clean(referrer) : "";
  } catch { return ""; }
}

export function captureAttribution(previous, { url, referrer = "", now = new Date().toISOString() }) {
  const time = Date.parse(now);
  const old = previous && Date.parse(previous.expiresAt) > time ? previous : {};
  const page = clean(url);
  const params = new globalThis.URL(url).searchParams;
  const touch = {};
  for (const [query, name] of Object.entries(queryKeys)) touch[name] = clean(params.get(query));
  const outsideReferrer = externalReferrer(referrer, url);
  const hasCampaign = fields.some((name) => touch[name]);
  const next = { ...old, expiresAt: new Date(time + lifetimeMs).toISOString() };
  if (!old.firstCapturedAt) {
    next.firstCapturedAt = now;
    next.firstLandingPage = page;
    next.firstReferrer = outsideReferrer;
    for (const name of fields) next[`first${name}`] = touch[name];
  }
  if (hasCampaign || outsideReferrer || !old.lastCapturedAt) {
    next.lastCapturedAt = now;
    next.lastLandingPage = page;
    next.lastReferrer = outsideReferrer;
    for (const name of fields) next[`last${name}`] = touch[name];
  }
  return next;
}

function readStored() {
  try {
    const current = JSON.parse(globalThis.localStorage.getItem(storageKey) || "null");
    if (current) return current;
    const legacy = JSON.parse(globalThis.localStorage.getItem("rrdAttribution") || "null");
    const captured = Date.parse(legacy?.lastCapturedAt || legacy?.firstCapturedAt || "");
    return captured > Date.now() - lifetimeMs ? { ...legacy, expiresAt: new Date(captured + lifetimeMs).toISOString() } : null;
  } catch { return null; }
}

export function captureCurrentAttribution({ includeReferrer = true } = {}) {
  if (typeof window === "undefined") return {};
  const result = captureAttribution(readStored(), { url: window.location.href, referrer: includeReferrer ? document.referrer : "" });
  try { globalThis.localStorage.setItem(storageKey, JSON.stringify(result)); } catch { /* Forms still work. */ }
  return result;
}

export function collectTrackingPayload() {
  if (typeof window === "undefined") return {};
  const value = captureCurrentAttribution({ includeReferrer: false });
  const payload = {
    landingPage: value.lastLandingPage || "",
    referrer: value.lastReferrer || "",
    firstLandingPage: value.firstLandingPage || "",
    firstReferrer: value.firstReferrer || "",
    firstCapturedAt: value.firstCapturedAt || "",
    lastLandingPage: value.lastLandingPage || "",
    lastReferrer: value.lastReferrer || "",
    lastCapturedAt: value.lastCapturedAt || ""
  };
  for (const name of fields) {
    const first = value[`first${name}`] || "";
    const last = value[`last${name}`] || "";
    payload[`first${name}`] = first;
    payload[`last${name}`] = last;
    payload[name[0].toLowerCase() + name.slice(1)] = last || first;
  }
  return payload;
}

export const attributionPayloadKeys = ["landingPage", "referrer", "firstLandingPage", "firstReferrer", "firstCapturedAt", "lastLandingPage", "lastReferrer", "lastCapturedAt", ...fields.flatMap((name) => [`first${name}`, `last${name}`, name[0].toLowerCase() + name.slice(1)])];
