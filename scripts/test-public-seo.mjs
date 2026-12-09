import assert from "node:assert/strict";
import { test } from "node:test";
import { URL } from "node:url";
import { createPublicSeo, defaultSocialAlt, defaultSocialImage } from "../src/publicSeo.js";
import { listsAvailablePuppies } from "../src/litterCardAvailability.js";
import { denverContentDate, verifiedRecordDates } from "./sitemap-content-dates.mjs";

const litter = { slug: "example-pairing", name: "Tulip + Moss", breed: "Cavapoo", status: "Current Litter" };
const recruit = { slug: "garden", name: "Garden", litterSlug: litter.slug, litter: litter.name, breed: litter.breed, visibility: "public" };
const input = { puppies: [], litters: [litter], parents: [], breeds: [], archives: {}, faqs: [], guardianFaqs: [], generationFaqs: [] };

test("individual dog schema and its litter display the public source status without sales fields", () => {
  for (const [status, label, litterLabel] of [
    ["Available", "Available", "1 available"],
    ["Reserved", "Reserved", "Reserved"],
    ["Matched", "Reserved", "Reserved"],
    ["Sold", "Sold", "1 puppy profiles"],
    ["Waitlist matching", "Waitlist matching", "Waitlist matching"]
  ]) {
    const seo = createPublicSeo({ ...input, puppies: [{ ...recruit, status }] });
    const puppyPage = seo.getPageContent("/puppies/garden");
    const litterPage = seo.getPageContent("/litters/example-pairing");
    assert.equal(seo.getPageContent("/puppies/nonexistent"), null);
    assert.equal(puppyPage.crumbs.at(-2).href, "/litters/example-pairing");
    assert.ok(puppyPage.bodyDescription.endsWith(`Status: ${label}.`));
    assert.ok(litterPage.bodyDescription.endsWith(`Status: ${litterLabel}.`));
    assert.ok(puppyPage.jsonLd["@graph"].some((node) => node.additionalType === "https://www.wikidata.org/entity/Q144"));
    assert.doesNotMatch(JSON.stringify([puppyPage.jsonLd, litterPage.jsonLd]), /"price"|"offers"|"availability"|\/InStock/);
    assert.equal(seo.getPageContent("/puppies/garden"), puppyPage, "Reuse page graph on in-site navigation");
  }
});

test("only visible questions with no monetary amounts receive FAQPage markup", () => {
  const faqs = [
    { question: "Where is pickup?", answer: "At our fictional ranch." },
    { question: "Is there a fee?", answer: "The fictional fee is 42 dollars." }
  ];
  const seo = createPublicSeo({ ...input, faqs });
  const page = seo.getPageContent("/process/faq");
  assert.deepEqual(page.faqs, [faqs[0]]);
  const faq = page.jsonLd["@graph"].find((node) => node["@type"] === "FAQPage");
  assert.deepEqual(faq.mainEntity.map((entry) => [entry.name, entry.acceptedAnswer.text]), [[faqs[0].question, faqs[0].answer]]);
  assert.ok(!seo.getPageContent("/apply").jsonLd["@graph"].some((node) => node["@type"] === "FAQPage"));
});

test("past litters cannot promote puppies and preserve the historical route", () => {
  const previous = { ...litter, status: "Previous Litter", featuredAvailable: true };
  const puppy = { ...recruit, status: "Available", description: "Garden is available now." };
  const seo = createPublicSeo({ ...input, litters: [previous], puppies: [puppy] });
  const page = seo.getPageContent("/puppies/garden");
  assert.match(page.bodyDescription, /Status: Past litter\.$/);
  assert.doesNotMatch(page.bodyDescription, /available now/);
  assert.equal(page.crumbs.at(-2).href, "/litters/example-pairing");
  assert.equal(page.socialImage, defaultSocialImage);
  assert.equal(page.socialImageAlt, defaultSocialAlt);
  assert.equal(listsAvailablePuppies(previous), false);
  assert.equal(listsAvailablePuppies({ ...previous, status: "Planned Litter" }), false);
  const available = seo.getPageContent("/puppies/available");
  assert.deepEqual(available.links.map(({ href }) => href), ["/puppies/current-litters", "/puppies/upcoming-litters"]);
  assert.ok(!available.jsonLd["@graph"].some((node) => node["@type"] === "ItemList"));
});

test("a deceased puppy cannot inherit an available claim from its litter", () => {
  const puppies = [{ ...recruit, status: "Deceased" }];
  const litters = [{ ...litter, birthConfirmed: true, litterAvailabilityConfirmed: true, featuredAvailable: true }];
  const seo = createPublicSeo({ ...input, puppies, litters });
  assert.match(seo.getPageContent("/puppies/garden").bodyDescription, /Status: Deceased\.$/);
  assert.match(seo.getPageContent("/litters/example-pairing").bodyDescription, /Status: Puppies born\.$/);
  assert.ok(!seo.getPageContent("/puppies/available").links.some(({ href }) => href === "/puppies/garden"));
});

test("colliding public slugs cannot replace a canonical route", () => {
  assert.throws(() => createPublicSeo({ ...input, puppies: [recruit, { ...recruit, name: "Other Puppy" }] }),
    /Duplicate canonical route: \/puppies\/garden/);
  assert.throws(() => createPublicSeo({ ...input, puppies: [{ ...recruit, slug: "available" }] }),
    /Duplicate canonical route: \/puppies\/available/);
});

