import { readFileSync } from "node:fs";
import { URL } from "node:url";
import {
  fetchAvailabilitySnapshot,
  hasFreshEvidence,
  isFreshAvailabilitySnapshot,
} from "../contracts/availability/availability-contract.mjs";
import { isAvailabilityLitter } from "../src/availabilityPublication.js";

// Keep the public deadline independent of the private owner timestamps.
const publicationLifetimeMs = 6 * 60 * 60 * 1000;
const owners = ["barn", "crm", "website"];
const publicStatus = { available: "Available", reserved: "Reserved", placed: "Home" };
const websiteBreeds = { Goldendoodle: "goldendoodle-puppies", Cavapoo: "cavapoo-puppies", Bernedoodle: "bernedoodle-puppies" };
const dateFormatter = new Intl.DateTimeFormat("en-US", { dateStyle: "long", timeZone: "UTC" });

function displayDate(date) {
  return date ? dateFormatter.format(new Date(`${date}T00:00:00Z`)) : "";
}

function displayWindow(window) {
  if (!window) return "";
  return window.earliest === window.latest
    ? displayDate(window.earliest)
    : `${displayDate(window.earliest)} to ${displayDate(window.latest)}`;
}

function displayPrice(price) {
  if (!price) return "";
  return new Intl.NumberFormat("en-US", {
    style: "currency", currency: "USD", minimumFractionDigits: price.amount_cents % 100 === 0 ? 0 : 2,
  }).format(price.amount_cents / 100);
}

const simpleListingSlug = (record) => record.listing.url?.match(/^https:\/\/www\.redranchdogs\.com\/puppies\/([a-z0-9-]+)$/)?.[1];
export const isPublicWebsiteRecord = (record) => !["private", "hidden"].includes(String(record.visibility || "public").trim().toLowerCase());

export function projectBarnAvailability(snapshot, { litters, puppies }, now) {
  const expiresAt = now + publicationLifetimeMs;
  const freshListing = (record) => record.listing.state === "listed" &&
    hasFreshEvidence(snapshot, record, owners, expiresAt);
  const websiteLitters = new Map(litters.filter((litter) => isPublicWebsiteRecord(litter) && isAvailabilityLitter(litter))
    .map((litter) => [litter.slug, litter]));
  const websitePuppies = new Map(puppies.filter(isPublicWebsiteRecord).map((puppy) => [puppy.slug, puppy]));
  // Distinct contract IDs cannot claim the same permanent website key.
  const publishedSlugs = [...snapshot.litters, ...snapshot.puppies].reduce((counts, record) => {
    const slug = simpleListingSlug(record);
    if (slug) counts.set(slug, (counts.get(slug) || 0) + 1);
    return counts;
  }, new Map());
  const projectable = (record, slug) => publishedSlugs.get(slug) === 1 && freshListing(record);
  const litterOffers = new Map();

  for (const litter of snapshot.litters) {
    const slug = simpleListingSlug(litter);
    const websiteLitter = websiteLitters.get(slug);
    if (!websiteLitter || !projectable(litter, slug) || websiteLitter.breedSlug !== websiteBreeds[litter.breed] ||
        !["born", "planned", "pregnancy_confirmed"].includes(litter.phase)) continue;
    litterOffers.set(litter.litter_id, {
      slug,
      name: litter.listing.label,
      phase: litter.phase,
      birthDate: litter.phase === "born" ? displayDate(litter.birth_date) : displayWindow(litter.expected_birth),
      goHome: displayWindow(litter.expected_go_home),
      price: displayPrice(litter.price),
    });
  }

  const puppyOffers = [];
  for (const puppy of snapshot.puppies) {
    const slug = simpleListingSlug(puppy);
    const websitePuppy = websitePuppies.get(slug);
    const litter = litterOffers.get(puppy.litter_id);
    if (!litter || litter.phase !== "born" || websitePuppy?.litterSlug !== litter.slug || !projectable(puppy, slug)) continue;
    puppyOffers.push({
      slug,
      name: puppy.listing.label,
      litterName: litter.name,
      gender: { female: "Female", male: "Male" }[puppy.sex] || "",
      status: publicStatus[puppy.status] || "",
      birthDate: litter.birthDate,
      goHome: puppy.status === "placed" ? "" : litter.goHome,
      price: puppy.status === "available" ? displayPrice(puppy.price) : "",
    });
  }

  return { expiresAt, litters: [...litterOffers.values()], puppies: puppyOffers };
}

function readWebsiteRecords() {
  const read = (name) => JSON.parse(readFileSync(new URL(`../src/data/${name}.json`, import.meta.url), "utf8"));
  return { litters: read("litters"), puppies: read("puppies") };
}

export async function loadBarnAvailabilityPublication({ env = process.env, now = Date.now, fetchImpl } = {}) {
  if (env.BARN_AVAILABILITY_ENABLED !== "true") return null;
  const snapshot = await fetchAvailabilitySnapshot({
    url: env.BARN_AVAILABILITY_URL,
    token: env.BARN_AVAILABILITY_TOKEN,
    fetchImpl,
    now,
  });
  const checkedAt = now();
  if (!isFreshAvailabilitySnapshot(snapshot, checkedAt)) throw new Error("Barn availability snapshot is stale");
  return projectBarnAvailability(snapshot, readWebsiteRecords(), checkedAt);
}

export function readBuildAvailabilityPublication() {
  const path = process.env.RRD_AVAILABILITY_PUBLICATION_PATH;
  return path ? JSON.parse(readFileSync(path, "utf8")) : null;
}
