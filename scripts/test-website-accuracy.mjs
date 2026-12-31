import assert from "node:assert/strict";
import test from "node:test";
import { catalog, priceCents } from "./accuracy/catalog.mjs";
import { policyFindings } from "./accuracy/copy.mjs";
import { inspectCrawlers } from "./accuracy/crawlers.mjs";
import { parse } from "./accuracy/markup.mjs";
import { checkLitterCards, checkLitterPage, checkPuppyCards } from "./accuracy/pages.mjs";

const breed = { slug: "sample-puppies", shortName: "Samples" };
const litter = {
  slug: "orchard", name: "Orchard", breedSlug: breed.slug, status: "Current Litter",
  birthDate: "2026-05-12", featuredAvailable: true, puppySlugs: ["plum", "apple"],
  priceRange: "$2,000–$2,500", birthConfirmed: true
};
const puppies = ["Plum", "Apple"].map((name, index) => ({
  name, slug: name.toLowerCase(), breedSlug: breed.slug, litterSlug: litter.slug, birthOrder: index + 1,
  birthDate: litter.birthDate, price: index ? "$2,500" : "$2,000", status: "Available"
}));
function audit(change = () => {}) {
  const data = globalThis.structuredClone({ breeds: [breed], litters: [litter], puppies, previousLitters: [] });
  change(data);
  const copy = globalThis.structuredClone(data);
  const problems = [];
  const model = catalog(data, (location, reason) => problems.push(location + " " + reason));
  assert.deepEqual(data, copy, "never reorder or edit input");
  return { model, problems: problems.join("\n") };
}

test("public roster joins both ways, without leaking private values", () => {
  assert.equal(audit().problems, "");
  for (const change of [
    d => d.puppies.pop(), d => d.litters[0].puppySlugs.pop(),
    d => d.puppies[0].litterSlug = "other", d => d.puppies[0].visibility = "private",
    d => d.litters[0].puppySlugs[1] = "plum", d => d.puppies[1].slug = "plum",
    d => d.puppies[0].birthDate = "2026-05-13", d => d.puppies[0].breedSlug = "other",
    d => d.puppies[1].status = "mystery", d => d.litters[0].visibility = "hidden",
    d => d.litters[0].featuredAvailable = false, d => d.litters[0].status = "Planned Litter",
    d => d.litters[0].status = "Previous Litter", d => d.litters[0].status = "Unclear",
    d => d.puppies[0].availabilityNote = "Plum is sold.", d => d.litters[0].availabilityNote = "All puppies are reserved.",
    d => d.litters[0].availabilitySummary = "1 puppy available.", d => d.puppies[0].price = "$2,600",
    d => d.puppies[0].price = "$2,000 + delivery", d => d.litters[0].priceRange = "$2,000 with transport"
  ]) assert.ok(audit(change).problems, String(change));
  const { problems } = audit(d => {
    d.puppies.push({ visibility: "hidden", slug: "private-example" });
    d.puppies[0].availabilityNote = "Private example is reserved.";
  });
  assert.match(problems, /wording/);
  assert.doesNotMatch(problems, /private/i);
});

test("birth rank, roster and calendar order survive nonalphabetical names and interleaved litters", () => {
  for (const change of [
    d => d.puppies.reverse(), d => d.litters[0].puppySlugs.reverse(),
    d => d.puppies[0].birthOrder = 2, d => delete d.puppies[0].birthOrder,
    d => d.puppies[0].birthOrder = 0, d => d.puppies[0].birthOrder = 0.5,
    d => d.puppies[1].birthOrder = "2"
  ]) assert.match(audit(change).problems, /order|ranks/);
  const { model, problems } = audit(d => {
    d.litters.push({ ...litter, slug: "pond", birthDate: "2026-04-20", puppySlugs: ["fern"] });
    d.puppies.splice(1, 0, { ...puppies[0], slug: "fern", litterSlug: "pond", birthDate: "2026-04-20" });
  });
  assert.equal(problems, "");
  assert.deepEqual(model.available.map(p => p.slug), ["fern", "plum", "apple"]);
});

test("only a complete selected litter can qualify for the automatic archive", () => {
  for (const state of ["Reserved", "Matched", "Sold"]) {
    const { model, problems } = audit(d => d.puppies.forEach(p => p.status = state));
    assert.equal(problems, "");
    assert.equal(model.archive[0].href, "/litters/orchard");
    assert.equal(model.available.length, 0);
  }
  for (const change of [
    d => d.puppies.pop(), d => d.puppies[1].status = "Pending",
    d => d.puppies[1].visibility = "private", d => d.litters[0].puppySlugs.push("third")
  ]) {
    const { model } = audit(d => { d.puppies.forEach(p => p.status = "Reserved"); change(d); });
    assert.equal(model.archive.length, 0);
  }
});

test("legacy links retain historical roster order even without explicit ranks", () => {
  function historic(d) {
    d.litters[0].visibility = "private";
    d.puppies.forEach(p => { p.status = "Reserved"; delete p.birthOrder; });
    d.previousLitters = [{ href: "/orchard", group: "Samples", puppies: ["Plum", "Apple"], facts: [["Born", litter.birthDate]] }];
  }
  assert.equal(audit(historic).problems, "");
  assert.match(audit(d => { historic(d); d.puppies.reverse(); }).problems, /Historical roster/);
});

test("parse complete positive prices to cents without swallowing fees or rounding", () => {
  assert.deepEqual(priceCents("$2,000.05 - $2500"), [200005, 250000]);
  for (const bad of ["$20,00", "$2,000.009", "$0", "$2,000+", "$2,000 + $50 delivery", "$3,000-$2,000", "transport $20"]) {
    assert.deepEqual(priceCents(bad), []);
  }
});