test("previous collection uses archive rows once while retaining all public detail paths", () => {
  const archiveHref = "/tulip-and-moss";
  const previous = { ...litter, status: "Previous Litter", archivePuppyProfiles: true, previousLitterHref: archiveHref };
  const separate = { ...previous, slug: "distinct-pairing", previousLitterHref: undefined };
  const archives = { [archiveHref]: { ...litter } };
  const seo = createPublicSeo({ ...input, archives, litters: [previous, separate] });
  const list = seo.getPageContent("/puppies/previous-litters").jsonLd["@graph"].find((node) => node["@type"] === "ItemList");
  assert.deepEqual(list.itemListElement.map(({ url }) => new URL(url).pathname), [archiveHref, "/litters/distinct-pairing"]);
  assert.ok(seo.canonicalRoutes.includes("/litters/example-pairing"));
});

test("upcoming collection puts source birth dates first and excludes past litters", () => {
  const described = (slug, status, birthDate) => ({ ...litter, slug, status, birthDate });
  const litters = [
    described("unknown", "Planned Litter", "Timing to be announced"),
    described("past", "Previous Litter", "December 2, 2026"),
    described("later", "Planned Litter", "January 2, 2027"),
    described("first", "Planned Litter", "December 31, 2026")
  ];
  const seo = createPublicSeo({ ...input, litters });
  assert.deepEqual(seo.getPageContent("/puppies/upcoming-litters").links.map(({ href }) => href), [
    "/litters/first", "/litters/later", "/litters/unknown"
  ]);
});

test("upcoming collection skips retired or deceased parents only for unconfirmed plans", () => {
  const parents = [
    { slug: "deceased", name: "Maple", status: "Deceased" },
    { slug: "retired", name: "Birch", status: "Retired" }
  ];
  const planned = { ...litter, status: "Planned Litter" };
  const litters = [
    { ...planned, slug: "deceased-plan", mamaSlug: "deceased", availabilitySummary: "Expected tomorrow." },
    { ...planned, slug: "retired-plan", studSlug: "retired" },
    { ...planned, slug: "confirmed-pregnancy", mamaSlug: "deceased", pregnancyConfirmed: true },
    { ...planned, slug: "confirmed-birth", studSlug: "retired", birthConfirmed: true },
    { ...planned, slug: "outside-plan", studSlug: "unknown" }
  ];
  const seo = createPublicSeo({ ...input, litters, parents });
  assert.deepEqual(seo.getPageContent("/puppies/upcoming-litters").links.map(({ href }) => href), [
    "/litters/confirmed-pregnancy", "/litters/confirmed-birth", "/litters/outside-plan"
  ]);
  assert.ok(seo.canonicalRoutes.includes("/parents/deceased"));
  const inactivePlan = seo.getPageContent("/litters/deceased-plan");
  assert.match(inactivePlan.bodyDescription, /Status: Timing not confirmed\.$/);
  assert.doesNotMatch(inactivePlan.bodyDescription, /tomorrow/);
});

test("video schema requires an explicit upload date for the featured video", () => {
  const url = "https://www.youtube.com/watch?v=abcdefghijk";
  const puppy = { ...recruit, mainPhoto: "/images/puppy.jpg", youtube_video_url: url, featured_video_label: "Week 3" };
  const videoFor = (update) => createPublicSeo({ ...input, puppies: [{ ...puppy, weeklyPhotos: [update] }] })
    .getPageContent("/puppies/garden").jsonLd["@graph"].find((node) => node["@type"] === "VideoObject");
  for (const update of [
    { youtube_video_url: url },
    { youtube_video_url: url, date: "2026-12-08" },
    { week: "Week 3", uploadDate: "2026-12-08" },
    { youtube_video_url: url, uploadDate: "2026-02-30" },
    { youtube_video_url: url, uploadDate: "2026-12-08T12:34:56" }
  ]) assert.equal(videoFor(update), undefined);

  const uploadDate = "2026-12-08T12:34:56-07:00";
  const video = videoFor({ youtube_video_url: url, uploadDate });
  assert.equal(video.uploadDate, uploadDate);
  assert.equal(video.embedUrl, "https://www.youtube-nocookie.com/embed/abcdefghijk");
  assert.equal(video.thumbnailUrl, "https://www.redranchdogs.com/images/puppy.jpg");
});

test("lastmod changes only for the records affected and omits an unpublished edit", () => {
  const originallyPublished = [{ slug: "first", statement: "original" }, { slug: "second", statement: "original" }];
  const current = [{ slug: "first", statement: "revised" }, originallyPublished[1], { slug: "unsaved" }];
  const snapshots = [
    { date: "2026-12-03", records: current.slice(0, 2) },
    { date: "2026-12-01", records: originallyPublished }
  ];
  assert.deepEqual(Object.fromEntries(verifiedRecordDates(current, snapshots)), { first: "2026-12-03", second: "2026-12-01" });
});

test("sitemap content dates follow Denver midnight in winter and summer", () => {
  assert.equal(denverContentDate("2026-12-09T06:59:59Z"), "2026-12-08");
  assert.equal(denverContentDate("2026-12-09T07:00:00Z"), "2026-12-09");
  assert.equal(denverContentDate("2026-07-01T05:59:59Z"), "2026-06-30");
  assert.equal(denverContentDate("2026-07-01T06:00:00Z"), "2026-07-01");
});
