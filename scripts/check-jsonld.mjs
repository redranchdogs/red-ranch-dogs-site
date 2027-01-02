import { sortPuppiesByBirthOrder, sortPuppiesWithinLitters } from "../src/puppyBirthOrder.js";
import { displayLitters } from "../src/litterDisplay.js";
import { reservationRule, waitlistTerm } from "../src/data/waitlistPolicy.js";
import { canonicalArchiveHref } from "./litter-archive-routes.mjs";
import { snapshotEnabled } from "../lib/website-snapshot.js";
import { videoForPuppy } from "./prerender-page-data.mjs";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { URL } from "node:url";
import { brand, pickupAreas } from "../src/data/brand.js";
import { resolveImageUrl } from "../src/imageVersions.js";

const availabilityFromSnapshot = snapshotEnabled();
const siteOrigin = "https://www.redranchdogs.com";
const schemaContext = "https://schema.org";
const forbiddenPrice = /[$€£]\s*\d|\b(?:price|offers|priceCurrency|priceRange|hasOfferCatalog|OfferCatalog)\b/i;
const supportedNodes = new Set(["Organization", "LocalBusiness", "WebPage", "ItemList", "VideoObject", "BreadcrumbList", "FAQPage"]);
const supportingTypes = new Set([...supportedNodes, "ListItem", "PostalAddress", "Question", "Answer"]);
const forbiddenSchemaFields = /^(?:availability|availabilityStatus|matchedFamilyDisplay|streetAddress|openingHours|openingHoursSpecification|aggregateRating|ratingValue|ratingCount|review|reviewRating|reviewCount)$/i;
const collarId = /(?:collar[-_ ]*(?:id|reference)|id[-_ ]*collar)/i;
const read = (file) => fs.readFileSync(file, "utf8");
const readData = (name) => JSON.parse(read(`src/data/${name}.json`));
const isPublic = (record) => !["private", "hidden"].includes(String(record.visibility || "public").trim().toLowerCase());
const htmlPath = (route) => path.join("dist", route.slice(1), "index.html");
const fullUrl = (route) => `${siteOrigin}${route}`;
const hasText = (value) => typeof value === "string" && value.trim().length > 0;
const escapeText = (value) => value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

function assertNoPrice(value, label) {
  const text = value.replace(/&(?:dollar|#0*36|#x0*24);/gi, "$").replace(/&(?:nbsp|#0*160|#x0*a0);/gi, " ");
  const match = text.match(forbiddenPrice);
  assert.ok(!match, `${label}: contains forbidden price text (${match?.[0]})`);
}

function assertSafeSchema(value, label) {
  if (typeof value === "string") assertNoPrice(value, label);
  if (value && typeof value === "object") {
    for (const [key, child] of Object.entries(value)) {
      assertNoPrice(key, label);
      assert.doesNotMatch(key, forbiddenSchemaFields, `${label}: disallowed schema field`);
      if (key === "@type") {
        for (const type of [child].flat()) {
          assert.ok(supportingTypes.has(type), `${label}: unsupported schema type ${type}`);
        }
      }
      assertSafeSchema(child, label);
    }
  }
}

function attr(tag, name) {
  return tag.match(new RegExp(`\\s${name}\\s*=\\s*(["'])(.*?)\\1`, "i"))?.[2];
}

function readSchema(html, label) {
  const scripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)];
  return scripts.filter(([, attributes]) => attr(attributes, "type") === "application/ld+json")
    .flatMap(([, , script], index) => {
      const block = `${label} JSON-LD block ${index + 1}`;
      let schema;
      try {
        schema = JSON.parse(script);
      } catch (error) {
        throw new Error(`${block}: invalid JSON (${error.message})`);
      }
      assert.equal(schema?.["@context"], schemaContext, `${block}: expected schema.org context`);
      assertSafeSchema(schema, block);
      const nodes = schema["@graph"] ?? [schema];
      assert.ok(Array.isArray(nodes) && nodes.length > 0, `${block}: expected schema nodes`);
      for (const node of nodes) {
        assert.ok(supportedNodes.has(node?.["@type"]), `${block}: unsupported top-level schema type ${node?.["@type"]}`);
      }
      return nodes;
    });
}

