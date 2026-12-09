import assert from "node:assert/strict";
import { test } from "node:test";
import { createPublicSeo } from "../src/publicSeo.js";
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
