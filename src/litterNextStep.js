import { litterCardAvailability } from "./litterCardAvailability.js";

export const applicationIntroCopy = "We’ll review your application and contact you about availability and next steps. Applying does not reserve a puppy or create a waitlist position.";

const normalizedStatus = (value = "") => String(value).trim().toLowerCase();
const isCurrentLitter = (litter) => normalizedStatus(litter?.status).includes("current");
const isPreviousLitter = (litter) => normalizedStatus(litter?.status).includes("previous");
const isPlannedLitter = (litter) => {
  const status = normalizedStatus(litter?.status);
  return status.includes("planned") || status.includes("upcoming");
};
const isAvailablePuppy = (puppy) => normalizedStatus(puppy?.status) === "available";
const isReservedPuppy = (puppy) => ["reserved", "matched"].includes(normalizedStatus(puppy?.status));

export function litterApplicationMode(litter, puppies = []) {
  if (isPreviousLitter(litter) || (isPlannedLitter(litter) && /waitlist is full/i.test(litter?.availabilityNote || ""))) {
    return "future";
  }
  const { tone } = litterCardAvailability(litter, puppies);
  if (tone === "reserved") return "future";
  return isCurrentLitter(litter) && tone === "available" ? "available" : "waitlist";
}

// Public next step only. Price amounts stay on the litter facts, not in this copy.
export function litterNextStep(litter, puppies = [], breedSlug = "") {
  const mode = litterApplicationMode(litter, puppies);
  const availableCount = puppies.filter(isAvailablePuppy).length;
  const fullyReserved = puppies.length > 0 && puppies.filter(isReservedPuppy).length === puppies.length;
  const puppyListId = !isPreviousLitter(litter) && litter?.slug === "beatrix-enzo-planned-2026" ? "beatrix-puppies" : "litter-puppies";
  const browseHash = mode === "available" && availableCount > 0 ? `#${puppyListId}` : "";
  const litterApplicationHref = `/apply?litter=${encodeURIComponent(litter?.slug || "")}`;

  if (isPreviousLitter(litter)) {
    return {
      href: "/apply",
      label: "Apply for a Future Litter",
      copy: "This is a previous litter. You can apply for a future pairing.",
      browseHash: ""
    };
  }

  if (mode === "future") {
    return {
      href: breedSlug ? `/apply?breed=${encodeURIComponent(breedSlug)}` : "/apply",
      label: "Apply for a Future Litter",
      copy: fullyReserved
        ? "This litter is fully reserved. We can help you find a future pairing."
        : "This litter’s waitlist is full. Apply to hear about future pairings.",
      browseHash: ""
    };
  }

  if (mode === "available") {
    return {
      href: litterApplicationHref,
      label: "Apply for a Puppy",
      copy: browseHash
        ? "Tell us which puppy you’re interested in, or ask us to help you find a fit."
        : "Puppies are available. Individual profiles are being prepared.",
      browseHash
    };
  }

  return {
    href: litterApplicationHref,
    label: "Apply for the Waitlist",
    copy: "Apply to join the waitlist for this litter. Puppy selection depends on availability.",
    browseHash: ""
  };
}