function readSitemap(file) {
  const xml = read(file);
  assertNoPrice(xml, file);
  const urls = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(([, url]) => url);
  const routes = urls.map((url) => {
    const { pathname } = new URL(url);
    assert.equal(url, fullUrl(pathname), `${file}: expected canonical site URL`);
    return pathname;
  });
  assert.equal(new Set(routes).size, routes.length, `${file}: duplicate sitemap URLs`);
  assert.ok(routes.includes("/"), `${file}: homepage is missing`);
  return new Set(routes);
}

function checkPage(html, nodes, route) {
  const root = html.match(/<div\s+id=["']root["'][^>]*>([\s\S]*?)<\/div>/i)?.[1] || "";
  const heading = /<h1\b[^>]*>\s*[^\s<][\s\S]*?<\/h1\s*>/gi;
  assert.equal([...html.matchAll(heading)].length, 1, `${route}: expected one nonempty H1`);
  assert.match(root, heading, `${route}: expected fallback H1 inside #root`);
  assert.match(root, /<p\b[^>]*>\s*[^\s<]/i, `${route}: expected fallback description inside #root`);

  const head = html.match(/<head\b[^>]*>([\s\S]*?)<\/head>/i)?.[1] || "";
  const [canonical, ...duplicates] = [...head.matchAll(/<link\b[^>]*>/gi)]
    .filter(([tag]) => attr(tag, "rel") === "canonical");
  assert.equal(duplicates.length, 0, `${route}: duplicate canonicals`);
  assert.equal(attr(canonical?.[0] || "", "href"), fullUrl(route), `${route}: expected canonical URL`);
  assert.match(head, /<meta name="robots" content="index, follow"/i, `${route}: sitemap page must be indexable`);
  assert.match(head, /<title>\s*[^\s<][\s\S]*?<\/title>/i, `${route}: expected a title`);
  assert.ok([...head.matchAll(/<meta\b[^>]*>/gi)].some(([tag]) => attr(tag, "name") === "description" && hasText(attr(tag, "content"))), `${route}: expected meta description`);

  const find = (type) => nodes.find((node) => node["@type"] === type);
  assert.ok(nodes.length > 0, `${route}: missing JSON-LD`);
  const organization = nodes.find((node) => node["@type"] === "Organization" && node.name === "Red Ranch Dogs LLC");
  assert.equal(organization?.url, fullUrl("/"), `${route}: missing shared Organization`);
  assert.ok(organization.logo && organization.sameAs?.length > 0, `${route}: missing Organization logo or profiles`);
  const breadcrumb = find("BreadcrumbList");
  assert.ok(breadcrumb?.itemListElement?.length > 0, `${route}: missing BreadcrumbList`);
  for (const [index, item] of breadcrumb.itemListElement.entries()) {
    assert.equal(item["@type"], "ListItem", `${route}: expected breadcrumb ListItem`);
    assert.equal(item.position, index + 1, `${route}: invalid breadcrumb position`);
    assert.ok(hasText(item.name), `${route}: missing breadcrumb name`);
  }
  assert.equal(breadcrumb.itemListElement.at(-1).item, fullUrl(route), `${route}: breadcrumb must end at the current page`);
  const faq = nodes.filter((node) => node["@type"] === "FAQPage");
  const breedGuide = ["/puppies/goldendoodle-puppies", "/puppies/bernedoodle-puppies"].includes(route);
  const expectsFaq = breedGuide || ["/process/faq", "/guardian-program/faq", "/puppies/doodle-generations"].includes(route);
  if (breedGuide) {
    const breed = breeds.find((item) => item.route === route);
    assert.ok(root.includes(`<h1>${escapeText(breed.heroTitle)}</h1>`), `${route}: missing breed heading`);
    for (const { label, range } of breed.adultSizes) {
      assert.ok(root.includes(`<th scope="row">${label}</th><td>${range}</td>`), `${route}: missing adult size row for ${label}`);
    }
    for (const section of ["available", "current-litters", "upcoming-litters"]) {
      assert.ok(root.includes(`href="/puppies/${section}?breed=${breed.slug}"`), `${route}: missing breed link to ${section}`);
    }
    assert.ok(root.includes('href="/process/application-and-waitlist"'), `${route}: missing waitlist link`);
  }
  if (route === "/puppies/cavapoo-puppies") {
    assert.match(head, /<title>Micro Cavapoo breeder in Texas/);
    assert.match(head, /<meta name="description" content="Micro Cavapoo breeder in Texas[^"]*Salado, TX[^"]*health-tested parents[^"]*upcoming litters/);
  }
  assert.equal(faq.length, Number(expectsFaq), `${route}: unexpected FAQPage count`);
  if (expectsFaq) {
    assert.equal(faq[0]["@id"], `${fullUrl(route)}#faq`);
    assert.equal(find("WebPage").mainEntity["@id"], faq[0]["@id"]);
    const questions = faq[0].mainEntity;
    assert.ok(Array.isArray(questions) && questions.length, `${route}: missing questions`);
    assert.equal(new Set(questions.map((item) => item.name)).size, questions.length, `${route}: duplicate question`);
    for (const question of questions) {
      assert.equal(question["@type"], "Question");
      assert.equal(question.acceptedAnswer?.["@type"], "Answer");
      const answer = question.acceptedAnswer.text;
      assert.ok(hasText(question.name) && hasText(answer), `${route}: empty FAQ`);
      assert.ok(root.includes(`<summary>${escapeText(question.name)}</summary><p>${escapeText(answer)}</p>`), `${route}: FAQ differs from visible answer`);
    }
  }
  const businesses = nodes.filter((node) => node["@type"] === "LocalBusiness");
  const expectsBusiness = ["/", "/contact", "/process"].includes(route) || route.startsWith("/process/");
  assert.equal(businesses.length, Number(expectsBusiness), `${route}: unexpected LocalBusiness node count`);
  if (expectsBusiness) {
    const [business] = businesses;
    assert.equal(business.name, brand.name, `${route}: LocalBusiness name differs from site brand`);
    assert.equal(business.url, brand.website, `${route}: LocalBusiness URL differs from site brand`);
    assert.equal(business.telephone, `+1${brand.phone.replace(/\D/g, "")}`, `${route}: LocalBusiness phone differs from Contact`);
    assert.equal(business.address?.addressLocality, brand.location.split(", ")[0], `${route}: LocalBusiness city differs from site brand`);
    assert.equal(business.address?.addressRegion, brand.regionCode, `${route}: LocalBusiness state differs from site brand`);
    assert.deepEqual(business.areaServed, pickupAreas, `${route}: LocalBusiness area differs from Pickup & Delivery`);
  }
  if (route === "/contact") {
    for (const value of [brand.name, brand.location, brand.phone]) {
      assert.ok(root.includes(escapeText(value)), `${route}: missing visible brand value ${value}`);
    }
  }
  if (route === "/process/pickup-and-delivery") {
    assert.ok(root.includes(escapeText(pickupAreas.join(" or "))), `${route}: missing visible pickup areas`);
  }
  return find;
}

function expectedPuppyPhotos(puppy) {
  return [...new Set([puppy.mainPhoto, ...(puppy.weeklyPhotos || []).flatMap((week) => week.photos || [])]
    .filter((photo) => hasText(photo) && photo.startsWith("/images/") && !collarId.test(photo) && !/placeholder|coming-soon/i.test(photo))
    .map((photo) => new URL(resolveImageUrl(photo), siteOrigin).href))];
}

function checkPhoto(photo, route) {
  const { origin, pathname } = new URL(photo);
  assert.equal(origin, siteOrigin, `${route}: expected a site photo URL`);
  assert.ok(fs.existsSync(path.join("dist", pathname.slice(1))), `${route}: missing photo asset ${pathname}`);
  assert.doesNotMatch(pathname, collarId, `${route}: collar-ID photo in schema`);
}

const routes = readSitemap("dist/sitemap.xml");
assert.deepEqual(routes, readSitemap("public/sitemap.xml"), "Built and public sitemap coverage differs");
assert.ok(!routes.has("/previous-litters") && routes.has("/puppies/previous-litters"), "List only the canonical litter archive");
assert.ok(!routes.has("/stud-agreement"), "Stud agreement must stay out of the sitemap");
assert.match(read(htmlPath("/stud-agreement")), /<meta name="robots" content="noindex, nofollow"/i);
assert.match(read("dist/404.html"), /<meta name="robots" content="noindex, follow"/i);
const puppies = readData("puppies");
const litters = readData("litters");
const previousLitters = readData("previousLitters");
const publicLitters = displayLitters(litters.filter(isPublic), puppies.filter(isPublic), availabilityFromSnapshot);
const breeds = readData("breeds").filter(isPublic);
const puppyRoutes = new Map(puppies.filter(isPublic).map((puppy) => [`/puppies/${puppy.slug}`, puppy]));
const litterRoutes = new Map(publicLitters.map((litter) => [`/litters/${litter.slug}`, litter]));
const galleryRoutes = [...litterRoutes]
  .filter(([, litter]) => litter.pastPuppyGallery?.images?.length)
  .map(([route]) => `${route}/past-puppies`);

for (const route of [...puppyRoutes.keys(), ...litterRoutes.keys(), ...galleryRoutes, ...previousLitters.filter(isPublic).map((litter) => canonicalArchiveHref(litter.href))]) {
  assert.ok(routes.has(route), `${route}: public detail page missing from sitemap`);
}
for (const archive of previousLitters.filter(isPublic)) {
  const target = canonicalArchiveHref(archive.href);
  if (target === archive.href) {
    assert.ok(!litterRoutes.has(`/litters${archive.href}`), `${archive.href}: review public archive twin before publishing both`);
    continue;
  }
  const litter = litterRoutes.get(target);
  assert.ok(litter && /previous/i.test(litter.status), `${archive.href}: missing public past litter`);
  assert.equal(litter.birthDate, archive.facts.find(([key]) => key === "Born")?.[1]);
  assert.deepEqual(litter.puppySlugs.map((slug) => puppyRoutes.get(`/puppies/${slug}`)?.name), archive.puppies);
  assert.ok(!routes.has(archive.href) && !fs.existsSync(htmlPath(archive.href)), `${archive.href}: duplicate archive published`);
}
const privateRoutes = [
  ...puppies.filter((record) => !isPublic(record)).map((puppy) => `/puppies/${puppy.slug}`),
  ...litters.filter((record) => !isPublic(record)).map((litter) => `/litters/${litter.slug}`),
  ...previousLitters.filter((record) => !isPublic(record)).map((litter) => litter.href),
];
for (const route of privateRoutes) {
  assert.ok(!routes.has(route) && !fs.existsSync(htmlPath(route)), `${route}: nonpublic detail page published`);
}

const htmlFiles = fs.readdirSync("dist", { recursive: true }).filter((file) => file.endsWith(".html"));
const pages = new Map(htmlFiles.map((file) => {
  const location = path.join("dist", file);
  const html = read(location);
  assertNoPrice(html, location);
  return [location, { html, nodes: readSchema(html, location) }];
}));

// The price-free fallback, indexed answers and crawler text should describe
// the same two choices as the application, even when JavaScript never runs.
for (const route of ["/apply", "/process/how-it-works", "/process/pricing", "/process/application-and-waitlist",
  "/process/waitlist", "/process/faq", "/puppies/goldendoodle-puppies", "/llms.txt", "/llms-full.txt"]) {
  const page = pages.get(htmlPath(route));
  const questions = page?.nodes.find(node => node["@type"] === "FAQPage")?.mainEntity;
  const copy = questions?.map(q => q.acceptedAnswer.text).join(" ") ??
    (page ? page.html.slice(page.html.indexOf("<body")) : read(path.join("dist", route)));
  assert.ok(copy?.includes(waitlistTerm), `${route}: missing waitlist term or later use of deposit`);
  if (!["/process/waitlist", "/puppies/goldendoodle-puppies"].includes(route)) {
    assert.ok(copy.includes(reservationRule), `${route}: missing reservation rule`);
  }
  assert.doesNotMatch(copy, /no expiry|never expires|forfeit|lose (?:your|the) deposit/i, route);
}

// Keep crawler guidance and price-free page text aligned with the interactive terms.
function checkTerms(routes, phrases) {
  for (const route of routes) {
    const copy = route.endsWith(".txt") ? read(path.join("dist", route)) : pages.get(htmlPath(route)).html;
    for (const phrase of phrases) {
      assert.ok(copy.includes(phrase), `${route}: missing term "${phrase}"`);
    }
    assert.doesNotMatch(copy, /stud fee is refundable|refund the stud fee/i, route);
  }
}
const indexes = ["/llms.txt", "/llms-full.txt"];
checkTerms([...indexes, "/apply", "/process/faq", "/process/pricing", "/process/pickup-and-delivery"], [
  "Families always pay Red Ranch Dogs by Zelle (adam@redranchdogs.com) for delivery and transport", "never count toward your puppy’s balance"
]);
checkTerms([...indexes, "/stud-services", "/stud-services/reproductive-services"], [
  "stud fee is nonrefundable once paid", "within 30 days before the first breeding session or shipment"
]);
checkTerms(["/llms-full.txt", "/process/faq"], ["11:59 PM CT on the 14th calendar day after"]);
checkTerms(["/llms-full.txt", "/process/faq", "/puppies/what-comes-with-your-puppy"], [
  "Puppy Pal comfort toy", "skipping it doesn’t void genetic coverage"
]);
checkTerms(["/llms-full.txt", "/apply"], ["Missing proof voids the health guarantee"]);
checkTerms(["/llms-full.txt", "/guardian-program/faq"], [
  "Jarrell Animal Hospital", "nearest emergency clinic", "Never delay emergency care over payment"
]);

function checkList(route, list, expected) {
  const items = list?.itemListElement;
  assert.ok(Array.isArray(items), `${route}: missing ItemList`);
  assert.deepEqual(items.map(item => item.position), expected.map((_, i) => i + 1), `${route}: list numbering`);
  assert.deepEqual(items.map(item => item.url || item.item?.url || item.item), expected.map(fullUrl), `${route}: public records or birth order differ`);
}

// Breeder pages need real destinations even before the app mounts.
const studHub = "/stud-services";
const studDirectory = studHub + "/our-studs";
const studHtml = pages.get(htmlPath(studDirectory)).html;
assert.ok(pages.get(htmlPath("/parents/studs")).html.includes('href="' + studDirectory + '"'));
for (const route of [studHub, studDirectory, studHub + "/reproductive-services", studHub + "/reproductive-education"]) {
  const html = pages.get(htmlPath(route)).html;
  const local = route === studHub || route === studDirectory;
  assert.ok(html.includes('href="' + (local ? "" : studHub) + '#stud-inquiry"'), route + ": missing inquiry link");
  if (local) assert.ok(html.includes('id="stud-inquiry"'), route + ": missing inquiry target");
}
for (const [, id] of pages.get(htmlPath(studHub)).html.matchAll(/href="\/stud-services\/our-studs#([^"]+)"/g)) {
  assert.ok(studHtml.includes('id="' + id + '"'), "Missing stud group " + id);
}
const catalogLinks = [...studHtml.matchAll(/href="(\/parents\/[^"]+)"/g)].map(match => match[1]);
assert.ok(catalogLinks.length && catalogLinks.length === new Set(catalogLinks).size, "Missing or duplicate stud profiles");
for (const profile of catalogLinks) assert.ok(routes.has(profile), "Noncanonical stud profile " + profile);

