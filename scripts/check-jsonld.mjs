import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { URL } from "node:url";
import { brand, pickupAreas } from "../src/data/brand.js";
import { resolveImageUrl } from "../src/imageVersions.js";
import { hasPublicPrice } from "../src/publicSeoMetadata.js";
import { litterPuppyStatus } from "../src/litterPuppyStatus.js";
import { isPlannedPublicLitter, isUpcomingPublicLitter, litterDetailStatus, publicPuppyStatus } from "../src/litterCardAvailability.js";
import { isPublicArchiveRecord, isPublicProfileRecord, publicPuppyLitterHref } from "../src/publicProfileLinks.js";
import { canonicalRoutes, getPageContent, routeDocument } from "./prerender-page-data.mjs";

const siteOrigin = "https://www.redranchdogs.com";
const schemaContext = "https://schema.org";
const forbiddenPriceField = /^(?:price|offers|priceCurrency|priceRange|hasOfferCatalog|OfferCatalog)$/i;
const supportedNodes = new Set(["Organization", "LocalBusiness", "WebPage", "ItemList", "VideoObject", "BreadcrumbList", "WebSite", "Thing", "FAQPage", "Article", "CollectionPage"]);
const supportingTypes = new Set([...supportedNodes, "ListItem", "PostalAddress", "Question", "Answer"]);
const forbiddenSchemaFields = /^(?:availability|availabilityStatus|matchedFamilyDisplay|streetAddress|openingHours|openingHoursSpecification|aggregateRating|ratingValue|ratingCount|review|reviewRating|reviewCount)$/i;
const collarId = /(?:collar[-_ ]*(?:id|reference)|id[-_ ]*collar)/i;
const read = (file) => fs.readFileSync(file, "utf8");
const readData = (name) => JSON.parse(read(`src/data/${name}.json`));
const isPublic = isPublicProfileRecord;
const htmlPath = (route) => path.join("dist", routeDocument(route));
const fullUrl = (route) => `${siteOrigin}${route}`;
const hasText = (value) => typeof value === "string" && value.trim().length > 0;
const escapeText = (value) => value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

