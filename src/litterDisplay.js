import { withoutStaticAvailability } from "./snapshotCopy.js";
import { sortPuppiesWithinLitters } from "./puppyBirthOrder.js";
import { compareUpcomingLitters as compareByBirth } from "./upcomingLitterOrder.js";

const normalize = value => String(value ?? "").trim().toLowerCase();
const selections = new Set(["reserved", "matched", "selected", "sold", "gone home"]);
export const isSelectedPuppy = puppy => selections.has(normalize(puppy?.status));

// An old link or a stale puppy status must not reopen a historical litter.
export function canApplyForPuppy(puppy, litter) {
  return normalize(puppy?.status) === "available" && normalize(litter?.status) === "current litter" &&
    ["", "public"].includes(normalize(puppy.visibility)) &&
    ["", "public"].includes(normalize(litter.visibility)) && puppy.litterSlug === litter.slug;
}

// An empty availability feed, a partial roster, or a missing profile is not
// evidence of a selection. Match every expected public profile exactly once.
export function allPuppiesSelected(litter, puppies) {
  const expected = litter?.puppySlugs;
  if (!litter?.slug || !Array.isArray(expected) || !expected.length || expected.length !== puppies.length) return false;
  const remaining = new Set(expected);
  return remaining.size === expected.length && puppies.every(puppy =>
    puppy.litterSlug === litter.slug && typeof puppy.slug === "string" && puppy.slug.trim() &&
    remaining.delete(puppy.slug) && ["", "public"].includes(normalize(puppy.visibility)) && isSelectedPuppy(puppy)
  );
}

// Derive the same public display for React, static HTML, JSON-LD and crawlers.
// Keep the source records and the original litter and puppy URLs intact.
export function displayLitters(litters, puppies, liveAvailability = false) {
  return litters.map(litter => {
    if (normalize(litter.status) !== "current litter") return litter;
    const roster = puppies.filter(puppy => puppy.litterSlug === litter.slug);
    if (!allPuppiesSelected(litter, roster)) return liveAvailability ? withoutStaticAvailability(litter) : litter;
    return {
      ...litter,
      status: "Previous Litter",
      archivedBySelection: true,
      archivePuppyProfiles: true,
      featuredAvailable: false,
      availableDisplayMode: "",
      litterAvailabilityConfirmed: false,
      availabilitySummary: "All puppies have been selected.",
      availabilityNote: ""
    };
  }).sort(compareByBirth);
}

export function litterSection(litter) {
  if (/previous/i.test(litter.status)) return "/puppies/previous-litters";
  if (/planned|upcoming/i.test(litter.status)) return "/puppies/upcoming-litters";
  return "/puppies/current-litters";
}

// Use the same public, birth-ordered records on a direct visit and when
// navigating between breed pages. Past pairings belong in the archive.
export function breedListings(breedSlug, litters, puppies) {
  const bySlug = new Map(litters.map(litter => [litter.slug, litter]));
  return {
    available: sortPuppiesWithinLitters(
      puppies.filter(puppy => puppy.breedSlug === breedSlug && canApplyForPuppy(puppy, bySlug.get(puppy.litterSlug))),
      puppies, litters
    ),
    pairings: litters.filter(litter => litter.breedSlug === breedSlug && /current|planned|upcoming/i.test(litter.status))
  };
}

// Legacy cards keep their dates in the facts list. Compare canonical URLs,
// never parent names, since the same pairing can have more than one litter.
export function sortedLitterEntries(entries) {
  const unique = new Map();
  for (const entry of entries) {
    if (!unique.has(entry.href)) unique.set(entry.href, entry);
  }
  const timing = ({ litter }) => litter.facts ? {
    ...litter,
    birthDate: litter.birthDate || litter.facts.find(([label]) => ["Born", "Delivery", "Expected"].includes(label))?.[1]
  } : litter;
  return [...unique.values()].sort((a, b) => compareByBirth(timing(a), timing(b)));
}
