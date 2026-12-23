import { litterPuppyStatus } from "./litterPuppyStatus.js";

// Keep initial search snippets and client-side navigation on the same public copy.
export const buyerPageSeo = {
  "/": {
    title: "Red Ranch Dogs | Goldendoodle, Cavapoo & Bernedoodle Puppies in Texas",
    description: "Country-raised Goldendoodle, Cavapoo, and Bernedoodle puppies from Red Ranch Dogs in Salado, Texas."
  },
  "/puppies/available": {
    title: "Available Puppies in Texas | Red Ranch Dogs",
    description: "See which puppies are available at Red Ranch Dogs in Salado, Texas. Check photos, expected adult size and go-home timing before you apply."
  },
  "/puppies/current-litters": {
    title: "Current Doodle Litters in Texas | Red Ranch Dogs",
    description: "Follow our current litters in Salado, Texas. See puppy photos, reservation status, expected adult size and estimated go-home dates."
  },
  "/puppies/upcoming-litters": {
    title: "Upcoming Doodle Litters in Texas | Red Ranch Dogs",
    description: "Explore upcoming litters at Red Ranch Dogs in Salado, Texas. Meet the parents and compare estimated birth dates and go-home windows."
  },
  "/process": {
    title: "Getting Your Puppy | Red Ranch Dogs",
    description: "Follow the Red Ranch Dogs puppy journey from application and waitlist through go-home preparation, pickup and delivery."
  },
  "/process/pricing": {
    title: "Puppy Pricing in Texas | Red Ranch Dogs",
    description: "See what a puppy costs at Red Ranch Dogs, how the deposit works and what comes home with your puppy."
  },
  "/process/application-and-waitlist": {
    title: "How the Puppy Waitlist Works | Red Ranch Dogs",
    description: "Understand Red Ranch Dogs deposits, breed waitlist order, litter updates, puppy picks, passing, and current public positions."
  },
  "/apply": {
    title: "Apply for a Puppy | Red Ranch Dogs",
    description: "Submit a Red Ranch Dogs puppy application for Goldendoodle, Cavapoo, and Bernedoodle availability in Texas."
  },
  "/contact": {
    title: "Contact Red Ranch Dogs | Salado, Texas",
    description: "Contact Red Ranch Dogs in Salado, Texas by phone, text, email, or online form."
  },
  "/about": {
    title: "About | Red Ranch Dogs",
    description: "Learn about the Red Ranch Dogs family, team, reviews, and contact information."
  },
  "/about/reviews": {
    title: "Red Ranch Dogs Reviews | Texas Doodle Families",
    description: "Read Red Ranch Dogs reviews and family testimonials from Goldendoodle, Cavapoo, and Bernedoodle puppy families."
  },
  "/stop-the-marking": {
    title: "Stop Indoor Marking Guide | Red Ranch Dogs",
    description: "A practical Red Ranch Dogs marking reset guide for preventing indoor marks and rebuilding an outdoor potty routine."
  },
  "/previous-litters-goldendoodles": {
    title: "Previous Goldendoodle Litters | Red Ranch Dogs",
    description: "Browse previous Red Ranch Dogs Goldendoodle litters."
  },
  "/previous-litters-bernedoodles": {
    title: "Previous Bernedoodle Litters | Red Ranch Dogs",
    description: "Browse previous Red Ranch Dogs Bernedoodle litters."
  },
  "/previous-litters-cavapoos": {
    title: "Previous Cavapoo Litters | Red Ranch Dogs",
    description: "Browse previous Red Ranch Dogs Cavapoo litters."
  }
};

export function puppySeo(puppy) {
  const { tone } = litterPuppyStatus(puppy.status);
  const reserved = tone === "reserved";
  // Never freeze an "available" claim into a search result or invite a stale application.
  const identity = [puppy.gender?.toLowerCase(), puppy.breed, "puppy"].filter(Boolean).join(" ");
  const pairing = puppy.litter ? ` from ${puppy.litter}` : "";
  return {
    title: `${puppy.name}${reserved ? " (Reserved)" : ""} | ${puppy.breed} Puppy | Red Ranch Dogs`,
    description: reserved
      ? `${puppy.name} is reserved. See photos of this ${identity}${pairing} or browse available puppies at Red Ranch Dogs in Salado, Texas.`
      : `Meet ${puppy.name}, a ${identity}${pairing}. Check the latest status and see photos at Red Ranch Dogs in Salado, Texas.`
  };
}

export function breedSeo(breed) {
  return {
    title: `${breed.pluralName} in Texas | Red Ranch Dogs`,
    description: `Explore ${breed.name} puppies in Salado, Texas. Compare sizes and coats, meet the parents and see our litter plans and waitlist steps.`
  };
}

export function litterSeo(litter) {
  const past = /previous/i.test(litter.status);
  const planned = /planned|upcoming/i.test(litter.status);
  const details = past ? "Look back at this pairing and browse past puppy photos."
    : planned ? "Meet the parents and check estimated timing and waitlist details."
      : "Meet the parents and see the latest puppy updates and go-home timing.";
  return {
    title: `${litter.name} | ${litter.breed} Litter | Red Ranch Dogs`,
    description: `${litter.name} · ${litter.breed} litter at Red Ranch Dogs in Salado, Texas. ${details}`
  };
}
