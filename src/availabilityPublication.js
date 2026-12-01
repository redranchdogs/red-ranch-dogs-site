const confirmationLabel = "Availability to be confirmed";
const applyLitter = (litter, offer) => ({
  ...litter,
  availabilityPublication: true,
  name: offer?.name || litter.name,
  birthConfirmed: offer?.phase === "born",
  pregnancyConfirmed: offer?.phase === "pregnancy_confirmed",
  birthDate: offer?.birthDate || "",
  delivery: "",
  goHomeDate: offer?.goHome ? `Estimated ${offer.goHome}` : "",
  goHome: "",
  expectedTiming: offer?.birthDate || "",
  priceRange: offer?.price || "",
  availabilitySummary: `Follow ${offer?.name || litter.name} for litter photos and updates.`,
  availabilityNote: "Contact us to confirm current availability.",
  aboutTitle: "",
  aboutThisLitter: [],
  aboutHighlights: [],
  weeklyUpdateStatus: "",
  quickNote: "",
  featuredAvailable: Boolean(offer && litter.featuredAvailable),
  availableDisplayMode: offer ? "current-litters" : "",
  litterAvailabilityConfirmed: false,
  litterAvailablePuppyCount: null,
  litterPriceConfirmed: false,
});

const applyPuppy = (puppy, offer) => ({
  ...puppy,
  name: offer?.name || puppy.name,
  litter: offer?.litterName || puppy.litter,
  gender: offer?.gender || "",
  sex: "",
  status: offer?.status || confirmationLabel,
  birthDate: offer?.birthDate || "",
  born: "",
  goHomeDate: offer?.goHome ? `Estimated ${offer.goHome}` : "",
  goHome: "",
  price: offer?.price || "",
  availabilityNote: offer?.status && offer.status !== confirmationLabel ? "" : "Contact us to confirm current availability.",
  description: "",
  personalityNote: "",
});

export function isAvailabilityLitter(litter) {
  return /\b(current|planned|upcoming)\b/i.test(litter.status || "");
}

export function publicPuppyRecord(puppy) {
  const record = { ...puppy };
  delete record.sourcePuppyId;
  delete record.matchedFamilyDisplay;
  return record;
}

export function applyAvailabilityPublication(litters, puppies, publication = {}) {
  const activeLitterSlugs = new Set(litters.filter(isAvailabilityLitter).map((litter) => litter.slug));
  const litterOffers = new Map((publication.litters || []).map((offer) => [offer.slug, offer]));
  const puppyOffers = new Map((publication.puppies || []).map((offer) => [offer.slug, offer]));
  return {
    litters: litters.map((litter) => activeLitterSlugs.has(litter.slug) ? applyLitter(litter, litterOffers.get(litter.slug)) : litter),
    puppies: puppies.map(publicPuppyRecord).map((puppy) =>
      activeLitterSlugs.has(puppy.litterSlug) || /^(available|waitlist matching)$/i.test(puppy.status || "")
        ? applyPuppy(puppy, puppyOffers.get(puppy.slug)) : puppy),
  };
}
