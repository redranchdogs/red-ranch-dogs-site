import assert from "node:assert/strict";
import test from "node:test";
import { catalog, priceCents } from "./accuracy/catalog.mjs";
import { policyFindings } from "./accuracy/copy.mjs";
import { inspectCrawlers, sitemapRoutes } from "./accuracy/crawlers.mjs";
import { parse } from "./accuracy/markup.mjs";
import {
  checkApplication, checkArchiveCards, checkAvailableGroups, checkHistoricalPage,
  checkLitterCards, checkLitterPage, checkPuppyCards
} from "./accuracy/pages.mjs";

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
function audit(change) {
  const data = globalThis.structuredClone({ breeds: [breed], litters: [litter], puppies, previousLitters: [] });
  change?.(data);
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
    d => d.puppies[0].litter = "Other litter",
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
  for (const state of ["Reserved", "Matched", "Selected", "Sold", "Gone home"]) {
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
  assert.match(audit(d => { historic(d); d.puppies[0].birthOrder = 2; }).problems, /ranks/);
  assert.match(audit(d => { historic(d); d.previousLitters[0].puppies[1] = "PLUM"; }).problems, /duplicated names/);
});

test("past litter cards and legacy pages keep their date, roster and closed status", () => {
  const past = { href: "/orchard", name: "Orchard", birthDate: "May 12, 2026", names: ["Plum", "Apple"] };
  const entry = '<article class="previous-litter-card"><h2>Orchard</h2><div><dt>Date</dt><dd>May 12, 2026</dd></div>' +
    '<p class="previous-litter-card-summary">2 puppies · 4 weekly photos</p>' +
    '<div class="litter-card-actions"><a href="/orchard">View</a></div></article>';
  const detail = '<h1>Orchard</h1><section class="previous-litter-overview-panel"><h2>Previous litter</h2>' +
    "<div><dt>Born</dt><dd>May 12, 2026</dd></div></section>";
  const card = name => '<article class="previous-puppy-photo-card"><h3>' + name + "</h3></article>";
  const archive = (listing, page, record = past) => {
    const problems = [];
    const report = problem => problems.push(problem);
    checkArchiveCards(parse(listing), [record], report);
    checkHistoricalPage(parse(page), record, report);
    return problems.join("\n");
  };
  const page = detail + card("Plum") + card("Apple");
  assert.equal(archive(entry, page), "");
  assert.equal(archive(entry.replace("2 puppies · ", ""), detail, { ...past, names: [] }), "");
  assert.match(archive(entry.replace("2 puppies", "5 puppies"), page), /puppy count/);
  assert.match(archive(entry.replace("/orchard", "/other"), page), /Archive entries/);
  assert.match(archive(entry, detail + card("Apple") + card("Plum")), /birth order/);
  assert.match(archive(entry, page.replace("May", "July")), /date/);
  for (const offer of ["$2,000", "1 puppy available", '<a href="/apply?litter=orchard">Apply</a>']) {
    assert.match(archive(entry, page + offer), /advertises/);
    assert.match(archive(entry.replace("</article>", offer + "</article>"), page), /advertises/);
  }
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
    roster.replace("is-available", "is-reserved"), roster.replace("is-available", "is-available is-reserved"), roster.replace("$2,000", "$2,500"),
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

test("historical profiles hide prices and block generic and targeted application links on both layouts", () => {
  const puppy = { ...puppies[0], status: "Reserved" };
  const html = '<article class="puppy-profile-card"><h1>Plum</h1><a href="/orchard">Past litter</a>' +
    '<div class="litter-puppy-status is-reserved">Reserved</div><div><dt>Born</dt><dd>2026-05-12</dd></div>' +
    '</article><div class="sticky-mobile-cta"><a href="/puppies/available">Browse</a></div>';
  function check(source, record = puppy, linked = new Map()) {
    const errors = [];
    checkPuppyCards(parse(source), [record], linked, "profile", problem => errors.push(problem));
    return errors.join("\n");
  }
  assert.equal(check(html), "");
  assert.match(check(html.replace("</article>", '<p class="puppy-profile-price">$2,000</p></article>')), /price/);
  for (const link of ["/apply", "/apply?interest=plum", "/puppy-application"]) {
    assert.match(check(html.replace("/puppies/available", link)), /Mobile application/);
    assert.match(check(html.replace("</article>", `<a href="${link}">Apply</a></article>`)), /application action/);
  }
  const active = html.replace("/orchard", "/litters/orchard").replace("Reserved", "Available")
    .replace("is-reserved", "is-available").replace("</article>",
      '<p class="puppy-profile-price">$2,000</p><a href="/apply?interest=plum">Apply</a></article>');
  const bySlug = audit().model.bySlug;
  assert.match(check(active, puppies[0], bySlug), /Mobile application/);
  assert.equal(check(active.replace("/puppies/available", "/apply?interest=plum"), puppies[0], bySlug), "");
});

test("litter browser counts, ranges, links, profile status and archive actions agree", () => {
  const { model } = audit();
  const card = `<article class="litter-browser-card"><h2>Orchard</h2>
    <a class="litter-browser-card-action" href="/litters/orchard">Details</a>
    <span class="litter-availability-banner is-available">2 puppies available</span>
    <div class="litter-card-price"><strong>$2,000–$2,500</strong></div></article>`;
  const errors = [];
  const check = html => checkLitterCards(parse(html), model.litters, ".litter-browser-card", e => errors.push(e));
  check(card);
  assert.deepEqual(errors, []);
  check(card.replace("2 puppies", "1 puppy"));
  check(card.replace("$2,500", "$2,300"));
  check(card.replace("/orchard", "/pond"));
  check(card.replace("is-available", "is-neutral"));
  assert.equal(errors.length, 4);
  const detail = `<h1>Orchard</h1><a class="litter-detail-back" href="/puppies/current-litters"></a>
    <span class="litter-detail-status">2 available</span>
    <div class="litter-primary-cta-section"><a href="/apply?litter=orchard">Apply</a></div>
    <dl class="litter-primary-facts"><div><dt>Price</dt><dd>$2,000–$2,500</dd></div>
    <div><dt>Birth Date</dt><dd>2026-05-12</dd></div></dl>${roster}`;
  const problems = [];
  const detailCheck = (m, html = detail) => checkLitterPage(parse(html), m.litters[0], m.bySlug, e => problems.push(e));
  detailCheck(model);
  assert.deepEqual(problems, []);
  for (const broken of [
    detail.replace("litter=orchard", "litter=pond"), detail.replace("</dl>", "<dd>$300</dd></dl>"),
    detail + '<div class="litter-about-disclosure">The price is $9,999.</div>',
    detail + '<div class="litter-about-disclosure">All puppies are reserved.</div>'
  ]) {
    problems.length = 0;
    detailCheck(model, broken);
    assert.ok(problems.length);
  }
  for (const selection of ["Reserved", "Matched", "Sold", "Gone home"]) {
    problems.length = 0;
    detailCheck(audit(d => {
      d.puppies[0].status = selection;
      d.puppies[1].status = "Reserved";
    }).model);
    assert.match(problems.join(" "), /Fully selected roster/);
    assert.match(problems.join(" "), /Archived page/);
  }
});

const correct = "The stud fee is nonrefundable. Unused shipment fees may be refunded. Waitlist families pick when puppies are between 2 and 4 weeks old, in deposit order. Delivery and transport are separate from the puppy price. Families always pay Red Ranch Dogs by Zelle (adam@redranchdogs.com) for delivery and transport. These fees never count toward a puppy’s balance.";
const required = ["stud", "waitlist", "travel"];
test("require all three policies and catch contradictory claims alongside good wording", () => {
  assert.deepEqual(policyFindings(correct, required), []);
  assert.equal(policyFindings("", required).length, 3);
  for (const wrong of [
    "The stud fee is refundable.", "We refund the stud fee.", "Stud fees can be refunded.",
    "Families pick at six weeks.", "Waitlist families pick in application order.",
    "Waitlist families pick at 2 to 4 weeks old.", "Waitlist families pick at 2-4 weeks in reverse deposit order.",
    "Pay the driver for transport.", "Pay Alex for delivery.",
    "Families always pay Red Ranch Dogs by Zelle (other@example.test) for delivery and transport.",
    "Puppy price includes delivery.", "Transport is added to your balance.",
    "Delivery fees count toward the puppy price.", "Transport is paid to the driver.", "Delivery is paid directly to another person.",
    "Red Ranch Dogs does not collect transport payments.", "You do not pay Red Ranch for transport.",
    "Transport costs are never billed by Red Ranch Dogs.", "Pay Red Ranch Dogs by Venmo for transport.",
    "$2,000 plus transport.", "Transport fees are part of the puppy’s total."
  ]) assert.ok(policyFindings(correct + " " + wrong, required).length, wrong);
  assert.deepEqual(policyFindings("The balance must clear before pickup or delivery. Delivery is not included in the puppy price."), []);
});

test("crawler summaries preserve active and archive membership and ordering", () => {
  const { model } = audit();
  const compact = correct + "\n- Available puppy records: 2\n- Current litters: 1\n- Upcoming or planned litters: 0\n";
  const full = correct + "\n## Current Litters\n- Orchard: https://www.redranchdogs.com/litters/orchard. Status: Current Litter. Birth: 2026-05-12. Puppies are available.\n## Available Puppies\n" +
    puppies.map(p => "- " + p.name + ": https://www.redranchdogs.com/puppies/" + p.slug + ". Litter: Orchard.").join("\n") +
    "\n## Upcoming Litters\n- None currently listed.\n## Previous Litters\n- None currently listed.\n";
  function check(source, short = compact) {
    const findings = [];
    inspectCrawlers(model, { "llms.txt": short, "llms-full.txt": source }, (_, issue) => findings.push(issue));
    return findings;
  }
  assert.deepEqual(check(full), []);
  assert.equal(check(full, compact.replace("records: 2", "records: 1")).length, 1);
  for (const bad of [
    full.replace("/plum", "/apple"), full.replace("Previous Litters", "Missing Section"),
    full.replace("Status: Current", "Status: Previous"), full.replace("2026-05-12", "2026-05-13"),
    full.replace("Litter: Orchard", "Litter: Pond"), full.replace("Plum:", "Apple:"),
    full.replace("Puppies are available.", "All puppies are sold."), full.replace("Litter: Orchard.", "Litter: Orchard. $2,900."),
    full.replace("None currently listed.", "Still available.")
  ]) assert.ok(check(bad).length);
});

test("terse or mixed roster claims are checked without confusing photo or guardian updates", () => {
  for (const summary of ["1 available", "Puppies are reserved", "Availability pending", "Sold out", "2 puppies available. Now 1 available."]) {
    assert.match(audit(d => d.litters[0].availabilitySummary = summary).problems, /wording/, summary);
  }
  for (const note of ["Now sold.", "This puppy has been reserved.", "Already matched."]) {
    assert.match(audit(d => d.puppies[0].availabilityNote = note).problems, /wording/, note);
  }
  const closed = change => audit(d => {
    d.puppies.forEach(p => p.status = "Reserved");
    Object.assign(d.litters[0], { status: "Previous Litter", archivePuppyProfiles: true, featuredAvailable: false });
    change(d);
  });
  assert.match(closed(d => d.litters[0].availabilityNote = "Puppies are available.").problems, /wording/);
  assert.match(closed(d => d.litters[0].availableDisplayMode = "current-litters").problems, /active listing/);
  assert.equal(closed(d => d.puppies[0].availabilityNote =
    "Reserved for our program. Photos are available. Guardian family placement is pending.").problems, "");
  assert.equal(closed(d => d.litters[0].availabilityNote = "No puppies are currently available.").problems, "");
});

test("a valid sentence cannot hide a refund promise, another pick window or a transport charge", () => {
  for (const conflict of [
    "Stud fees may be refunded.", "The stud fee is non-refundable unless you cancel.",
    "Your stud service fee is eligible for a refund.", "We will return your stud fee.",
    "The stud fee is partially refundable.", "We refund your $1,500.00 stud fee.",
    "Waitlist families pick at day 42.", "Waitlist families pick at 2–4 weeks or at six weeks, in deposit order.",
    "Selection is in order of application.", "Waitlist families pick by lottery.",
    "Delivery fees are not separate from the price.", "The puppy price covers delivery.",
    "Transport fees go toward the balance.", "Delivery is billed by Red Ranch Dogs.",
    "Delivery is arranged separately. These fees are added to the puppy balance.",
    "Puppy price $2,500.00 plus transport.", "Price $3,000 delivered."
  ]) assert.ok(policyFindings(correct + " " + conflict, required).length, conflict);
  for (const valid of [
    "We do not refund the stud fee.", "The stud fee is non-refundable. We refund unused shipping fees.",
    "Families always pay Red Ranch Dogs by Zelle (adam@redranchdogs.com) for delivery and transport.",
    "Delivery is separate. These fees never count toward your puppy balance.",
    "The puppy price does not cover delivery.", "Pick up at eight weeks."
  ]) assert.deepEqual(policyFindings(correct + " " + valid, required), [], valid);
});

test("fee reversals, combined totals and reversed or negated selection rules cannot hide in otherwise valid copy", () => {
  for (const conflict of [
    "You can get your stud fee back.", "We offer refunds on stud fees.", "Refunds for the stud service fee are possible.",
    "The puppy price and delivery total $3,200.", "Puppy price with delivery: $3,500.",
    "The puppy price and transportation fees combined are $3,200.", "Delivery is not excluded from the puppy price.",
    "Delivery is not included in the quote but is added to the balance.",
    "Delivery is never paid to the driver and will be billed by Red Ranch Dogs.",
    "Waitlist families choose between two and four weeks in reverse order of deposit.",
    "Waitlist families do not pick between two and four weeks in deposit order."
  ]) assert.ok(policyFindings(correct + " " + conflict, required).length, conflict);
  for (const valid of [
    "No refunds on stud fees.", "We do not offer refunds on the stud fee.", "You cannot get your stud fee back.",
    "You will not receive a refund of your stud fee.", "We never give a refund for the stud fee.",
    "We do not offer a refund of the stud fee.", "Delivery fees will not be added to your balance.",
    "Transport fees are not applied to your balance.",
    "The delivery fee is never bundled with the puppy price.",
    "The puppy price and delivery are separate.", "The price includes a health guarantee, but delivery is separate.",
    "The puppy price includes a health guarantee and delivery is separate.",
    "Puppy pricing includes first shots while transport is billed separately.",
    "Puppies leave at 8 weeks, after families select at 2 to 4 weeks in deposit order."
  ]) assert.deepEqual(policyFindings(correct + " " + valid, required), [], valid);
  assert.deepEqual(policyFindings("Stud fees are never refundable.", ["stud"]), []);
});

test("a litter shortcut must match the group, count, birth order and application link", () => {
  const { model } = audit();
  const html = '<nav class="available-litter-jumps"><a href="#available-orchard"><strong>Orchard</strong>' +
    '<span>2 available</span></a><a href="/apply?litter=orchard">Apply</a></nav>' +
    '<section class="available-litter-group"><h2 id="available-orchard">Orchard</h2>' + roster + "</section>";
  function inspect(source) {
    const issues = [];
    checkAvailableGroups(parse(source), model.litters, e => issues.push(e));
    return issues;
  }
  assert.deepEqual(inspect(html), []);
  for (const bad of ["", html + html, html.replace("Orchard", "Pond"), html.replace("2 available", "1 available"),
    html.replace("litter=orchard", "litter=pond"), html.replace("#available-orchard", "#other"),
    html.replace(roster, "")]) assert.ok(inspect(bad).length);
});

test("application summary matches the exact target, title, amount and archive state", () => {
  const current = audit().model.litters[0];
  const archive = audit(d => d.puppies.forEach(p => p.status = "Reserved")).model.litters[0];
  const html = '<div class="application-interest-summary"><h1>Apply for Plum</h1>' +
    '<p class="application-puppy-price"><strong>$2,000</strong></p></div>' +
    '<a class="application-litter-link" href="/litters/orchard">Details</a>';
  const generic = "<h1>Puppy Application</h1>";
  const historic = html.replace("Plum", "a Similar Litter").replace(/<p .+?<\/p>/, "");
  function inspect(source, puppy = puppies[0], target = current) {
    const issues = [];
    checkApplication(parse(source), puppy, target, reason => issues.push(reason));
    return issues;
  }
  assert.deepEqual(inspect(html), []);
  assert.deepEqual(inspect(html.replace("Plum", "Orchard").replace("$2,000", "$2,000–$2,500"), null), []);
  assert.deepEqual(inspect(historic, null, archive), []);
  assert.deepEqual(inspect(generic, archive.roster[0], archive), []);
  for (const bad of [generic, html + html, html.replace("Plum", "Apple"), html.replace("/orchard", "/other"),
    html.replace("$2,000", "$2,500"), html.replace("</p>", " + $25 transport</p>")]) assert.ok(inspect(bad).length);
  assert.ok(inspect(html, archive.roster[0], archive).length);
  assert.ok(inspect(generic, null, archive).length);
});

test("a working profile omitted from search discovery, a repeated URL or a different host is reported", () => {
  const { model } = audit();
  model.archive.push({ href: "/past", breedSlug: breed.slug, birthDate: litter.birthDate });
  const routes = ["/puppies/plum", "/puppies/apple", "/litters/orchard", "/past"];
  const xml = routes.map(path => "<loc>https://www.redranchdogs.com" + path + "</loc>").join("");
  const issues = [];
  const check = input => sitemapRoutes(input, model, (file, reason) => issues.push(file + reason));
  assert.deepEqual(check(xml), routes);
  assert.deepEqual(issues, []);
  for (const changed of [xml + xml, xml.replace("www.", "unknown."), xml.replace("/past", "/missing"),
    xml.replace("/litters/", "/other/"), xml.replace("plum", "apple")]) {
    issues.length = 0;
    check(changed);
    assert.ok(issues.length);
  }
});