// Verify the actual navigation a reader can follow without JavaScript.
const hub = "/puppies/goldendoodle-puppies";
const goldendoodleLitters = litters.filter(l => isPublic(l) && l.breedSlug === "goldendoodle-puppies");
const parentRoutes = readData("parents").filter(p => isPublic(p) && (p.breedSlug === "goldendoodle-puppies" ||
  goldendoodleLitters.some(l => [l.mamaSlug, l.studSlug].includes(p.slug)))).map(p => `/parents/${p.slug}`);
const guides = ["/puppies/coat-traits", "/puppies/doodle-generations", "/parents/goldendoodle-parents",
  "/puppy-guide/micro-and-mini-doodle-size-estimates"];
for (const source of ["/", ...guides, ...parentRoutes]) {
  const html = pages.get(htmlPath(source)).html;
  const anchors = [...html.matchAll(/<a\b[^>]*href="([^"]+)"[^>]*>([^<]+)<\/a>/g)];
  assert.ok(anchors.some(([, href, label]) => href === hub && /goldendoodle/i.test(label)), `${source}: missing hub link`);
}
const hubHtml = pages.get(htmlPath(hub)).html;
for (const href of [...guides, "/process/pricing", "/process/pickup-and-delivery", "/apply?breed=goldendoodle-puppies",
  ...goldendoodleLitters.map(l => `/litters/${l.slug}`)]) {
  assert.ok(hubHtml.includes(`href="${href}"`), `Missing Goldendoodle link to ${href}`);
}
assert.doesNotMatch(hubHtml, /tilly|collar[-_ ]*id/i);
assert.match(hubHtml, /<img [^>]*src="\/images\/puppies\//);

const bernedoodle = "/puppies/bernedoodle-puppies";
const bernedoodleHtml = pages.get(htmlPath(bernedoodle)).html;
const bernedoodleLitters = publicLitters.filter(l => l.breedSlug === "bernedoodle-puppies");
const profiles = readData("parents").filter(p => isPublic(p) &&
  bernedoodleLitters.some(l => [l.mamaSlug, l.studSlug].includes(p.slug)) &&
  [...p.healthTestingLinks || [], ...p.geneticTestingLinks || []].some(url => url.startsWith("https://my.embarkvet.com/")));
for (const route of ["/process/pricing", "/process/how-it-works", "/parents/bernedoodle-parents",
  "/puppy-guide/micro-and-mini-doodle-size-estimates", "/previous-litters-bernedoodles",
  ...profiles.map(p => `/parents/${p.slug}`)]) {
  assert.ok(bernedoodleHtml.includes(`href="${route}"`), `Missing Bernedoodle link to ${route}`);
  assert.ok(pages.get(htmlPath(route)).html.includes(`href="${bernedoodle}"`), `Missing Bernedoodle link from ${route}`);
}
for (const litter of bernedoodleLitters.filter(l => /current|planned|upcoming/i.test(l.status))) {
  assert.ok(bernedoodleHtml.includes(`href="/litters/${litter.slug}"`));
  if (/planned|upcoming/i.test(litter.status) && litter.pregnancyConfirmed === false) {
    assert.ok(bernedoodleHtml.includes(escapeText(litter.expectedTiming)));
    assert.ok(bernedoodleHtml.includes(escapeText(litter.availabilitySummary)));
  }
}
const tentativePairing = "/litters/tilly-cash";
assert.ok(bernedoodleHtml.includes(`href="${tentativePairing}"`));
assert.ok(pages.get(htmlPath("/puppies/upcoming-litters")).html.includes(`href="${tentativePairing}"`));
assert.ok(!pages.get(htmlPath("/puppies/current-litters")).html.includes(`href="${tentativePairing}"`));
assert.match(pages.get(htmlPath(tentativePairing)).html, /Late February 2027 \(tentative\)/);
assert.doesNotMatch(bernedoodleHtml, /collar[-_ ]*id|mabel-bram/i);
assert.match(bernedoodleHtml, /<img [^>]*src="\/images\/puppies\//);
assert.ok(bernedoodleHtml.includes('href="/tilly-redford"'));
assert.ok(bernedoodleHtml.includes('href="/litters/kylie-ranger-late-summer-2026"'));

// Exercise the positive case even while the public catalog has no confirmed video dates.
const watch = "https://www.youtube.com/watch?v=abcdefghijk";
const sampleDate = "2026-01-02T10:15:00Z";
function sampleVideo(week) {
  return videoForPuppy({ name: "Example", youtube_video_url: watch, featured_video_label: "Week 4",
    weeklyPhotos: [{ week: "Week 4", ...week }] }, "https://example.invalid/puppy", "Example", "https://example.invalid/photo.jpg");
}
assert.equal(sampleVideo({ uploadDate: sampleDate }), null);
assert.equal(sampleVideo({ youtube_video_url: watch, date: sampleDate }), null);
assert.equal(sampleVideo({ youtube_video_url: watch, uploadDate: "unknown" }), null);
assert.equal(sampleVideo({ youtube_video_url: watch, uploadDate: "2026-02-30" }), null);
assert.equal(sampleVideo({ youtube_video_url: watch, uploadDate: "2026-01-02T10:15:00" }), null);
assert.equal(sampleVideo({ youtube_video_url: watch, upload_date: "2026-01-02" }).uploadDate, "2026-01-02");
assert.equal(sampleVideo({ youtube_video_url: watch.replace("abc", "xyz"), uploadDate: sampleDate }), null);
const matchedVideo = sampleVideo({ youtube_video_url: watch, uploadDate: sampleDate });
assert.equal(matchedVideo.uploadDate, sampleDate);
assert.equal(matchedVideo.embedUrl, "https://www.youtube-nocookie.com/embed/abcdefghijk");
assert.equal(matchedVideo.contentUrl, undefined);

let videoCount = 0;
for (const route of routes) {
  const page = pages.get(htmlPath(route));
  assert.ok(page, `${route}: prerendered HTML missing`);
  const find = checkPage(page.html, page.nodes, route);
  const internal = [...page.html.matchAll(/<a\s+[^>]*href="(\/[^"]*)"/gi)].map((match) => new URL(match[1], siteOrigin).pathname);
  for (const link of internal) assert.ok(routes.has(link), `${route}: unregistered fallback link ${link}`);
  const breed = breeds.find(item => item.route === route);
  if (breed && !availabilityFromSnapshot) {
    const available = sortPuppiesWithinLitters(puppies.filter(p => isPublic(p) && p.breedSlug === breed.slug &&
      /^available$/i.test(String(p.status).trim())), puppies, publicLitters);
    const pairings = publicLitters.filter(l => l.breedSlug === breed.slug && /current|planned|upcoming/i.test(l.status));
    const expected = [...available.map(p => `/puppies/${p.slug}`), ...pairings.map(l => `/litters/${l.slug}`)];
    if (expected.length) checkList(route, find("ItemList"), expected);
    else assert.equal(find("ItemList"), undefined, `${route}: stale breed listing`);
  }
  if (route === "/puppies/current-litters" || route === "/puppies/upcoming-litters") {
    const status = route.endsWith("current-litters") ? /current/i : /planned|upcoming/i;
    const expected = publicLitters.filter(l => status.test(l.status)).map(l => `/litters/${l.slug}`);
    checkList(route, find("ItemList"), expected);
    assert.deepEqual(internal.filter(href => href.startsWith("/litters/")), expected, `${route}: fallback list differs`);
  }
  if (route.startsWith("/previous-litters-")) {
    const archive = internal.filter(href => litterRoutes.has(href) || previousLitters.some(l => l.href === href));
    assert.equal(new Set(archive).size, archive.length, `${route}: duplicate archive link`);
    checkList(route, find("ItemList"), archive);
    for (const item of publicLitters.filter(l => l.archivedBySelection)) {
      assert.equal(archive.includes(`/litters/${item.slug}`), route === `/previous-litters-${item.breedSlug.replace(/-puppies$/, "s")}`,
        `${route}: incorrect archive for selected litter`);
    }
  }
  if (route === "/previous-litters-goldendoodles") {
    for (const href of internal) {
      const litter = litterRoutes.get(href);
      const archive = previousLitters.find((item) => item.href === href);
      const names = litter
        ? sortPuppiesByBirthOrder(puppies.filter((item) => isPublic(item) && item.litterSlug === litter.slug)).map((item) => item.name)
        : archive.puppies;
      const html = read(htmlPath(href));
      assert.ok(html.includes('href="/puppies/goldendoodle-puppies"'), `${href}: missing breed link`);
      const roster = html.match(/<ol class="history-roster">([\s\S]*?)<\/ol>/)?.[1] || "";
      const labels = [...roster.matchAll(/<li>(.*?)<\/li>/g)].map(([, item]) => item.replace(/<[^>]+>/g, "").split(" · ")[0]);
      assert.deepEqual(labels, names.map(escapeText), `${href}: initial HTML roster and order`);
      const photos = [...roster.matchAll(/<img\b[^>]*>/g)];
      assert.equal(photos.length, litter ? names.length : archive.puppyPhotos?.length || 0, `${href}: archive portraits`);
      for (const [tag] of photos) {
        assert.match(attr(tag, "alt"), /Goldendoodle/);
        checkPhoto(fullUrl(attr(tag, "src")), href);
      }
    }
  }
  if (route === "/") {
    for (const target of ["/puppies/available", "/puppies/current-litters", "/puppies/upcoming-litters", "/puppy-guide"]) {
      assert.ok(internal.includes(target), `Home should link to ${target} before JavaScript`);
    }
  }
  const puppy = puppyRoutes.get(route);
  const litter = litterRoutes.get(route);
  const record = puppy || litter;
  if (!record) continue;

  const webpage = find("WebPage");
  assert.equal(webpage?.name, record.name, `${route}: expected public record name`);
  assert.equal(webpage?.url, fullUrl(route), `${route}: expected WebPage URL`);
  assert.ok(hasText(webpage.description), `${route}: expected WebPage description`);
  assert.ok(page.html.includes(`<h1>${escapeText(record.name)}</h1>`), `${route}: expected record name in fallback H1`);
  assert.ok(page.html.includes(`<p>${escapeText(webpage.description)}</p>`), `${route}: expected public description in fallback HTML`);
  if (litter) {
    assert.ok(hasText(webpage.image), `${route}: expected a litter photo`);
    checkPhoto(webpage.image, route);
    const expected = sortPuppiesByBirthOrder(puppies.filter(item => isPublic(item) && item.litterSlug === litter.slug), puppies);
    checkList(route, find("ItemList"), expected.map(item => `/puppies/${item.slug}`));
    if (litter.archivedBySelection) {
      assert.equal(find("BreadcrumbList").itemListElement.at(-2).item, fullUrl("/puppies/previous-litters"));
    }
    continue;
  }

  const reserved = !availabilityFromSnapshot && /^(reserved|matched)$/i.test(String(puppy.status).trim());
  assert.equal(/<title>[^<]*\(Reserved\)/i.test(page.html), reserved, `${route}: reservation mismatch in search title`);
  assert.equal(webpage.description.startsWith(`${puppy.name} is reserved.`), reserved, `${route}: wrong reservation in description`);
  assert.ok(internal.includes("/puppies/available"), `${route}: missing link back to available puppies`);
  const photos = expectedPuppyPhotos(puppy);
  assert.deepEqual(webpage.image || [], photos, `${route}: expected main and weekly puppy photos`);
  for (const photo of photos) checkPhoto(photo, route);
  const sourceVideo = URL.canParse(puppy.youtube_video_url) && new URL(puppy.youtube_video_url);
  const videoId = sourceVideo?.pathname === "/watch" ? sourceVideo.searchParams.get("v") : null;
  const video = find("VideoObject");
  const matched = puppy.weeklyPhotos?.find((week) => week.youtube_video_url === puppy.youtube_video_url);
  const published = matched?.uploadDate || matched?.upload_date;
  const day = typeof published === "string" && published.slice(0, 10);
  const dated = day && Number.isFinite(Date.parse(published)) && Number.isFinite(Date.parse(day))
    && new Date(day).toISOString().startsWith(day) && (published === day || /T.*(?:Z|[+-]\d{2}:\d{2})$/.test(published));
  assert.equal(Boolean(video), Boolean(videoId && photos.length && dated), `${route}: only describe a dated video with a matching source and thumbnail`);
  if (video) {
    assert.equal(new URL(video.embedUrl).pathname, `/embed/${videoId}`, `${route}: wrong video embed URL`);
    assert.equal(video.contentUrl, undefined, `${route}: a watch page is not a raw video file`);
    assert.equal([video.thumbnailUrl].flat()[0], webpage.image[0], `${route}: expected first photo as video thumbnail`);
    assert.equal(video.uploadDate, published, `${route}: expected the matching video publication date`);
    videoCount += 1;
  }
}

console.log(`JSON-LD passed for ${routes.size} sitemap routes, including ${puppyRoutes.size} puppies, ${litterRoutes.size} litters, ${galleryRoutes.length} galleries and ${videoCount} puppy videos. Price scan passed for ${htmlFiles.length} HTML files and both sitemaps.`);