const renderedCard = p => `<article class="litter-puppy-profile">
  <h2>${p.name}</h2><a href="/puppies/${p.slug}">View</a>
  <div class="litter-puppy-status is-available">Available</div>
  <p class="litter-puppy-price">Price: ${p.price}</p></article>`;
const roster = puppies.map(renderedCard).join("");
function puppyProblems(html) {
  const problems = [];
  checkPuppyCards(parse(html), puppies, new Map(), "litter", issue => problems.push(issue));
  return problems;
}

test("each rendered name, link, status, color and price belongs to the right puppy", () => {
  assert.deepEqual(puppyProblems(roster), []);
  for (const broken of [
    [...puppies].reverse().map(renderedCard).join(""), roster + renderedCard(puppies[0]), "",
    roster.replace("Plum", "Apple"), roster.replace("plum", "apple"), roster.replace("Available", "Sold"),
    roster.replace("is-available", "is-reserved"), roster.replace("$2,000", "$2,500"),
    roster.replace("$2,000", "$2,000 with transport"), roster.replace("</p>", "</p><span>$30</span>")
  ]) assert.ok(puppyProblems(broken).length);
});

test("matched means Reserved, sold stays Sold and neither gets an interest link", () => {
  for (const [status, label, tone] of [["Matched", "Reserved", "reserved"], ["Sold", "Sold", "neutral"]]) {
    const errors = [];
    const card = renderedCard(puppies[0]).replace("Available", label).replace("is-available", "is-" + tone);
    const check = html => checkPuppyCards(parse(html), [{ ...puppies[0], status }], new Map(), "litter", e => errors.push(e));
    check(card);
    assert.deepEqual(errors, []);
    check(card.replace(label, "Available"));
    check(card.replace("</article>", '<a href="/apply?interest=plum">Apply</a></article>'));
    assert.equal(errors.length, 2);
  }
});

test("litter browser counts, ranges, links, profile status and archive actions agree", () => {
  const { model } = audit();
  const card = `<article class="litter-browser-card"><h2>Orchard</h2>
    <a class="litter-browser-card-action" href="/litters/orchard">Details</a>
    <span class="litter-availability-banner">2 puppies available</span>
    <div class="litter-card-price"><strong>$2,000–$2,500</strong></div></article>`;
  const errors = [];
  const check = html => checkLitterCards(parse(html), model.litters, ".litter-browser-card", e => errors.push(e));
  check(card);
  assert.deepEqual(errors, []);
  check(card.replace("2 puppies", "1 puppy"));
  check(card.replace("$2,500", "$2,300"));
  check(card.replace("/orchard", "/pond"));
  assert.equal(errors.length, 3);
  const detail = `<h1>Orchard</h1><a class="litter-detail-back" href="/puppies/current-litters"></a>
    <span class="litter-detail-status">2 available</span>
    <dl class="litter-primary-facts"><div><dt>Price</dt><dd>$2,000–$2,500</dd></div>
    <div><dt>Birth Date</dt><dd>2026-05-12</dd></div></dl>${roster}`;
  const problems = [];
  const detailCheck = m => checkLitterPage(parse(detail), m.litters[0], m.bySlug, e => problems.push(e));
  detailCheck(model);
  assert.deepEqual(problems, []);
  detailCheck(audit(d => d.puppies.forEach(p => p.status = "Reserved")).model);
  assert.match(problems.join(" "), /Archived page/);
});

const correct = "The stud fee is nonrefundable. Unused shipment fees may be refunded. Waitlist families pick when puppies are between 2 and 4 weeks old, in deposit order. Delivery and transport are separate from the puppy price. They never count toward a puppy’s balance.";
const required = ["stud", "waitlist", "travel"];
test("require all three policies and catch contradictory claims alongside good wording", () => {
  assert.deepEqual(policyFindings(correct, required), []);
  assert.equal(policyFindings("", required).length, 3);
  for (const wrong of [
    "The stud fee is refundable.", "We refund the stud fee.", "Stud fees can be refunded.",
    "Families pick at six weeks.", "Waitlist families pick in application order.",
    "Waitlist families pick at 2 to 4 weeks old.", "Waitlist families pick at 2-4 weeks in reverse deposit order.",
    "Puppy price includes delivery.", "Transport is added to your balance.",
    "Delivery fees count toward the puppy price.", "Transport is paid to Red Ranch Dogs.",
    "$2,000 plus transport.", "Transport fees are part of the puppy’s total."
  ]) assert.ok(policyFindings(correct + " " + wrong, required).length, wrong);
  assert.deepEqual(policyFindings("The balance must clear before pickup or delivery. Delivery is not included in the puppy price."), []);
});

test("crawler summaries preserve active and archive membership and ordering", () => {
  const { model } = audit();
  const full = correct + "\n## Current Litters\nhttps://www.redranchdogs.com/litters/orchard.\n## Available Puppies\n" +
    puppies.map(p => "https://www.redranchdogs.com/puppies/" + p.slug).join("\n") + "\n## Upcoming Litters\n\n## Previous Litters\n";
  const findings = [];
  const check = source => inspectCrawlers(model, { "llms-full.txt": source }, (_, issue) => findings.push(issue));
  check(full);
  assert.deepEqual(findings, []);
  check(full.replace("/plum", "/apple"));
  check(full.replace("Previous Litters", "Missing Section"));
  assert.equal(findings.length, 2);
});
