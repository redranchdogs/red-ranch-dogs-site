import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { puppyProductSchema } from "../src/structuredData.js";
import { canonicalRoutes, litters, puppies, routeDocument, routeUrl } from "./public-route-data.mjs";

const readDocument = (route) => readFileSync(join("dist", routeDocument(route)), "utf8");
const getGraph = (html) => {
  const scripts = [...html.matchAll(/<script type="application\/ld\+json" data-schema="red-ranch-dogs-schema">([^<]*)<\/script>/g)];
  assert.equal(scripts.length, 1, "One structured data graph per public route");
  return JSON.parse(scripts[0][1])["@graph"];
};

const sitemap = readFileSync("dist/sitemap.xml", "utf8");
assert.deepEqual(
  [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]).sort(),
  canonicalRoutes.map(routeUrl).sort(),
  "The sitemap contains exactly the canonical documents"
);

for (const route of canonicalRoutes) {
  const html = readDocument(route);
  const tags = [...html.matchAll(/<link rel="canonical" href="([^"]+)"/g)].map((match) => match[1]);
  assert.deepEqual(tags, [routeUrl(route)], `Canonical URL matches ${route}`);
  assert.doesNotMatch(html, /<meta name="robots" content="noindex/i);
}

const homeGraph = getGraph(readDocument("/"));
const business = homeGraph.find((node) => node["@type"] === "LocalBusiness");
const organization = homeGraph.find((node) => node["@type"] === "Organization");
const website = homeGraph.find((node) => node["@type"] === "WebSite");
assert.equal(business.parentOrganization["@id"], organization["@id"]);
assert.equal(website.publisher["@id"], organization["@id"]);
assert.ok(business.telephone && business.hasMap && business.address.addressLocality === "Salado");
assert.ok(!Object.hasOwn(business.address, "streetAddress"), "Home address is omitted");

const faq = getGraph(readDocument("/process/faq")).find((node) => node["@type"] === "FAQPage");
const questions = JSON.parse(readFileSync("src/data/faqs.json", "utf8"));
assert.deepEqual(faq.mainEntity.map(({ name, acceptedAnswer }) => [name, acceptedAnswer.text]),
  questions.map(({ question, answer }) => [question, answer]));
for (const route of ["/guardian-program/faq", "/puppies/doodle-generations"]) {
  assert.ok(getGraph(readDocument(route)).some((node) => node["@type"] === "FAQPage"));
}
assert.ok(!getGraph(readDocument("/contact")).some((node) => node["@type"] === "FAQPage"));

let offers = 0;
for (const puppy of puppies) {
  const route = `/puppies/${puppy.slug}`;
  const html = readDocument(route);
  const litter = litters.find((item) => item.slug === puppy.litterSlug);
  const product = getGraph(html).find((node) => node["@type"] === "Product");
  const expected = String(puppy.status).trim().toLowerCase() === "available" &&
    String(litter?.status).trim().toLowerCase() === "current litter" &&
    /^\$(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{2})?$/.test(String(puppy.price).trim()) &&
    Number(puppy.price.replace(/[^\d.]/g, "")) > 0 && Boolean(puppy.mainPhoto || puppy.image);
  assert.equal(Boolean(product), expected, `Offer eligibility for ${route}`);
  if (!product) continue;
  offers += 1;
  assert.equal(product.url, routeUrl(route));
  assert.equal(product.offers.priceCurrency, "USD");
  assert.equal(product.offers.availability, "https://schema.org/InStock");
  assert.equal(product.offers.price, Number(puppy.price.replace(/[^\d.]/g, "")));
  assert.ok(html.includes(`href="/apply?interest=${puppy.slug}">Apply for ${puppy.name}</a>`));
}
const sample = { slug: "example", name: "Example", breed: "Goldendoodle", status: "Available", price: "$3,200", mainPhoto: "/image.webp" };
const currentLitter = { status: "Current Litter" };
assert.ok(puppyProductSchema(sample, currentLitter));
for (const changes of [{ status: "Reserved" }, { status: "Waitlist matching" }, { visibility: "private" }, { price: "$2,800–$3,800" }, { price: "" }, { mainPhoto: "" }]) {
  assert.equal(puppyProductSchema({ ...sample, ...changes }, currentLitter), null);
}
assert.equal(puppyProductSchema(sample, { ...currentLitter, visibility: "hidden" }), null);
assert.equal(puppyProductSchema(sample, { status: "Previous Litter" }), null);

for (const route of ["/", "/puppies/available", "/puppies/upcoming-litters"]) {
  for (const target of ["/puppies/available", "/puppies/upcoming-litters", "/apply"]) {
    assert.ok(readDocument(route).includes(`href="${target}"`), `${route} links to ${target}`);
  }
}
const notFound = readFileSync("dist/404.html", "utf8");
assert.match(notFound, /<meta name="robots" content="noindex, follow"/);
assert.doesNotMatch(notFound, /rel="canonical"|application\/ld\+json/);
assert.ok(notFound.includes('data-route-status="404"') && notFound.includes('href="/puppies/available"'));

const heroPreloads = [...readDocument("/").matchAll(/<link rel="preload" as="image" href="([^"]+)"/g)];
assert.equal(heroPreloads.length, 2);
assert.ok(heroPreloads.every((match) => existsSync(join("dist", match[1]))), "Hero preloads resolve to built assets");
assert.doesNotMatch(readDocument("/puppies/available"), /rel="preload" as="image"/);
const fontPreloads = [...readDocument("/").matchAll(/<link rel="preload" href="([^"]+)" as="font" type="font\/woff2" crossorigin/g)];
assert.equal(fontPreloads.length, 2, "Headline and body fonts are preloaded");
assert.ok(fontPreloads.every((match) => existsSync(join("dist", match[1]))), "Font preloads resolve to built assets");
assert.doesNotMatch(readDocument("/"), /fonts\.(googleapis|gstatic)\.com/);
console.log(`SEO artifacts passed for ${canonicalRoutes.length} canonical URLs, ${offers} individual puppy offers, and the 404 page.`);
