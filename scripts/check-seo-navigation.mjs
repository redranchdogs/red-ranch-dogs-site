import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { canonicalRoutes, litters, parents, previousLitters, puppies, routeDocument } from "./prerender-page-data.mjs";

const linksByRoute = new Map();
for (const route of canonicalRoutes) {
  const html = readFileSync(join("dist", routeDocument(route)), "utf8");
  const links = [...html.matchAll(/<a\b[^>]*\bhref="(\/(?!\/)[^"]*)"/gi)]
    .map(([, href]) => href.split(/[?#]/, 1)[0]);
  linksByRoute.set(route, new Set(links));

  if (route !== "/") {
    assert.match(html, /<nav[^>]*aria-label="Breadcrumb"[^>]*><ol>[\s\S]*?<li><span aria-current="page">[^<]+<\/span><\/li><\/ol><\/nav>/,
      `${route} is missing its visible breadcrumb trail.`);
  }
}

function checkLink(from, to) {
  assert.ok(linksByRoute.get(from)?.has(to), `${from} is missing a crawlable link to ${to}.`);
}

checkLink("/", "/puppies");
for (const route of ["/parents", "/puppies/current-litters", "/puppies/upcoming-litters", "/puppies/previous-litters", "/puppies/available"]) {
  checkLink("/puppies", route);
}

const parentSlugs = new Set(parents.map(({ slug }) => slug));
for (const litter of litters) {
  const route = `/litters/${litter.slug}`;
  for (const slug of [litter.mamaSlug, litter.studSlug].filter((slug) => parentSlugs.has(slug))) {
    checkLink(route, `/parents/${slug}`);
    checkLink(`/parents/${slug}`, route);
  }
  if (/previous/i.test(litter.status)) checkLink(route, "/puppies/available");
}
for (const { href } of previousLitters) checkLink(href, "/puppies/available");
checkLink("/puppies/previous-litters", "/puppies/available");

const reachable = new Set(["/"]);
for (const route of reachable) {
  for (const link of linksByRoute.get(route) || []) {
    if (linksByRoute.has(link)) reachable.add(link);
  }
}
for (const { slug } of puppies) {
  assert.ok(reachable.has(`/puppies/${slug}`), `Public puppy ${slug} needs a directory or litter link from home.`);
}

for (const slug of ["garth-brooks", "hank-williams"]) {
  const parent = parents.find((record) => record.slug === slug);
  const route = `/parents/${slug}`;
  const html = readFileSync(join("dist", routeDocument(route)), "utf8");
  assert.ok(html.includes(`One merle allele (${parent.embarkMerle.genotype}). May express merle.`), `${route} is missing its sourced trait result.`);
  assert.ok(html.includes(`href="${parent.embarkMerle.sourceUrl}"`), `${route} is missing its public Embark Traits link.`);
}

console.log(`Crawlable navigation passed for ${litters.length} litters, ${puppies.length} puppy profiles, and ${previousLitters.length} archives.`);
