import fs from "node:fs";
import { URL } from "node:url";
import { guidePath, guideArticles, articlePath } from "../src/data/puppyGuide.js";
import { applyBarnLitterContent, publicWebsitePuppy, readBuildBarnLitterContent } from "./barn-litter-content.mjs";
export { canonicalUrl as routeUrl, siteOrigin } from "../src/siteUrls.js";

function readData(name) {
  return JSON.parse(fs.readFileSync(new URL(`../src/data/${name}.json`, import.meta.url), "utf8"));
}

function isPublic(record) {
  const visibility = String(record.visibility || "public").trim().toLowerCase();
  return visibility !== "hidden" && visibility !== "private";
}

export const breedProfiles = readData("breeds").filter(isPublic);
export const { litters, puppies } = applyBarnLitterContent(
  readData("litters").filter(isPublic),
  readData("puppies").filter(isPublic).map(publicWebsitePuppy),
  readBuildBarnLitterContent()
);
export const parents = readData("parents").filter(isPublic);

// Match the archive pages' publication rules in siteData.js.
const archiveGroups = new Set(["Goldendoodles", "Bernedoodles", "Cavapoos"]);
const previousLitters = readData("previousLitters").filter((litter) =>
  litter.visibility === "public" && archiveGroups.has(litter.group)
);

const staticRoutes = [
  "/",
  "/puppies",
  "/puppies/available",
  "/puppies/current-litters",
  "/puppies/upcoming-litters",
  "/puppies/previous-litters",
  "/puppies/what-comes-with-your-puppy",
  "/puppies/coat-traits",
  "/puppies/doodle-generations",
  "/parents",
  "/parents/mamas",
  "/parents/studs",
  "/parents/goldendoodle-parents",
  "/parents/cavapoo-parents",
  "/parents/bernedoodle-parents",
  "/process",
  "/process/how-it-works",
  "/process/pricing",
  "/process/application-and-waitlist",
  "/process/waitlist",
  "/process/faq",
  "/process/pickup-and-delivery",
  "/stud-services",
  "/stud-services/our-studs",
  "/stud-services/reproductive-services",
  "/stud-services/reproductive-education",
  "/guardian-program",
  "/guardian-program/application",
  "/guardian-program/current-guardian-opportunities",
  "/guardian-program/faq",
  "/about",
  "/about/our-family",
  "/about/meet-the-team",
  "/about/reviews",
  "/contact",
  "/privacy",
  "/apply",
  "/previous-litters-goldendoodles",
  "/previous-litters-bernedoodles",
  "/previous-litters-cavapoos",
  "/stop-the-marking",
];

export const canonicalRoutes = [...new Set([
  ...staticRoutes,
  guidePath,
  ...guideArticles.map(articlePath),
  ...breedProfiles.map((breed) => breed.route),
  ...puppies.map((puppy) => `/puppies/${puppy.slug}`),
  ...litters.map((litter) => `/litters/${litter.slug}`),
  ...litters
    .filter((litter) => litter.pastPuppyGallery?.images?.length)
    .map((litter) => `/litters/${litter.slug}/past-puppies`),
  ...parents.map((parent) => `/parents/${parent.slug}`),
  ...previousLitters.map((litter) => litter.href)
])];

for (const route of canonicalRoutes) {
  if (typeof route !== "string" || !/^\/(?:[a-z0-9-]+(?:\/[a-z0-9-]+)*)?$/.test(route)) {
    throw new Error(`Invalid canonical route: ${route}`);
  }
}

export function routeDocument(route) {
  return route === "/" ? "/index.html" : `${route}/index.html`;
}

export function isRouteDocumentRedirect({ source, destination }) {
  return source === routeDocument(destination);
}
