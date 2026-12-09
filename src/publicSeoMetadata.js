const staticMeta = new Map([
  ["/", ["Texas Doodle Puppies | Red Ranch Dogs", "Meet Goldendoodle, Cavapoo, and Bernedoodle puppies raised by Red Ranch Dogs in Salado, Texas. Browse our litters and see how to apply."]],
  ["/puppies", ["Doodle Puppies | Red Ranch Dogs", "Browse available puppies, current litters, upcoming pairings, previous litters, and breed pages from Red Ranch Dogs."]],
  ["/puppies/available", ["Available Puppies in Texas | Red Ranch Dogs", "Check which Red Ranch Dogs puppies are available, browse their photos, and learn how to apply for a puppy in Salado, Texas."]],
  ["/puppies/current-litters", ["Current Litters | Red Ranch Dogs", "Meet current Red Ranch Dogs litters in Texas. See parent pairings, weekly puppy photos, go-home timing, and availability by litter."]],
  ["/puppies/upcoming-litters", ["Upcoming Litters | Red Ranch Dogs", "Explore upcoming Red Ranch Dogs litters by breed. See planned parent pairings, expected timing, and how to join a breed waitlist."]],
  ["/puppies/previous-litters", ["Previous Litters | Red Ranch Dogs", "Explore previous Goldendoodle, Cavapoo, and Bernedoodle litters at Red Ranch Dogs, with photos, parent pairings, and links to current puppies."]],
  ["/puppies/what-comes-with-your-puppy", ["What Comes With Your Puppy | Red Ranch Dogs", "Review what comes home with each Red Ranch Dogs puppy, including records, starter guidance, and go-home basics."]],
  ["/puppies/coat-traits", ["Coat Traits | Red Ranch Dogs", "Learn common doodle coat colors, patterns, markings, and traits used by Red Ranch Dogs families."]],
  ["/puppies/doodle-generations", ["Doodle Generations Explained | Red Ranch Dogs", "Understand F1, F1B, F1BB, and multigen doodles, and why pairing choices matter at Red Ranch Dogs."]],
  ["/parents", ["Parent Dogs | Red Ranch Dogs", "Meet the Red Ranch Dogs mamas and studs behind current and future Goldendoodle, Cavapoo, and Bernedoodle litters."]],
  ["/parents/mamas", ["Mamas | Red Ranch Dogs", "Meet the Red Ranch Dogs mamas in the Goldendoodle, Cavapoo, and Bernedoodle programs."]],
  ["/parents/studs", ["Studs | Red Ranch Dogs", "Meet the Red Ranch Dogs studs and outside studs used in current and future pairings."]],
  ["/parents/goldendoodle-parents", ["Goldendoodle Parents | Red Ranch Dogs", "Meet the Red Ranch Dogs parent dogs connected to Goldendoodle litters."]],
  ["/parents/cavapoo-parents", ["Cavapoo Parents | Red Ranch Dogs", "Meet the Red Ranch Dogs parent dogs connected to Cavapoo litters."]],
  ["/parents/bernedoodle-parents", ["Bernedoodle Parents | Red Ranch Dogs", "Meet the Red Ranch Dogs parent dogs connected to Bernedoodle litters."]],
  ["/process", ["Process | Red Ranch Dogs", "Review applications, waitlist details, FAQs, pickup, and delivery guidance from Red Ranch Dogs."]],
  ["/process/how-it-works", ["How It Works | Red Ranch Dogs", "See the Red Ranch Dogs puppy process from application through waitlist matching, puppy picks, and go-home day."]],
  ["/process/pricing", ["Pricing | Red Ranch Dogs", "Review what families can expect before joining the Red Ranch Dogs waitlist."]],
  ["/process/application-and-waitlist", ["Application & Waitlist | Red Ranch Dogs", "Learn how the Red Ranch Dogs puppy application and breed waitlists work."]],
  ["/process/waitlist", ["Current Waitlist | Red Ranch Dogs", "See public Red Ranch Dogs waitlist guidance and how families are contacted for breed matches."]],
  ["/process/faq", ["Puppy FAQ | Red Ranch Dogs", "Find answers to common questions about Red Ranch Dogs puppies, applications, waitlist timing, coat traits, and pickup day in Texas."]],
  ["/process/pickup-and-delivery", ["Puppy Pickup & Delivery | Red Ranch Dogs", "Review Red Ranch Dogs puppy pickup, travel, and go-home guidance."]],
  ["/stud-services", ["Dog Stud Services in Texas | Red Ranch Dogs", "Meet Red Ranch Dogs studs and explore stud services, reproductive support, and practical breeding timing resources in Salado, Texas."]],
  ["/stud-services/our-studs", ["Our Studs | Red Ranch Dogs", "Meet the Red Ranch Dogs studs used for in-house and breeder-support pairings."]],
  ["/stud-services/reproductive-services", ["Reproductive Services | Red Ranch Dogs", "Review Red Ranch Dogs reproductive service support for breeders."]],
  ["/stud-services/reproductive-education", ["Reproductive Education | Red Ranch Dogs", "Read breeder education resources from Red Ranch Dogs."]],
  ["/guardian-program", ["Guardian Program | Red Ranch Dogs", "Learn about the Red Ranch Dogs guardian family program near Salado, Texas."]],
  ["/guardian-program/application", ["Guardian Application | Red Ranch Dogs", "Start the Red Ranch Dogs guardian family application."]],
  ["/guardian-program/current-guardian-opportunities", ["Guardian Opportunities | Red Ranch Dogs", "See current Red Ranch Dogs guardian family opportunities."]],
  ["/guardian-program/faq", ["Guardian FAQ | Red Ranch Dogs", "Read common questions about the Red Ranch Dogs guardian family program."]],
  ["/about", ["About Red Ranch Dogs | Salado, Texas", "Meet the family and team behind Red Ranch Dogs in Salado, Texas, and read about how they care for parent dogs and raise puppies."]],
  ["/about/our-family", ["Our Family | Red Ranch Dogs", "Meet the family behind Red Ranch Dogs in Salado, Texas."]],
  ["/about/meet-the-team", ["Meet the Team | Red Ranch Dogs", "Meet the people helping keep puppy care, parent dog care, communication, and updates moving at Red Ranch Dogs."]],
  ["/about/reviews", ["Reviews | Red Ranch Dogs", "Read Red Ranch Dogs reviews and family experiences."]],
  ["/contact", ["Contact | Red Ranch Dogs", "Contact Red Ranch Dogs about puppies, current litters, waitlists, guardian families, or stud services."]],
  ["/privacy", ["Privacy Policy | Red Ranch Dogs", "Read the Red Ranch Dogs website privacy policy."]],
  ["/apply", ["Apply for a Puppy | Red Ranch Dogs", "Apply for a Goldendoodle, Cavapoo, or Bernedoodle puppy from Red Ranch Dogs in Texas. Tell us about your household, breed preference, and timing."]],
  ["/previous-litters-goldendoodles", ["Previous Goldendoodle Litters | Red Ranch Dogs", "Browse previous Red Ranch Dogs Goldendoodle litters."]],
  ["/previous-litters-bernedoodles", ["Previous Bernedoodle Litters | Red Ranch Dogs", "Browse previous Red Ranch Dogs Bernedoodle litters."]],
  ["/previous-litters-cavapoos", ["Previous Cavapoo Litters | Red Ranch Dogs", "Browse previous Red Ranch Dogs Cavapoo litters."]],
  ["/stop-the-marking", ["Stop the Marking | Red Ranch Dogs", "A Red Ranch Dogs resource page for dog marking guidance."]]
]);

export const staticSeoRoutes = [...staticMeta.keys()];

export function staticMetadataFor(route) {
  return staticMeta.get(route);
}

export function cleanSeoCopy(value) {
  return String(value ?? "")
    .replace(/\s*[–—]\s*/g, " - ")
    .replace(/\s+/g, " ")
    .trim();
}

export function hasPublicPrice(value) {
  return /[$€£]\s*\d|\b(?:USD\s*\d|\d+(?:[.,]\d+)*\s*(?:USD|dollars?)\b)/i.test(value ?? "");
}

export function seoDescription(value, fallback) {
  const copy = cleanSeoCopy(value);
  if (!copy || hasPublicPrice(copy)) return cleanSeoCopy(fallback);
  if (copy.length <= 160) return copy;
  const firstSentence = copy.split(/(?<=[.!?])\s+/)[0];
  if (firstSentence.length >= 65 && firstSentence.length <= 160) return firstSentence;
  return cleanSeoCopy(fallback);
}

export function seoTitle(title, shortTitle = title) {
  const copy = cleanSeoCopy(title);
  return copy.length <= 60 ? copy : cleanSeoCopy(shortTitle);
}
