import { createHash } from "node:crypto";

const endpoint = "/api/integrations/website/public-snapshot";
const day = 24 * 60 * 60 * 1000;
const statuses = new Set(["available", "hold", "reserved", "placed", "unknown"]);
const breeds = ["Goldendoodle", "Cavapoo", "Bernedoodle"];

export function snapshotEnabled(env = process.env) {
  return env.WEBSITE_CRM_SNAPSHOT_ENABLED === "true" &&
    Boolean(env.WEBSITE_CRM_SNAPSHOT_URL?.trim() && env.WEBSITE_CRM_SNAPSHOT_TOKEN?.trim());
}

const listed = row => ["", "public"].includes(String(row.visibility ?? "").trim().toLowerCase());
const slug = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
// These routes take precedence over individual profiles in App.
const collections = new Set(["available", "current-litters", "upcoming-litters", "previous-litters",
  "goldendoodle-puppies", "cavapoo-puppies", "bernedoodle-puppies",
  "what-comes-with-your-puppy", "coat-traits", "doodle-generations"]);

function uniqueSlugs(records) {
  const seen = new Set();
  const unique = new Set();
  for (const { slug: value } of records) {
    if (typeof value !== "string" || !slug.test(value)) continue;
    if (seen.has(value)) unique.delete(value);
    else unique.add(value);
    seen.add(value);
  }
  return unique;
}

function instant(value) {
  const ms = Date.parse(value);
  if (!Number.isFinite(ms) || new Date(ms).toISOString() !== value) throw Error("Invalid timestamp");
  return ms;
}

function project(data, puppies, litters, now) {
  const generated = instant(data.generatedAt);
  const expires = instant(data.validUntil);
  if (data.version !== 1 || generated > now || expires <= now || expires - generated > day ||
      !Array.isArray(data.puppies) || !Array.isArray(data.waitlists)) throw Error("Invalid snapshot");

  const counts = new Map();
  for (const { breed, publishedActive } of data.waitlists) {
    if (!breeds.includes(breed) || counts.has(breed) || !Number.isSafeInteger(publishedActive) ||
        publishedActive < 0) throw Error("Invalid count");
    counts.set(breed, publishedActive);
  }

  const byKey = new Map();
  for (const { listingKey, status } of data.puppies) {
    if (typeof listingKey !== "string" || !/^[a-f0-9]{64}$/.test(listingKey) || !statuses.has(status) || byKey.has(listingKey)) {
      throw Error("Invalid listing");
    }
    byKey.set(listingKey, status);
  }

  // The website owns pages and publication decisions. CRM can only narrow them.
  const pages = puppies.filter(listed);
  const puppySlugs = uniqueSlugs(pages);
  const litterSlugs = uniqueSlugs(litters.filter(listed));
  const available = [];
  let review = false;
  for (const puppy of pages) {
    if (String(puppy.status).trim().toLowerCase() !== "available") continue;
    const unique = puppySlugs.has(puppy.slug) && !collections.has(puppy.slug) && litterSlugs.has(puppy.litterSlug);
    const url = `https://www.redranchdogs.com/puppies/${puppy.slug}`;
    const status = unique && byKey.get(createHash("sha256").update(url, "utf8").digest("hex"));
    if (status === "available") available.push(puppy.slug);
    if (!status || status === "unknown") review = true;
  }
  return { available, review, expires, counts };
}

export async function readSnapshot(puppies, litters, env = process.env, request = fetch, clock = Date.now) {
  if (!snapshotEnabled(env)) return { state: "off" };
  try {
    const url = new globalThis.URL(env.WEBSITE_CRM_SNAPSHOT_URL);
    const token = env.WEBSITE_CRM_SNAPSHOT_TOKEN;
    if (url.protocol !== "https:" || url.href !== url.origin + endpoint ||
        !/^[A-Za-z0-9_-]{32,128}$/.test(token)) throw Error("Invalid configuration");
    const response = await request(url, {
      headers: { Authorization: "Bearer " + token },
      cache: "no-store", redirect: "error", credentials: "omit",
      signal: globalThis.AbortSignal.timeout(3000)
    });
    if (response.status !== 200) throw Error("Unavailable");
    return { state: "ready", ...project(await response.json(), puppies, litters, clock()) };
  } catch {
    return { state: "review" };
  }
}
