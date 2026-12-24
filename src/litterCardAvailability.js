const normalize = (value) => String(value || "").trim().toLowerCase();

export function listsAvailablePuppies(litter) {
  return litter?.featuredAvailable === true ||
    (litter?.availableDisplayMode === "current-litters" && normalize(litter.status) === "current litter");
}

// Homepage and Available Puppies read puppy.status. A record appears on those
// pages only when that status is available and its litter is approved for the
// list. Reserved, matched, waitlist pending, sold, and gone-home puppies drop
// off both pages. Litter pages and profile links do not use this filter.
export function listsOnAvailablePuppyPages(puppy, litter) {
  return normalize(puppy?.status) === "available" && listsAvailablePuppies(litter);
}

export function litterCardPhoto(litter) {
  return litter.parentPairingImage || litter.image || litter.weeklyUpdateGallery?.[0];
}

// Presentation only. Source puppy statuses and the detail-page status rules stay unchanged.
export function litterCardAvailability(litter, puppies = [], fallbackLabel = "") {
  const status = normalize(litter?.status);
  if (status.includes("previous")) return { label: "Previous litter", tone: "neutral" };

  const available = puppies.filter((puppy) => normalize(puppy.status) === "available").length;
  if (available) return { label: `${available} ${available === 1 ? "puppy" : "puppies"} available`, tone: "available" };
  if (puppies.some((puppy) => normalize(puppy.status) === "waitlist matching")) {
    return { label: "Waitlist matching", tone: "neutral" };
  }
  if (puppies.length && puppies.every((puppy) => normalize(puppy.status) === "waitlist pending")) {
    return { label: "Waitlist Pending", tone: "neutral" };
  }
  if (status.includes("current") && litter?.birthConfirmed && litter?.litterAvailabilityConfirmed && puppies.length === 0) {
    return { label: "Puppies available", tone: "available" };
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

const dollarAmount = /\$\s*\d/;

export function textWithoutDollarAmounts(value) {
  return String(value ?? "")
    .split(/(?<=[.!?])\s+/)
    .map((sentence) => sentence.trim())
    .filter((sentence) => sentence && !dollarAmount.test(sentence))
    .join(" ");
}

export function listWithoutDollarAmounts(values) {
  if (!Array.isArray(values)) return [];
  return values.map((item) => textWithoutDollarAmounts(item)).filter(Boolean);
}

// Previous-litter pages keep the stored price and leave it off the public page.
export function publicPuppyPrice(puppy, litter) {
  if (normalize(litter?.status).includes("previous")) return "";
  return String(puppy?.price ?? "").trim();
}

// Use known puppy prices or an explicitly confirmed litter price. A confirmed
// upcoming litter can show its price while puppy availability is still pending.
export function litterCardPrice(litter, puppies = []) {
  if (normalize(litter?.status).includes("previous")) return null;
  const confirmedLitterPrice = puppies.length === 0 && litter?.litterPriceConfirmed === true;
  // A born upcoming litter with profiles not posted may show its explicitly
  // confirmed price, but must not be advertised as having an available puppy.
  const bornAwaitingProfiles = litter.birthConfirmed === true &&
    litter.publicListingStage === "awaiting-puppy-profiles" &&
    litter.featuredAvailable === false && Array.isArray(litter.puppySlugs) && litter.puppySlugs.length === 0;
  const confirmedUpcomingPrice = confirmedLitterPrice && /planned|upcoming/.test(normalize(litter.status)) &&
    ((litter.pregnancyConfirmed === true && !litter.birthConfirmed) || bornAwaitingProfiles);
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
