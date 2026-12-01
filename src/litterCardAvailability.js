const normalize = (value) => String(value || "").trim().toLowerCase();

export function listsAvailablePuppies(litter) {
  return litter?.featuredAvailable === true ||
    (litter?.availableDisplayMode === "current-litters" && normalize(litter.status) === "current litter");
}

export function hasLitterAvailabilityWithoutProfiles(litter, puppies) {
  return normalize(litter?.status) === "current litter" && litter.birthConfirmed === true &&
    litter.litterAvailabilityConfirmed === true && puppies.length === 0;
}

export function litterCardAvailability(litter, puppies = [], fallbackLabel = "") {
  const status = normalize(litter?.status);
  if (status.includes("previous")) return { label: "Previous litter", tone: "neutral" };

  const available = puppies.filter((puppy) => normalize(puppy.status) === "available").length;
  if (available) return { label: `${available} ${available === 1 ? "puppy" : "puppies"} available`, tone: "available" };
  if (litter?.availabilityPublication) return { label: fallbackLabel || "Availability to be confirmed", tone: "neutral" };
  if (puppies.some((puppy) => normalize(puppy.status) === "waitlist matching")) {
    return { label: "Waitlist matching", tone: "neutral" };
  }
  if (hasLitterAvailabilityWithoutProfiles(litter, puppies)) {
    const count = litter.litterAvailablePuppyCount;
    const label = count ? `${count} ${count === 1 ? "puppy" : "puppies"} available` : "Puppies available";
    return { label, tone: "available" };
  }
  const expectedProfiles = Array.isArray(litter?.puppySlugs) ? litter.puppySlugs : [];
  const profilesComplete = expectedProfiles.every((slug) => puppies.some((puppy) => puppy.slug === slug));
  if (puppies.length && profilesComplete && puppies.every((puppy) => ["reserved", "matched"].includes(normalize(puppy.status)))) {
    return { label: "Fully reserved", tone: "reserved" };
  }
  if (status.includes("current") || litter?.birthConfirmed || puppies.length) {
    return { label: "Availability pending", tone: "neutral" };
  }
  return { label: fallbackLabel || "Planning", tone: "neutral" };
}

export function publicDollarAmount(price) {
  const value = String(price ?? "").trim();
  if (!/^\$(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{2})?$/.test(value)) return null;
  const amount = Number(value.slice(1).replaceAll(",", ""));
  return Number.isFinite(amount) && amount > 0 ? amount : null;
}

// Use known puppy prices or an explicitly confirmed litter price. A confirmed
// upcoming litter can show its price while puppy availability is still pending.
export function litterCardPrice(litter, puppies = []) {
  const confirmedLitterPrice = puppies.length === 0 && litter?.litterPriceConfirmed === true;
  const confirmedUpcomingPrice = confirmedLitterPrice && litter.pregnancyConfirmed === true &&
    !litter.birthConfirmed && /planned|upcoming/.test(normalize(litter.status));
  if (!confirmedUpcomingPrice && litterCardAvailability(litter, puppies).tone !== "available") return null;
  const available = puppies.filter((puppy) => normalize(puppy.status) === "available");
  if (!available.length && !confirmedLitterPrice) return null;
  const values = confirmedLitterPrice ? [litter.priceRange] : available.map((puppy) => puppy.price);
  const prices = values.map(publicDollarAmount);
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
