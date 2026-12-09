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
  const age = now - Date.parse(touch?.captured_at);
  return age >= 0 && age < ATTRIBUTION_LIFETIME_MS ? touch : null;
}

function firstPartyHost(host) {
  return host.toLowerCase().replace(/^www\./, "");
}

export function captureAttribution(previous, { url, referrer = "", now = Date.now() }) {
  const landingPage = new globalThis.URL(url);
  const referringPage = attributionPage(referrer);
  const hasExternalReferrer = referringPage
    && firstPartyHost(new globalThis.URL(referringPage).hostname) !== firstPartyHost(landingPage.hostname);
  const firstTouch = activeTouch(previous?.firstTouch, now);
  const lastTouch = activeTouch(previous?.lastTouch, now);
  const knownTouch = lastTouch || firstTouch;
  const params = Object.fromEntries(CAMPAIGN_FIELDS.map((key) => [key, landingPage.searchParams.get(key)]));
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
    firstTouch: firstTouch || knownTouch || touch,
    lastTouch: !knownTouch || newAcquisition ? touch : knownTouch
  };
}

function readStored() {
  for (const storeName of ["localStorage", "sessionStorage"]) {
    try {
      const store = window[storeName];
      const current = JSON.parse(store.getItem(storageKey) || "null");
      if (current?.firstTouch || current?.lastTouch) return current;
      for (const key of priorStorageKeys) {
        const legacy = JSON.parse(store.getItem(key) || "null");
        if (legacy?.firstCapturedAt || legacy?.lastCapturedAt) {
          return { firstTouch: legacyTouch(legacy, "first"), lastTouch: legacyTouch(legacy, "last") };
        }
      }
    } catch {
      // A denied storage permission or malformed record cannot block a form.
    }
  }
  return null;
}

export function captureCurrentAttribution() {
  if (typeof window === "undefined" || window.navigator.globalPrivacyControl === true
    || window.navigator.doNotTrack === "1") return null;
  if (documentAttribution) return documentAttribution;
  documentAttribution = captureAttribution(readStored(), {
    url: window.location.href,
    referrer: document.referrer
  });
  for (const storeName of ["localStorage", "sessionStorage"]) {
    try {
      window[storeName].setItem(storageKey, JSON.stringify(documentAttribution));
      break;
    } catch {
      // Restricted browsers can still use the current document's attribution.
    }
  }
  return documentAttribution;
}

export function collectTrackingPayload() {
  const attribution = captureCurrentAttribution();
  const now = Date.now();
  const firstTouch = activeTouch(attribution?.firstTouch, now);
  const lastTouch = activeTouch(attribution?.lastTouch, now);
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
