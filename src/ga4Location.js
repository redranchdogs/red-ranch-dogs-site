// Query keys that may appear on a GA4 page_location. Everything else stays off the hit.
export const ga4LocationParamNames = Object.freeze([
  "gclid",
  "gbraid",
  "wbraid",
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_content",
  "utm_term"
]);

export function ga4PagePath(pathname = "/", origin = "https://www.redranchdogs.com") {
  const raw = String(pathname || "").trim();
  if (!raw) return "/";

  try {
    const url = raw.startsWith("http") ? new globalThis.URL(raw) : new globalThis.URL(raw, origin);
    return url.pathname.replace(/\/$/, "") || "/";
  } catch {
    return raw.split("?")[0].split("#")[0].replace(/\/$/, "") || "/";
  }
}

export function ga4PageLocation({ origin = "", pathname = "/", search = "" } = {}) {
  const pagePath = ga4PagePath(pathname);
  const source = new globalThis.URLSearchParams(typeof search === "string" ? search : "");
  const allowed = new globalThis.URLSearchParams();

  ga4LocationParamNames.forEach((key) => {
    const value = source.get(key);
    if (value) allowed.append(key, value);
  });

  const query = allowed.toString();
  return {
    page_path: pagePath,
    page_location: `${origin}${pagePath}${query ? `?${query}` : ""}`
  };
}
