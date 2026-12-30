// Plain React so the Node prerender and the interactive page share the same public copy and links.
import { createElement as h, Fragment } from "react";
import { goHomeAgeSummary, pickupAreaSummary } from "./data/brand.js";
import { resolveImageUrl } from "./imageVersions.js";
import { publicParentProfileHref } from "./publicProfileLinks.js";
import { sortPuppiesByBirthOrder } from "./puppyBirthOrder.js";
import { compareUpcomingLitters } from "./upcomingLitterOrder.js";

const breedSlug = "goldendoodle-puppies";
const hub = "/puppies/goldendoodle-puppies";
const directory = "/parents/goldendoodle-parents";
const link = (Link, href, label) => h(Link, { href, className: "golden-link" }, label);

export function GoldendoodleLink({ Link = "a", route, parent, litters }) {
  const anchor = label => link(Link, hub, label);
  if (route === "/") return h("p", { className: "golden-home-link" },
    "How big will your puppy get? ", anchor("Compare our Goldendoodle sizes and litters"), ".");
  if (route === directory || parent?.breedSlug === breedSlug || (parent && litters.some(litter =>
    litter.breedSlug === breedSlug && [litter.mamaSlug, litter.studSlug].includes(parent.slug)))) {
    return h("p", null, "See ", anchor("Goldendoodle puppies and litters"), " and compare adult weight estimates by pairing.");
  }
  if (route === "/puppies/coat-traits") return h("p", null, "See how coats vary among ", anchor("our Goldendoodle puppies"), ".");
  if (route === "/puppies/doodle-generations") return h("p", null,
    "We primarily raise multigenerational Goldendoodles. ", anchor("Meet our Goldendoodle puppies"), " and their parents.");
  return null;
}

function family(litter, puppies) {
  return sortPuppiesByBirthOrder(puppies.filter(p => p.litterSlug === litter.slug), puppies);
}

function completeLitter(litter, pups, status) {
  return litter.puppySlugs?.length > 0 && litter.puppySlugs.length === pups.length &&
    litter.puppySlugs.every(slug => pups.some(p => p.slug === slug && p.status === status));
}

export function GoldendoodleLitters({ Link = "a", litters, puppies, guide }) {
  const records = litters.filter(litter => litter.breedSlug === breedSlug);
  const current = records.filter(litter => /current/i.test(litter.status));
  const upcoming = records.filter(litter => /planned|upcoming/i.test(litter.status)).sort(compareUpcomingLitters);
  function pairing(litter, stage) {
    const pups = family(litter, puppies);
    const note = completeLitter(litter, pups, "Reserved") ? "Fully reserved"
      : completeLitter(litter, pups, "Waitlist Pending") ? "Waitlist pending" : "";
    return h("article", { key: litter.slug },
      h("h3", null, link(Link, "/litters/" + litter.slug, litter.name)),
      h("p", null, [stage, litter.breed, note].filter(Boolean).join(" · ")),
      litter.expectedSize && h("p", null, "Estimated adult weight ", litter.expectedSize));
  }
  return h("section", { className: "breed-next-step golden-pairings" },
    h("h2", null, "Goldendoodle litters"),
    current.map(litter => pairing(litter, "Current")),
    upcoming.map(litter => pairing(litter, "Upcoming")),
    !current.length && !upcoming.length && h("p", null, "Ask us about timing for the next litter."),
    h("nav", { className: "breed-browse", "aria-label": "Explore Goldendoodle puppies" },
      guide.links.map(({ href, label }) => h(Link, { key: href, href }, label))));
}

// These are reviewed portraits. Only show them while both public records still
// match and the litter is historical. Never substitute an unreviewed lead photo.
const portraits = new Map([
  ["lulu-bram-fall-2026", "penn"],
  ["whitley-wyatt-november-2026", "whitley-liberty"],
  ["georgia-waylon-may-2026", "firecracker"]
]);

