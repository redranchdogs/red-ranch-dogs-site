import { allPuppiesSelected, canApplyForPuppy } from "./litterDisplay.js";

const normalize = (value) => String(value || "").trim().toLowerCase();

export function listsAvailablePuppies(litter) {
  return normalize(litter?.status) === "current litter" &&
    (litter.featuredAvailable === true || litter.availableDisplayMode === "current-litters");
}

// Homepage and Available Puppies read puppy.status. A record appears on those
// pages only when that status is available and its litter is approved for the
// list. Reserved, matched, waitlist pending, sold, and gone-home puppies drop
// off both pages. Litter pages and profile links do not use this filter.
export function listsOnAvailablePuppyPages(puppy, litter) {
  return canApplyForPuppy(puppy, litter) && listsAvailablePuppies(litter);
}

export function litterCardPhoto(litter) {
  return litter.parentPairingImage || litter.image || litter.weeklyUpdateGallery?.[0];
}

// A litter-wide confirmation is for the stage before individual profiles exist.
// If expected profiles are missing, the remaining records cannot confirm an opening.
export function confirmedBeforeProfiles(litter, puppies) {
  return normalize(litter?.status) === "current litter" && litter.birthConfirmed &&
    litter.litterAvailabilityConfirmed && !litter.puppySlugs?.length && !puppies.length;
}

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
  if (confirmedBeforeProfiles(litter, puppies)) {
    return { label: "Puppies available", tone: "available" };
  }
  if (allPuppiesSelected(litter, puppies)) {
    return { label: "Fully reserved", tone: "reserved" };
  }
  if (status.includes("current") || litter?.birthConfirmed || puppies.length) {
    return { label: "Availability pending", tone: "neutral" };
  }
  return { label: fallbackLabel || "Planning", tone: "neutral" };
}

const dollarAmount = /\$\s*\d/;

// Keep historical facts, including a puppy's waitlist match. A dated invitation
// to join this litter's waitlist no longer applies once it is archived.
export function archiveText(value) {
  return String(value ?? "")
    .split(/(?<=[.!?])\s+/)
    .map((sentence) => sentence.trim())
    .filter(sentence => sentence && !dollarAmount.test(sentence) && !/\bjoin(?:ing)?\b[^.!?]*\bwaitlist\b/i.test(sentence))
    .join(" ");
}

export function archiveNotes(values) {
  if (!Array.isArray(values)) return [];
  return values.map(archiveText).filter(Boolean);
}

// Legacy archive profiles have no public litters.json record. A price needs
// a current litter even when the profile and its old price are still on file.
export function publicPuppyPrice(puppy, litter) {
  if (normalize(litter?.status) !== "current litter") return "";
  return String(puppy?.price ?? "").trim();
}

// A confirmed price can be shown without implying any puppy is available.
export function litterCardPrice(litter, puppies = []) {
  const status = normalize(litter?.status);
  if (status.includes("previous")) return null;
  const onlyPendingPuppies = puppies.length > 0 && puppies.every((puppy) => normalize(puppy.status) === "pending");
  const confirmedLitterPrice = (puppies.length === 0 || onlyPendingPuppies) && litter?.litterPriceConfirmed === true;
  const bornAwaitingProfiles = litter.birthConfirmed === true &&
    litter.publicListingStage === "awaiting-puppy-profiles" &&
    litter.featuredAvailable === false && Array.isArray(litter.puppySlugs) && litter.puppySlugs.length === 0;
  const confirmedPendingPrice = confirmedLitterPrice && (
    (/planned|upcoming/.test(status) && litter.pregnancyConfirmed === true && !litter.birthConfirmed) ||
    (status.includes("current") && bornAwaitingProfiles && !litter.litterAvailabilityConfirmed) ||
    (status.includes("current") && onlyPendingPuppies && litter.featuredAvailable === false && !litter.litterAvailabilityConfirmed)
  );
  if (!confirmedPendingPrice && litterCardAvailability(litter, puppies).tone !== "available") return null;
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
    ? { label: confirmedLitterPrice && !confirmedPendingPrice ? "Litter price" : "Puppy price", value: format(min), isRange: false }
    : { label: "Price range", value: `${format(min)}–${format(max)}`, isRange: true };
}
