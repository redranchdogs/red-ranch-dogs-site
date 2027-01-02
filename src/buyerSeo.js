import { litterPuppyStatus } from "./litterPuppyStatus.js";
import { goHomeAgeSummary } from "./data/brand.js";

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
    description: "You have two years from your deposit date to choose a puppy. After that, you lose your place on the online waitlist and can still use your deposit."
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
  },
  "/puppies": {
    title: "Puppies | Red Ranch Dogs",
    description: "Browse available puppies, current litters, upcoming pairings, previous litters, and breed pages from Red Ranch Dogs."
  },
  "/puppies/previous-litters": {
    title: "Previous Litters | Red Ranch Dogs",
    description: "Browse past Red Ranch Dogs litters by breed, pairing, puppy photo history, size, coat, and color."
  },
  "/puppies/what-comes-with-your-puppy": {
    title: "What Comes With Your Puppy | Red Ranch Dogs",
    description: "See your puppy’s health records, microchip details, starter supplies and genetic guarantee. Learn how we raise and support our puppies."
  },
  "/puppies/coat-traits": {
    title: "Coat Traits | Red Ranch Dogs",
    description: "Learn common doodle coat colors, patterns, markings, and traits used by Red Ranch Dogs families."
  },
  "/puppies/doodle-generations": {
    title: "Doodle Generations Explained | Red Ranch Dogs",
    description: "Understand F1, F1B, F1BB, and multigen doodles, and how Red Ranch Dogs plans for coat, health, temperament, and family fit."
  },
  "/parents": {
    title: "Parent Dogs | Red Ranch Dogs",
    description: "Meet the Red Ranch Dogs mamas and studs behind current and future Goldendoodle, Cavapoo, and Bernedoodle litters."
  },
  "/parents/mamas": {
    title: "Mamas | Red Ranch Dogs",
    description: "Meet the Red Ranch Dogs mamas in the Goldendoodle, Cavapoo, and Bernedoodle programs."
  },
  "/parents/studs": {
    title: "Sires of Red Ranch Litters | Red Ranch Dogs",
    description: "Meet the Red Ranch Dogs studs and outside studs behind our litters. Breeders can also compare studs for breeding in Salado, Texas."
  },
  "/parents/goldendoodle-parents": {
    title: "Goldendoodle Parents | Red Ranch Dogs",
    description: "Meet the Red Ranch Dogs parent dogs connected to Goldendoodle litters."
  },
  "/parents/cavapoo-parents": {
    title: "Cavapoo Parents | Red Ranch Dogs",
    description: "Meet the Red Ranch Dogs parent dogs connected to Cavapoo litters."
  },
  "/parents/bernedoodle-parents": {
    title: "Bernedoodle Parents | Red Ranch Dogs",
    description: "Meet the Red Ranch Dogs parent dogs connected to Bernedoodle litters."
  },
  "/process/how-it-works": {
    title: "How It Works | Red Ranch Dogs",
    description: `Learn how to apply, place a deposit and choose your Red Ranch puppy. ${goHomeAgeSummary}`
  },
  "/process/waitlist": {
    title: "Current Waitlist | Red Ranch Dogs",
    description: "View current public Red Ranch Dogs waitlist positions for Goldendoodles, Cavapoos, and Bernedoodles."
  },
  "/process/faq": {
    title: "FAQ | Red Ranch Dogs",
    description: "Read common Red Ranch Dogs questions about puppies, timing, pickup, and the waitlist."
  },
  "/process/pickup-and-delivery": {
    title: "Puppy Pickup & Delivery | Red Ranch Dogs",
    description: "Review Red Ranch Dogs puppy pickup, travel, and go-home guidance."
  },
  "/stud-services": {
    title: "Dog Stud Services in Salado, Texas | Red Ranch Dogs",
    description: "Compare Bernedoodle, Goldendoodle, Poodle and Cavalier studs. Ask about side-by-side AI in Salado, shipped semen and timing."
  },
  "/stud-services/our-studs": {
    title: "Goldendoodle & Bernedoodle Studs in Texas | Red Ranch Dogs",
    description: "Compare Goldendoodle, Bernedoodle, Poodle and Cavalier King Charles Spaniel studs by weight and breed. View profiles and inquire about a specific dog."
  },
  "/stud-services/reproductive-services": {
    title: "Stud Services in Salado | AI and Shipping | Red Ranch Dogs",
    description: "We help coordinate heat-cycle timing, progesterone updates, side-by-side AI, or shipping details."
  },
  "/stud-services/reproductive-education": {
    title: "Breeding Timing and Progesterone Testing | Red Ranch Dogs",
    description: "Reach out early in the heat cycle. If you have progesterone results, include dates, values, and the machine used."
  },
  "/guardian-program": {
    title: "Guardian Program | Red Ranch Dogs",
    description: "Learn about the Red Ranch Dogs guardian family program near Salado, Texas."
  },
  "/guardian-program/application": {
    title: "Guardian Application | Red Ranch Dogs",
    description: "Apply to become a Red Ranch Dogs guardian family near Salado, Texas."
  },
  "/guardian-program/current-guardian-opportunities": {
    title: "Guardian Opportunities | Red Ranch Dogs",
    description: "Review current Red Ranch Dogs guardian opportunities as they become available."
  },
  "/guardian-program/faq": {
    title: "Guardian FAQ | Red Ranch Dogs",
    description: "Frequently asked questions about the Red Ranch Dogs guardian family program."
  },
  "/about/our-family": {
    title: "Our Family | Red Ranch Dogs",
    description: "Read the family story behind Red Ranch Dogs in Salado, Texas."
  },
  "/about/meet-the-team": {
    title: "Meet the Team | Red Ranch Dogs",
    description: "Meet the Red Ranch Dogs team behind daily puppy care and family communication."
  },
  "/privacy": {
    title: "Privacy Policy | Red Ranch Dogs",
    description: "Review how Red Ranch Dogs collects, uses, and protects information submitted through website forms and everyday communication."
  },
  "/accessibility": {
    title: "Accessibility | Red Ranch Dogs",
    description: "Read how Red Ranch Dogs aims to make this website accessible and how to report a barrier or ask for help."
  }
};

