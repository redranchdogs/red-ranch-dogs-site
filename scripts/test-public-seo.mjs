import assert from "node:assert/strict";
import { test } from "node:test";
import { createPublicSeo } from "../src/publicSeo.js";
import { verifiedRecordDates } from "./sitemap-content-dates.mjs";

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

test("lastmod changes only for the records affected and omits an unpublished edit", () => {
  const originallyPublished = [{ slug: "first", statement: "original" }, { slug: "second", statement: "original" }];
  const current = [{ slug: "first", statement: "revised" }, originallyPublished[1], { slug: "unsaved" }];
  const snapshots = [
    { date: "2026-12-03", records: current.slice(0, 2) },
    { date: "2026-12-01", records: originallyPublished }
  ];
  assert.deepEqual(Object.fromEntries(verifiedRecordDates(current, snapshots)), { first: "2026-12-03", second: "2026-12-01" });
});
