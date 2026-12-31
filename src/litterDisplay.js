import { withoutStaticAvailability } from "./snapshotCopy.js";
import { sortPuppiesWithinLitters } from "./puppyBirthOrder.js";
import { compareUpcomingLitters as compareByBirth } from "./upcomingLitterOrder.js";

const normalize = value => String(value ?? "").trim().toLowerCase();
export const isReservedPuppy = puppy => ["reserved", "matched"].includes(normalize(puppy?.status));

// An empty availability feed, a partial roster, or a missing profile is not
// evidence of a selection. Match every expected public profile exactly once.
export function allPuppiesSelected(litter, puppies) {
  const expected = litter?.puppySlugs;
  if (!litter?.slug || !Array.isArray(expected) || !expected.length || expected.length !== puppies.length) return false;
  const remaining = new Set(expected);
  return remaining.size === expected.length && puppies.every(puppy =>
    puppy.litterSlug === litter.slug && typeof puppy.slug === "string" && puppy.slug.trim() &&
    remaining.delete(puppy.slug) && ["", "public"].includes(normalize(puppy.visibility)) && isReservedPuppy(puppy)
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
  return {
    available: sortPuppiesWithinLitters(
      puppies.filter(puppy => puppy.breedSlug === breedSlug && normalize(puppy.status) === "available"),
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
