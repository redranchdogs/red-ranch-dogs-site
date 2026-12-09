import { attributionPage, CAMPAIGN_FIELDS, sanitizeLeadTouch } from "./lead-source.mjs";

export const ATTRIBUTION_LIFETIME_MS = 90 * 24 * 60 * 60 * 1000;

const storageKey = "rrdAttributionV3";
const priorStorageKeys = ["rrdAttributionV2", "rrdAttribution"];
const legacyFields = {
  utm_source: "UtmSource",
  utm_medium: "UtmMedium",
  utm_campaign: "UtmCampaign",
  utm_content: "UtmContent",
  utm_term: "UtmTerm",
  gclid: "Gclid",
  gbraid: "Gbraid",
  wbraid: "Wbraid",
  fbclid: "Fbclid",
  ttclid: "Ttclid",
  referrer: "Referrer",
  landing_page: "LandingPage",
  captured_at: "CapturedAt"
};

let documentAttribution;

function legacyTouch(saved, prefix) {
  return Object.fromEntries(Object.entries(legacyFields).map(([key, field]) => [key, saved?.[`${prefix}${field}`]]));
}

function activeTouch(value, now) {
  const touch = sanitizeLeadTouch(value);
  const timestamp = touch?.captured_at || "";
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(timestamp)) return null;
  const age = now - Date.parse(timestamp);
  return age >= 0 && age < ATTRIBUTION_LIFETIME_MS ? touch : null;
}

function firstPartyHost(host) {
  const name = host.toLowerCase().replace(/\.$/, "").replace(/^www\./, "");
  return name.endsWith(".redranchdogs.com") ? "redranchdogs.com" : name;
}

function activeAttribution(now, ...snapshots) {
  const touches = snapshots.flatMap((snapshot) => [snapshot?.firstTouch, snapshot?.lastTouch])
    .map((touch) => activeTouch(touch, now))
    .filter(Boolean)
    .sort((a, b) => Date.parse(a.captured_at) - Date.parse(b.captured_at));
  return touches.length ? { firstTouch: touches[0], lastTouch: touches.at(-1) } : null;
}

export function captureAttribution(previous, { url, referrer = "", now = Date.now(), isNewNavigation = true }) {
  const landingPage = new globalThis.URL(url);
  const referringPage = isNewNavigation ? attributionPage(referrer) : "";
  const hasExternalReferrer = referringPage
    && firstPartyHost(new globalThis.URL(referringPage).hostname) !== firstPartyHost(landingPage.hostname);
  const known = activeAttribution(now, previous);
  const params = isNewNavigation
    ? Object.fromEntries(CAMPAIGN_FIELDS.map((key) => [key, landingPage.searchParams.get(key)]))
    : {};
  const touch = sanitizeLeadTouch({
    ...params,
    landing_page: landingPage.href,
    referrer: referringPage,
    captured_at: new Date(now).toISOString()
  });
  const hasCampaign = CAMPAIGN_FIELDS.some((key) => touch[key]);
  // Same-site full page navigation and untagged direct returns preserve the last known acquisition.
  const newAcquisition = hasExternalReferrer || (hasCampaign && !referringPage);
  return {
    firstTouch: known?.firstTouch || touch,
    lastTouch: newAcquisition ? touch : known?.lastTouch || touch
  };
}

function readRecord(store, key) {
  try {
    return JSON.parse(store.getItem(key) || "null");
  } catch {
    return null;
  }
}

function readStored(now) {
  for (const storeName of ["localStorage", "sessionStorage"]) {
    try {
      const store = window[storeName];
      const current = activeAttribution(now, readRecord(store, storageKey));
      if (current) return current;
      for (const key of priorStorageKeys) {
        const legacy = readRecord(store, key);
        if (!legacy) continue;
        const migrated = activeAttribution(now, { firstTouch: legacyTouch(legacy, "first"), lastTouch: legacyTouch(legacy, "last") });
        if (migrated) return migrated;
      }
    } catch {
      // Accessing a storage handle can throw in restricted browsers.
    }
  }
  return null;
}

function storeAttribution(attribution) {
  for (const storeName of ["localStorage", "sessionStorage"]) {
    let store;
    try {
      store = window[storeName];
      store.setItem(storageKey, JSON.stringify(attribution));
    } catch {
      // Restricted browsers can still use the current document's attribution.
      continue;
    }
    for (const key of priorStorageKeys) {
      try {
        store.removeItem(key);
      } catch {
        // The current record still takes precedence when old data cannot be removed.
      }
    }
    break;
  }
}

export function captureCurrentAttribution() {
  if (typeof window === "undefined") return null;
  const { navigator } = window;
  if (navigator.doNotTrack === "1" || ("globalPrivacyControl" in navigator && navigator.globalPrivacyControl === true)) return null;
  if (documentAttribution) return documentAttribution;
  const now = Date.now();
  const [navigation] = /** @type {PerformanceNavigationTiming[]} */ (window.performance.getEntriesByType("navigation"));
  documentAttribution = captureAttribution(readStored(now), {
    url: window.location.href,
    referrer: document.referrer,
    now,
    isNewNavigation: !["reload", "back_forward"].includes(navigation?.type)
  });
  storeAttribution(documentAttribution);
  return documentAttribution;
}

export function collectTrackingPayload() {
  const captured = captureCurrentAttribution();
  const now = Date.now();
  let attribution = captured ? activeAttribution(now, captured, readStored(now)) : null;
  if (captured && !attribution) {
    attribution = captureAttribution(null, { url: window.location.href, now, isNewNavigation: false });
    documentAttribution = attribution;
    storeAttribution(attribution);
  }
  const { firstTouch, lastTouch } = attribution || {};
  const payload = {};
  if (firstTouch || lastTouch) payload.attribution = { firstTouch, lastTouch };

  for (const [key, field] of Object.entries(legacyFields)) {
    const first = firstTouch?.[key] || "";
    const last = lastTouch?.[key] || "";
    payload[`first${field}`] = first;
    payload[`last${field}`] = last;
    if (key !== "captured_at") payload[field[0].toLowerCase() + field.slice(1)] = (lastTouch || firstTouch)?.[key] || "";
  }

  return payload;
}
