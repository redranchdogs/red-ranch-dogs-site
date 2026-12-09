const normalize = (value) => String(value || "").trim().toLowerCase();

export function isCurrentPublicLitter(litter) {
  return ["current", "current litter"].includes(normalize(litter?.status));
}

export function isPreviousPublicLitter(litter) {
  return ["previous", "previous litter", "past", "past litter", "archived"].includes(normalize(litter?.status));
}

export function isPlannedPublicLitter(litter) {
  return ["planned", "planned litter", "upcoming", "upcoming litter"].includes(normalize(litter?.status));
}

export function isInactiveBreedingParent(parent) {
  return ["deceased", "retired"].includes(normalize(parent?.status));
}

export function isUpcomingPublicLitter(litter, publicParents) {
  if (!isPlannedPublicLitter(litter)) return false;
  if (litter.pregnancyConfirmed === true || litter.birthConfirmed === true) return true;
  return !publicParents.some((parent) => (parent.slug === litter.mamaSlug || parent.slug === litter.studSlug)
    && isInactiveBreedingParent(parent));
}

export function listsAvailablePuppies(litter) {
  return isCurrentPublicLitter(litter) &&
    (litter.featuredAvailable === true || litter.availableDisplayMode === "current-litters");
}

export function publicPuppyStatus(puppy, litter, archiveHref = "") {
  if ((isPreviousPublicLitter(litter) || archiveHref) && normalize(puppy.status) === "available") return "Past litter";
  return puppy.status;
}

export function litterAvailabilityLabel(litter, puppies) {
  const current = isCurrentPublicLitter(litter);
  const availableCount = puppies.filter((puppy) => normalize(puppy.status) === "available").length;
  const waiting = puppies.some((puppy) => normalize(puppy.status) === "waitlist matching");
  const reserved = puppies.every((puppy) => ["reserved", "matched"].includes(normalize(puppy.status)));

  if (isPreviousPublicLitter(litter)) return "Previous litter";
  if (availableCount) return `${availableCount} available`;
  if (waiting) return "Waitlist matching";
  if (puppies.length && reserved) return "Reserved";
  if (current && litter?.birthConfirmed && litter?.litterAvailabilityConfirmed && puppies.length === 0) return "Puppies available";
  if (litter?.birthConfirmed) return "Puppies born";
  if (litter?.pregnancyConfirmed && isPlannedPublicLitter(litter)) return "Pregnancy confirmed";
  if (!current) return "Planning";
  if (puppies.length) return `${puppies.length} puppy ${puppies.length === 1 ? "profile" : "profiles"}`;
  return "Updates soon";
}

export function litterDetailStatus(litter, puppies) {
  if (isPlannedPublicLitter(litter)) {
    if (litter.birthConfirmed) return "Puppies born";
    if (litter.pregnancyConfirmed) return "Pregnancy confirmed";
  }
  return litterAvailabilityLabel(litter, puppies);
}

export function litterCardPhoto(litter) {
  return litter.parentPairingImage || litter.image || litter.weeklyUpdateGallery?.[0];
}

// Presentation only. Source puppy statuses and the detail-page status rules stay unchanged.
export function litterCardAvailability(litter, puppies = [], fallbackLabel = "") {
  const current = isCurrentPublicLitter(litter);
  if (isPreviousPublicLitter(litter)) return { label: "Previous litter", tone: "neutral" };

  const available = puppies.filter((puppy) => normalize(puppy.status) === "available").length;
  if (available) return { label: `${available} ${available === 1 ? "puppy" : "puppies"} available`, tone: "available" };
  if (puppies.some((puppy) => normalize(puppy.status) === "waitlist matching")) {
    return { label: "Waitlist matching", tone: "neutral" };
  }
  if (current && litter?.birthConfirmed && litter?.litterAvailabilityConfirmed && puppies.length === 0) {
    return { label: "Puppies available", tone: "available" };
  }
  const expectedProfiles = Array.isArray(litter?.puppySlugs) ? litter.puppySlugs : [];
  const profilesComplete = expectedProfiles.every((slug) => puppies.some((puppy) => puppy.slug === slug));
  if (puppies.length && profilesComplete && puppies.every((puppy) => ["reserved", "matched"].includes(normalize(puppy.status)))) {
    return { label: "Fully reserved", tone: "reserved" };
  }
  if (current || litter?.birthConfirmed || puppies.length) {
    return { label: "Availability pending", tone: "neutral" };
  }
  return { label: fallbackLabel || "Planning", tone: "neutral" };
}

// Use known puppy prices or an explicitly confirmed litter price. A confirmed
// upcoming litter can show its price while puppy availability is still pending.
export function litterCardPrice(litter, puppies = []) {
  const confirmedLitterPrice = puppies.length === 0 && litter?.litterPriceConfirmed === true;
  const confirmedUpcomingPrice = confirmedLitterPrice && litter.pregnancyConfirmed === true &&
    !litter.birthConfirmed && isPlannedPublicLitter(litter);
  if (!confirmedUpcomingPrice && litterCardAvailability(litter, puppies).tone !== "available") return null;
  const available = puppies.filter((puppy) => normalize(puppy.status) === "available");
  if (!available.length && !confirmedLitterPrice) return null;
  const values = confirmedLitterPrice ? [litter.priceRange] : available.map((puppy) => puppy.price);
  const prices = values.map((price) => {
    const value = String(price ?? "").trim();
    if (!/^\$(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{2})?$/.test(value)) return null;
    const amount = Number(value.slice(1).replaceAll(",", ""));
    return Number.isFinite(amount) && amount > 0 ? amount : null;
  });
  if (prices.some((price) => price === null)) return null;
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  const format = (amount) => new Intl.NumberFormat("en-US", {
    style: "currency", currency: "USD", minimumFractionDigits: Number.isInteger(amount) ? 0 : 2
  }).format(amount);
  return min === max
    ? { label: confirmedLitterPrice && !confirmedUpcomingPrice ? "Litter price" : "Puppy price", value: format(min), isRange: false }
    : { label: "Price range", value: `${format(min)}–${format(max)}`, isRange: true };
}
