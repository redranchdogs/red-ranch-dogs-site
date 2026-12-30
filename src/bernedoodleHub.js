// Shared by the initial HTML and the interactive breed page.
import { createElement as h, Fragment } from "react";
import { resolveImageUrl } from "./imageVersions.js";
import { publicParentProfileHref } from "./publicProfileLinks.js";
import { sortPuppiesByBirthOrder } from "./puppyBirthOrder.js";
import { compareUpcomingLitters } from "./upcomingLitterOrder.js";

const slug = "bernedoodle-puppies";
const directory = "/parents/bernedoodle-parents";
const archive = "/previous-litters-bernedoodles";
const link = (Link, href, label) => h(Link, { href, className: "golden-link" }, label);
const backLinks = new Map([
  [directory, "Bernedoodle puppies and litter plans"],
  [archive, "Upcoming Bernedoodle litters and adult sizes"],
  ["/process/pricing", "Compare Micro and Mini Bernedoodles"],
  ["/process/how-it-works", "Explore Bernedoodle sizes and litter plans"]
]);

export function BernedoodleLink({ Link = "a", route, parent, litters }) {
  const related = parent && litters.some(litter => litter.breedSlug === slug &&
    [litter.mamaSlug, litter.studSlug].includes(parent.slug));
  const label = related ? "Bernedoodle puppies and litter plans" : backLinks.get(route);
  return label ? h("p", null, link(Link, "/puppies/" + slug, label)) : null;
}

export function BernedoodleLitters({ Link = "a", litters, guide }) {
  const records = litters.filter(litter => litter.breedSlug === slug);
  const current = records.filter(litter => /current/i.test(litter.status));
  const upcoming = records.filter(litter => /planned|upcoming/i.test(litter.status)).sort(compareUpcomingLitters);
  function pairing(litter, planned) {
    return h("article", { key: litter.slug },
      h("h2", null, link(Link, "/litters/" + litter.slug, litter.name)),
      h("p", null, planned ? "Upcoming litter" : "Current litter"),
      planned && litter.expectedTiming && h("p", null, h("strong", null, litter.expectedTiming)),
      planned && h("p", null, litter.availabilitySummary),
      !planned && h("p", null, litter.breed));
  }
  return h("section", { className: "breed-next-step golden-pairings" },
    current.map(litter => pairing(litter, false)),
    upcoming.map(litter => pairing(litter, true)),
    h("nav", { className: "breed-browse", "aria-label": "Explore Bernedoodle puppies" },
      guide.links.map(({ href, label }) => h(Link, { key: href, href }, label)),
      link(Link, "/apply?breed=" + slug, "Apply for a Bernedoodle")));
}

export function BernedoodleGuide({ Link = "a", litters, parents, puppies, tillyRedford, photoProps }) {
  const records = litters.filter(litter => litter.breedSlug === slug);
  const profiles = new Set(records.flatMap(litter => [litter.mamaSlug, litter.studSlug]));
  const dogs = parents.filter(parent => profiles.has(parent.slug) && publicParentProfileHref(parent, parents) &&
    [...(parent.healthTestingLinks || []), ...(parent.geneticTestingLinks || [])]
      .some(url => /^https:\/\/my\.embarkvet\.com\//i.test(url)));
  const past = records.find(litter => litter.slug === "kylie-ranger-late-summer-2026" && /previous/i.test(litter.status));
  // Only use the reviewed week-six portraits. Missing ranks retain public source order.
  const portraits = past ? sortPuppiesByBirthOrder(puppies.filter(p => p.litterSlug === past.slug &&
    p.breedSlug === slug && past.puppySlugs?.includes(p.slug)), puppies).slice(0, 2).filter(p =>
    p.mainPhoto === "/images/puppies/kylie-2026-week-6/" + p.slug + "-week-6-01.webp") : [];
  const anchor = (href, label) => link(Link, href, label);
  return h(Fragment, null,
    h("section", { className: "golden-section breed-priority-section" },
      h("h2", null, "How to compare Bernedoodle puppies"),
      h("p", null, "Compare ", anchor("/puppies/coat-traits", "wavy and curly coats"), " and see ",
        anchor("/puppy-guide/micro-and-mini-doodle-size-estimates", "how we estimate adult size"), "."),
      h("nav", { className: "breed-browse", "aria-label": "Planning for a Bernedoodle" },
        anchor("/process/pricing", "Bernedoodle pricing"), anchor("/process/how-it-works", "From application to pickup")),
      dogs.length > 0 && h("p", null, "Embark genetic health screening for ",
        dogs.map((dog, i) => h(Fragment, { key: dog.slug }, i ? (i === dogs.length - 1 ? " and " : ", ") : "",
          h("span", { className: "bernedoodle-parent" }, anchor("/parents/" + dog.slug, dog.name),
            /\d/.test(dog.weight) && " (" + dog.weight + ")"))), "."),
      anchor(directory, "Meet our Bernedoodle parents")),
    h("section", { className: "golden-section" },
      h("h2", null, "Past Bernedoodle puppies"),
      past && h("p", null, anchor("/litters/" + past.slug, past.name), " · ", past.breed),
      portraits.length > 0 && h("nav", { className: "bernedoodle-portraits", "aria-label": past.name + " puppy portraits" }, portraits.map(p => {
        const src = resolveImageUrl(p.mainPhoto);
        return h(Link, { key: p.slug, href: "/puppies/" + p.slug, className: "golden-link" },
          h("img", { loading: "lazy", ...photoProps(src, "bernedoodlePortrait"), src, alt: p.name + " from " + past.name }), p.name);
      })),
      tillyRedford?.group === "Bernedoodles" && h("p", null, anchor("/tilly-redford", tillyRedford.name), " · ", tillyRedford.breed),
      anchor(archive, "All past Bernedoodle litters")));
}