// Keep the full breed details in the description when a long title needs
// just the breed name. Never truncate a pairing, name or reservation label.
function profileTitle(name, breed, suffix) {
  const title = (label) => `${name} | ${label}${suffix} | Red Ranch Dogs`;
  const full = title(breed);
  const short = breed?.match(/\b(Goldendoodle|Cavapoo|Bernedoodle)$/i)?.[1];
  return full.length > 65 && short ? title(short) : full;
}

export function parentSeo(parent) {
  const title = `${parent.name} | Parent Dog | Red Ranch Dogs`;
  const description = parent.description?.replace(/\s+/g, " ").trim() || "";
  const first = description.split(/(?<=[.!?])\s+/)[0];
  const summary = `Meet ${parent.name}, a Red Ranch Dogs ${parent.role || "parent dog"} in Salado, Texas.`;
  if (description.length < 45) return { title, description: summary };
  if (description.length > 160) return { title, description: first.length >= 45 && first.length <= 160 ? first : summary };
  return { title, description };
}

export function puppySeo(puppy) {
  const { tone } = litterPuppyStatus(puppy.status);
  const reserved = tone === "reserved";
  // Never freeze an "available" claim into a search result or invite a stale application.
  const identity = [puppy.gender?.toLowerCase(), puppy.breed, "puppy"].filter(Boolean).join(" ");
  const pairing = puppy.litter ? ` from ${puppy.litter}` : "";
  return {
    title: profileTitle(reserved ? `${puppy.name} (Reserved)` : puppy.name, puppy.breed, reserved ? "" : " Puppy"),
    description: reserved
      ? `${puppy.name} is reserved. See photos of this ${identity}${pairing} or browse available puppies in Salado, Texas.`
      : `Meet ${puppy.name}, a ${identity}${pairing}. See photos and status at Red Ranch Dogs in Salado, Texas.`
  };
}

export function breedSeo(breed) {
  if (breed.slug === "cavapoo-puppies") return {
    title: "Micro Cavapoo breeder in Texas | Red Ranch Dogs",
    description: "Micro Cavapoo breeder in Texas based in Salado, TX. Meet our health-tested parents, see upcoming litters and find out how to join the Cavapoo waitlist."
  };
  if (breed.slug === "goldendoodle-puppies") return {
    title: "Petite Mini Goldendoodle Breeder in Texas | Red Ranch Dogs",
    description: "Meet our Petite Mini and Mini Goldendoodles in Salado, Texas. Compare adult weights and coats, meet health-tested parents and explore upcoming litters."
  };
  if (breed.slug === "bernedoodle-puppies") return {
    title: "Micro Bernedoodle Breeder in Texas | Red Ranch Dogs",
    description: "Our Micro Bernedoodles in Salado, Texas are expected to weigh 15–25 lbs as adults. Meet health-tested parents and see litter plans, pickup and delivery options."
  };
  return {
    title: `${breed.pluralName} in Texas | Red Ranch Dogs`,
    description: `Explore ${breed.name} puppies in Salado, Texas. Compare sizes and coats, meet the parents and see our litter plans and waitlist steps.`
  };
}

export function litterSeo(litter) {
  const past = /previous/i.test(litter.status);
  const planned = /planned|upcoming/i.test(litter.status);
  if (planned && !litter.birthConfirmed && litter.pregnancyConfirmed === false && litter.expectedTiming) {
    return {
      title: profileTitle(litter.name, litter.breed, " Litter"),
      description: `${litter.name} · Planned ${litter.breed} litter in Salado, Texas. ${litter.expectedTiming}. Pregnancy and timing are not yet confirmed.`
    };
  }
  const details = past ? "Look back at this pairing and browse past puppy photos."
    : planned ? "Meet the parents and check estimated timing and waitlist details."
      : "Meet the parents and see puppy updates and go-home dates.";
  return {
    title: profileTitle(litter.name, litter.breed, " Litter"),
    description: `${litter.name} · ${litter.breed} litter at Red Ranch Dogs in Salado, Texas. ${details}`
  };
}

export function pastPuppiesSeo(litter) {
  if (litter.breedSlug === "goldendoodle-puppies" && /previous/i.test(litter.status)) {
    return {
      title: `${litter.name} | Earlier Goldendoodle Photos | Red Ranch Dogs`,
      description: `See photos from ${litter.name}’s earlier Goldendoodle litter and compare them with the puppies born on ${litter.birthDate} in Salado, Texas.`
    };
  }
  return {
    title: `Past Puppies From ${litter.name} | Red Ranch Dogs`,
    description: `See photos of puppies from a previous ${litter.name} litter at Red Ranch Dogs in Salado, Texas.`
  };
}