function assertNoPrice(value, label) {
  const text = value.replace(/&(?:dollar|#0*36|#x0*24);/gi, "$").replace(/&(?:nbsp|#0*160|#x0*a0);/gi, " ");
  assert.ok(!hasPublicPrice(text), `${label}: contains a monetary amount`);
}

function assertSafeSchema(value, label) {
  if (typeof value === "string") assertNoPrice(value, label);
  if (value && typeof value === "object") {
    for (const [key, child] of Object.entries(value)) {
      assert.doesNotMatch(key, forbiddenPriceField, `${label}: disallowed price field`);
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
  const entries = [...xml.matchAll(/<url><loc>([^<]+)<\/loc>(?:<lastmod>([^<]+)<\/lastmod>)?<\/url>/g)];
  const routes = entries.map(([, url, lastmod]) => {
    const { pathname } = new URL(url);
    assert.equal(url, fullUrl(pathname), `${file}: expected canonical site URL`);
    if (lastmod) {
      assert.match(lastmod, /^\d{4}-\d{2}-\d{2}$/, `${pathname}: invalid sitemap lastmod`);
      assert.equal(new Date(lastmod).toISOString().slice(0, 10), lastmod, `${pathname}: invalid content date`);
    }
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
  assert.doesNotMatch(head, /<meta\s+name="robots"\s+content="[^"]*noindex/i, `${route}: noindex on public page`);
  const [canonical, ...duplicates] = [...head.matchAll(/<link\b[^>]*>/gi)]
    .filter(([tag]) => attr(tag, "rel") === "canonical");
  assert.equal(duplicates.length, 0, `${route}: duplicate canonicals`);
  assert.equal(attr(canonical?.[0] || "", "href"), fullUrl(route), `${route}: expected canonical URL`);
  const { title, description } = getPageContent(route);
  const descriptionTags = [...head.matchAll(/<meta\b[^>]*>/gi)].filter(([tag]) => attr(tag, "name") === "description");
  assert.equal(descriptionTags.length, 1, `${route}: expected exactly one meta description`);
  assert.equal(attr(descriptionTags[0][0], "content"), escapeText(description).replaceAll('"', "&quot;"), `${route}: expected route description`);
  assert.ok(head.includes(`<title>${escapeText(title)}</title>`), `${route}: expected route title`);
  assert.ok(title.length <= 60 && description.length >= 45 && description.length <= 160, `${route}: metadata length limit`);
  assert.doesNotMatch(`${title} ${description}`, /[–—]/, `${route}: metadata uses a prohibited dash`);

  const find = (type) => nodes.find((node) => node["@type"] === type);
  assert.ok(nodes.length > 0, `${route}: missing JSON-LD`);
  const organization = nodes.find((node) => node["@type"] === "Organization" && node.name === "Red Ranch Dogs LLC");
  assert.equal(organization?.url, fullUrl("/"), `${route}: missing shared Organization`);
  assert.ok(organization.logo && organization.sameAs?.length > 0, `${route}: missing Organization logo or profiles`);
  const website = find("WebSite");
  assert.equal(website?.url, fullUrl("/"), `${route}: missing WebSite`);
  assert.equal(find("WebPage")?.isPartOf?.["@id"], website["@id"], `${route}: webpage must reference the site`);
  const breadcrumb = find("BreadcrumbList");
  if (route === "/") {
    assert.equal(breadcrumb, undefined, "Home has no breadcrumb trail");
  } else {
    assert.ok(breadcrumb?.itemListElement?.length >= 2, `${route}: missing BreadcrumbList trail`);
    for (const [index, item] of breadcrumb.itemListElement.entries()) {
      assert.equal(item["@type"], "ListItem", `${route}: expected breadcrumb ListItem`);
      assert.equal(item.position, index + 1, `${route}: invalid breadcrumb position`);
      assert.ok(hasText(item.name), `${route}: missing breadcrumb name`);
      assert.ok(routes.has(new URL(item.item).pathname), `${route}: breadcrumb must point to a canonical document`);
    }
    assert.equal(breadcrumb.itemListElement.at(-1).item, fullUrl(route), `${route}: breadcrumb must end at the current page`);
  }
  const businesses = nodes.filter((node) => node["@type"] === "LocalBusiness");
  const expectsBusiness = ["/", "/contact", "/process", "/stud-services"].includes(route)
    || route.startsWith("/process/") || route.startsWith("/stud-services/");
  assert.equal(businesses.length, Number(expectsBusiness), `${route}: unexpected LocalBusiness node count`);
  if (expectsBusiness) {
    const [business] = businesses;
    assert.equal(business.additionalType, "Dog breeder", `${route}: expected breeder descriptor`);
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
  const faq = find("FAQPage");
  const expectedFaqs = getPageContent(route).faqs;
  assert.equal(Boolean(faq), Boolean(expectedFaqs.length), `${route}: misleading or missing FAQPage`);
  if (faq) {
    assert.deepEqual(faq.mainEntity.map(({ name, acceptedAnswer }) => ({ question: name, answer: acceptedAnswer.text })), expectedFaqs);
    for (const { question, answer } of expectedFaqs) {
      assert.ok(root.includes(`<summary>${escapeText(question)}</summary><p>${escapeText(answer)}</p>`), `${route}: marked up FAQ is not in fallback content`);
    }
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
assert.deepEqual([...routes], canonicalRoutes, "Sitemap order and canonical inventory differ");
for (const filename of ["public", "dist"]) {
  const robots = read(`${filename}/robots.txt`);
  assert.match(robots, /^User-agent: \*\nAllow: \//m);
  assert.ok(robots.includes(`Sitemap: ${fullUrl("/sitemap.xml")}`));
  assertNoPrice(read(`${filename}/llms.txt`), `${filename}/llms.txt`);
  assertNoPrice(read(`${filename}/llms-full.txt`), `${filename}/llms-full.txt`);
}
const puppies = readData("puppies");
const litters = readData("litters");
const parents = readData("parents").filter(isPublic);
const previousLitters = readData("previousLitters");
const publicArchives = Object.fromEntries(previousLitters.filter(isPublicArchiveRecord).map((litter) => [litter.href, litter]));
const puppyRoutes = new Map(puppies.filter(isPublic).map((puppy) => [`/puppies/${puppy.slug}`, puppy]));
const litterRoutes = new Map(litters.filter(isPublic).map((litter) => [`/litters/${litter.slug}`, litter]));
const galleryRoutes = [...litterRoutes]
  .filter(([, litter]) => litter.pastPuppyGallery?.images?.length)
  .map(([route]) => `${route}/past-puppies`);

for (const route of [...puppyRoutes.keys(), ...litterRoutes.keys(), ...galleryRoutes, ...Object.keys(publicArchives)]) {
  assert.ok(routes.has(route), `${route}: public detail page missing from sitemap`);
}
const privateRoutes = [
  ...puppies.filter((record) => !isPublic(record)).map((puppy) => `/puppies/${puppy.slug}`),
  ...litters.filter((record) => !isPublic(record)).map((litter) => `/litters/${litter.slug}`),
  ...previousLitters.filter((record) => !isPublicArchiveRecord(record)).map((litter) => litter.href),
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

let videoCount = 0;
const titles = new Set();
const descriptions = new Set();
for (const route of routes) {
  const page = pages.get(htmlPath(route));
  assert.ok(page, `${route}: prerendered HTML missing`);
  const { title, description } = getPageContent(route);
  assert.ok(!titles.has(title), `${route}: duplicate document title`);
  assert.ok(!descriptions.has(description), `${route}: duplicate meta description`);
  titles.add(title);
  descriptions.add(description);
  const find = checkPage(page.html, page.nodes, route);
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
    const siblings = [...puppyRoutes].filter(([, item]) => item.litterSlug === litter.slug);
    const inactivePlan = isPlannedPublicLitter(litter) && !isUpcomingPublicLitter(litter, parents);
    const status = inactivePlan ? "Timing not confirmed" : litterDetailStatus(litter, siblings.map(([, puppy]) => puppy));
    assert.ok(webpage.description.endsWith(`Status: ${status}.`), `${route}: status must match the litter page`);
    const expected = siblings.map(([href]) => fullUrl(href));
    const items = find("ItemList")?.itemListElement;
    assert.equal(Boolean(items), expected.length > 0, `${route}: expected a litter ItemList only with public puppies`);
    assert.deepEqual((items || []).map((item) => item.url || item.item?.url || item.item).sort(), expected.sort(), `${route}: litter ItemList URLs differ from public puppies`);
    continue;
  }

  const dog = find("Thing");
  assert.equal(dog?.additionalType, "https://www.wikidata.org/entity/Q144", `${route}: expected individual dog schema`);
  assert.equal(dog?.name, puppy.name);
  assert.equal(dog?.description, webpage.description);
  const litterHref = publicPuppyLitterHref(puppy, [...litterRoutes.values()], publicArchives);
  const status = publicPuppyStatus(puppy, litterRoutes.get(litterHref), publicArchives[litterHref] ? litterHref : "");
  assert.ok(dog.description.endsWith(`Status: ${litterPuppyStatus(status || "Status to be announced").label}.`), `${route}: status must match the profile`);
  assert.equal(webpage.mainEntity?.["@id"], dog["@id"]);
  assert.doesNotMatch(JSON.stringify(page.nodes), /schema\.org\/InStock/, `${route}: offer availability is inappropriate for a puppy profile`);
  const photos = expectedPuppyPhotos(puppy);
  assert.deepEqual(webpage.image || [], photos, `${route}: expected main and weekly puppy photos`);
  for (const photo of photos) checkPhoto(photo, route);
  const sourceVideo = URL.canParse(puppy.youtube_video_url) && new URL(puppy.youtube_video_url);
  const videoId = sourceVideo?.pathname === "/watch" ? sourceVideo.searchParams.get("v") : null;
  const video = find("VideoObject");
  const verifiedVideo = getPageContent(route).jsonLd["@graph"].find((node) => node["@type"] === "VideoObject");
  assert.deepEqual(video, verifiedVideo, `${route}: VideoObject must agree with the public schema source`);
  if (video) {
    assert.equal(new URL(video.embedUrl).pathname, `/embed/${videoId}`, `${route}: wrong video embed URL`);
    assert.equal([video.thumbnailUrl].flat()[0], webpage.image[0], `${route}: expected first photo as video thumbnail`);
    const knownDates = puppy.weeklyPhotos?.filter((week) => week.youtube_video_url === puppy.youtube_video_url)
      .flatMap((week) => [week.uploadDate, week.upload_date]).filter(Boolean) || [];
    assert.ok(knownDates.includes(video.uploadDate), `${route}: expected an explicit upload date for the same video`);
    videoCount += 1;
  }
}

console.log(`JSON-LD passed for ${routes.size} sitemap routes, including ${puppyRoutes.size} puppies, ${litterRoutes.size} litters, ${galleryRoutes.length} galleries and ${videoCount} puppy videos. Price scan passed for ${htmlFiles.length} HTML files and both sitemaps.`);