function pastExample(litter, puppies, Link, photoProps) {
  const pups = family(litter, puppies);
  const pup = pups.find(p => p.slug === portraits.get(litter.slug));
  const src = resolveImageUrl(pup?.mainPhoto);
  if (!src?.startsWith("/images/puppies/") || /collar|placeholder|coming-soon/i.test(src)) {
    return h("article", { key: litter.slug }, link(Link, "/litters/" + litter.slug, litter.name));
  }
  return h("article", { key: litter.slug },
    h("img", { loading: "lazy", ...photoProps(src, "goldenPortrait"), src, alt: pup.name + " from " + litter.name }),
    h("h3", null, link(Link, "/puppies/" + pup.slug, pup.name)),
    h("p", null, link(Link, "/litters/" + litter.slug, litter.name)),
    h("p", null, litter.breed),
    litter.expectedSize && h("p", null, "Est. adult weight ", litter.expectedSize),
    completeLitter(litter, pups, "Reserved") && h("p", null, "Fully reserved"));
}

export function GoldendoodleGuide({ Link = "a", guide, litters, parents, puppies, photoProps }) {
  const records = litters.filter(litter => litter.breedSlug === breedSlug);
  const past = records.filter(litter => /previous/i.test(litter.status));
  const examples = Array.from(portraits.keys()).map(slug => past.find(l => l.slug === slug)).filter(Boolean);
  const featured = new Set(records.filter(l => /current|planned|upcoming/i.test(l.status) || examples.includes(l) ||
    "/litters/" + l.slug === guide.example?.href).flatMap(l => [l.mamaSlug, l.studSlug]));
  const dogs = parents.filter(p => featured.has(p.slug) && publicParentProfileHref(p, parents));
  const hasEmbark = p => [...(p.healthTestingLinks || []), ...(p.geneticTestingLinks || [])]
    .some(url => /^https:\/\/my\.embarkvet\.com\//i.test(url));
  function profiles(group, text) {
    return group.length > 0 && h("p", null, text, group.map((p, i) =>
      h(Fragment, { key: p.slug }, i ? (i === group.length - 1 ? " and " : ", ") : "",
        link(Link, "/parents/" + p.slug, p.name))), ".");
  }
  const anchor = (href, label) => link(Link, href, label);
  return h(Fragment, null,
    h("section", { className: "golden-section breed-priority-section" },
      h("h2", null, "How to compare Goldendoodle puppies"),
      h("p", null, "If you have a weight limit at home, ",
        anchor("/puppy-guide/micro-and-mini-doodle-size-estimates", "see how to read a size estimate"), " before choosing a litter."),
      h("p", null, "Most Red Ranch Goldendoodles are multigen. Puppies in the same litter can have different coats. Compare ",
        anchor("/puppies/doodle-generations", "doodle generations"), " for ancestry and ",
        anchor("/puppies/coat-traits", "coat traits"), " for examples of texture and markings.")),
    h("section", { className: "golden-section" },
      h("h2", null, "Parents and health testing"),
      h("p", null, guide.health),
      profiles(dogs.filter(hasEmbark), "Find Embark genetic health screening on the profiles for "),
      profiles(dogs.filter(p => !hasEmbark(p)), "Ask us for the latest records for "),
      anchor(directory, "Meet our Goldendoodle parents")),
    h("section", { className: "golden-section" },
      h("h2", null, "Past Goldendoodle puppies"),
      h("section", { className: "golden-portraits", "aria-label": "Puppy portraits by size" }, examples.map(litter => pastExample(litter, puppies, Link, photoProps))),
      h("nav", { className: "breed-browse", "aria-label": "More past Goldendoodle litters" },
        past.filter(l => !examples.includes(l)).map(l => h(Link, { key: l.slug, href: "/litters/" + l.slug }, l.name)),
        anchor("/previous-litters-goldendoodles", "All past Goldendoodle litters"))),
    h("section", { className: "golden-section" },
      h("h2", null, "From application to pickup"),
      h("ol", null,
        h("li", null, "Review ", anchor("/process/pricing", "Goldendoodle pricing"), " and tell us your preferred size and timing on the ",
          anchor("/apply?breed=goldendoodle-puppies", "puppy application"), "."),
        h("li", null, "After approval, a deposit holds your place on the ", anchor("/process/application-and-waitlist", "Goldendoodle waitlist"),
          ". We contact families in deposit order. You can choose a litter or pass and keep your spot."),
        h("li", null, goHomeAgeSummary, " ", pickupAreaSummary, " ", anchor("/process/pickup-and-delivery", "Plan pickup or delivery"), "."))));
}
