import { readFileSync } from "node:fs";
import { URL } from "node:url";
import { guardianFaqs, doodleGenerationFaqs } from "../src/data/publicFaqs.js";
import { createPublicSeo } from "../src/publicSeo.js";

export function readPublicData(name) {
  return JSON.parse(readFileSync(new URL(`../src/data/${name}.json`, import.meta.url), "utf8"))
    .filter((record) => !["hidden", "private"].includes(String(record.visibility || "public").trim().toLowerCase()));
}

const archiveGroups = new Set(["Goldendoodles", "Bernedoodles", "Cavapoos"]);
export const breeds = readPublicData("breeds");
export const puppies = readPublicData("puppies");
export const litters = readPublicData("litters");
export const parents = readPublicData("parents");
export const previousLitters = readPublicData("previousLitters")
  .filter((record) => record.visibility === "public" && archiveGroups.has(record.group));
export const faqs = readPublicData("faqs");
const archives = Object.fromEntries(previousLitters.map((record) => [record.href, record]));

export const { canonicalRoutes, getPageContent } = createPublicSeo({
  puppies, litters, archives, parents, breeds, faqs, guardianFaqs, generationFaqs: doodleGenerationFaqs
});

for (const route of canonicalRoutes) {
  if (typeof route !== "string" || !/^\/(?:[a-z0-9-]+(?:\/[a-z0-9-]+)*)?$/.test(route)) {
    throw new Error(`Invalid canonical route: ${route}`);
  }
}

export const routeDocument = (route) => route === "/" ? "/index.html" : `${route}.html`;
