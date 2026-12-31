import { all, attr, classes, fact, field, first, href, parse, prose, text } from "./markup.mjs";
import { checkStatusCopy, isAvailable, litterPath, normalize, priceCents, puppyPath, same, statusLabel } from "./catalog.mjs";
import { policies, policyFindings } from "./copy.mjs";

function compareList(actual, expected, label, report) {
  if (same(actual, expected)) return;
  const index = expected.findIndex((item, i) => item !== actual[i]);
  report(`${label} differ in membership or birth order at position ${1 + (index < 0 ? expected.length : index)} (${actual.length} shown, ${expected.length} expected).`);
}

function checkPrice(label, recorded, shown, report) {
  if (!recorded.length ? shown : !same(recorded, priceCents(shown))) {
    report(recorded.length ? `${label} price differs from the record or is missing.` : `${label} shows an unexpected price.`);
  }
}

// Compare the full price field as well as all amounts in the card. This also
// catches an extra fee or a second stale dollar amount outside the price field.
function checkCardPrice(label, card, recorded, shown, report) {
  checkPrice(label, recorded, shown, report);
  const amounts = text(card).match(/\$\s*[\d,.]+/g) || [];
  if (amounts.length !== recorded.length) report(`${label} has an unexpected number of amounts.`);
}

export function checkPuppyCards(page, expected, bySlug, kind, report) {
  const profile = kind === "profile";
  const home = kind === "home";
  const cards = all(page, profile ? ".puppy-profile-card" : home ? ".home-ready-puppy-card" : ".litter-puppy-profile");
  const path = card => href(all(card, "a").find(a => href(a).startsWith("/puppies/")));
  if (profile) {
    if (cards.length !== 1) report("Expected exactly one puppy profile.");
  } else {
    compareList(cards.map(path), expected.map(puppyPath), "Puppy links", report);
  }
  cards.forEach((card, index) => {
    const puppy = expected[index];
    if (!puppy) return;
    const label = "Puppy " + (index + 1);
    const litter = bySlug.get(puppy.litterSlug);
    const banner = first(card, ".litter-puppy-status");
    const state = statusLabel(puppy);
    const tone = ["available", "reserved"].includes(state) ? state : "neutral";
    if (field(card, profile ? "h1" : home || kind === "available" ? "h3" : "h2") !== puppy.name) {
      report(label + " name does not match its profile.");
    }
    if (normalize(text(banner)) !== state || !classes(banner).includes("is-" + tone) ||
        all(card, ".litter-puppy-status").length !== 1) report(label + " status or color differs from its record.");
    const price = field(card, home ? ".home-ready-puppy-price" : profile ? ".puppy-profile-price" : ".litter-puppy-price");
    checkCardPrice(label, card, litter?.stage === "previous" ? [] : priceCents(puppy.price), price.replace(/^Price:\s*/, ""), report);
    const links = all(card, "a").map(href);
    const apply = links.filter(link => link.startsWith("/apply?interest="));
    const canApply = isAvailable(puppy) && ["home", "profile", "available"].includes(kind);
    if (!same(apply, canApply ? ["/apply?interest=" + puppy.slug] : [])) report(label + " application action disagrees with availability.");
    if ((profile || kind === "available") && !links.includes(litter ? litterPath(litter) : "/" + puppy.litterSlug)) {
      report(label + " links to the wrong litter or archive.");
    }
    const born = fact(card, /^Born$/);
    if ((born || profile || kind === "breed") && born !== puppy.birthDate) report(label + " birth date differs from its record.");
    checkStatusCopy(field(card, profile ? ".puppy-profile-notes" : ".puppy-listing-notes"), [puppy], report);
  });
}

function litterLabel(litter, detail) {
  if (litter.stage === "previous") return "Previous litter";
  const puppies = litter.roster;
  const count = puppies.filter(isAvailable).length;
  if (count) return detail ? count + " available" : count + (count === 1 ? " puppy" : " puppies") + " available";
  if (puppies.some(p => statusLabel(p) === "waitlist matching")) return "Waitlist matching";
  if (puppies.length && puppies.every(p => statusLabel(p) === "waitlist pending")) return "Waitlist Pending";
  if (litter.stage === "upcoming") {
    if (litter.birthConfirmed) return detail ? "Puppies born" : "Availability pending";
    return litter.pregnancyConfirmed ? "Pregnancy confirmed" : "Planning";
  }
  if (!puppies.length && litter.birthConfirmed && litter.litterAvailabilityConfirmed) return "Puppies available";
  if (!detail) return "Availability pending";
  if (litter.birthConfirmed) return "Puppies born";
  return puppies.length ? puppies.length + " puppy profiles" : "Updates soon";
}

function listingPrice(litter) {
  if (litter.stage === "previous") return [];
  const amounts = litter.roster.filter(isAvailable).map(p => priceCents(p.price)[0]);
  if (amounts.length) return [...new Set([Math.min(...amounts), Math.max(...amounts)])];
  if (!litter.litterPriceConfirmed) return [];
  if (litter.stage === "upcoming" ? litter.pregnancyConfirmed && !litter.birthConfirmed :
    litter.litterAvailabilityConfirmed || litter.publicListingStage === "awaiting-puppy-profiles" ||
    (litter.roster.length && litter.roster.every(p => statusLabel(p) === "pending"))) {
    return priceCents(litter.priceRange);
  }
  return [];
}

export function checkLitterCards(page, expected, selector, report) {
  const cards = all(page, selector);
  const paths = cards.map(card => selector === ".litter-card"
    ? href(first(first(card, ".litter-card-actions"), "a"))
    : href(first(card, ".litter-browser-card-action")));
  compareList(paths, expected.map(litterPath), "Litter links", report);
  cards.forEach((card, i) => {
    const litter = expected[i];
    if (!litter) return;
    const label = "Litter " + (i + 1);
    if (field(card, "h2") !== litter.name) report(label + " name disagrees with the record.");
    if (field(card, ".litter-availability-banner") !== litterLabel(litter, false)) report(label + " availability label is wrong.");
    checkCardPrice(label, card, listingPrice(litter), field(first(card, ".litter-card-price"), "strong"), report);
  });
}

export function checkLitterPage(page, litter, bySlug, report) {
  const archived = litter.stage === "previous";
  const section = "/puppies/" + litter.stage + "-litters";
  if (field(page, "h1") !== litter.name || href(first(page, ".litter-detail-back")).split("?")[0] !== section ||
      field(page, ".litter-detail-status") !== litterLabel(litter, true)) {
    report("Litter name, section or status differs from the roster.");
  }
  const facts = first(page, ".litter-primary-facts");
  checkPrice("Litter", archived ? [] : priceCents(litter.priceRange), fact(facts, /^Price$/), report);
  if (litter.stage !== "upcoming" && fact(facts, /Birth/) !== litter.birthDate) report("Litter birth date differs from its record.");
  if (archived && (/\$\s*\d/.test(text(page)) || all(page, "a").some(a => /^\/apply\?(?:interest|litter)=/.test(href(a))))) {
    report("Archived page still offers a price or an application for this litter.");
  }
  checkPuppyCards(page, litter.roster, bySlug, "litter", report);
}

function checkPricing(page, pricing, report) {
  const cards = all(page, ".pricing-profile-card");
  compareList(cards.map(c => field(c, "h2")), pricing.map(p => p.breed), "Pricing groups", report);
  cards.forEach((card, i) => {
    const items = pricing[i]?.items || [];
    const labels = all(card, "dt").map(text);
    const amounts = all(card, "dd").map(text);
    if (labels.length !== items.length || amounts.length !== items.length ||
        items.some((item, j) => {
          const [label, amount] = item.split(": ");
          const recorded = priceCents(amount);
          return labels[j] !== label || !recorded.length || !same(recorded, priceCents(amounts[j]));
        })) report("Check pricing chart " + (i + 1) + " against pricing.json.");
  });
}

export function inspectPages(render, model, data, report) {
  const { litters, bySlug, puppies, available, breeds, archive } = model;
  const checked = new Set();
  function inspect(route, check) {
    const issue = reason => report(route, reason);
    const page = first(parse(render(route)), "main");
    if (!page || !field(page, "h1") || /page not found|get you back on track/i.test(field(page, "h1"))) {
      issue("Page did not render.");
      return;
    }
    checked.add(route);
    policyFindings(prose(page), policies.get(route)).forEach(issue);
    check?.(page, issue);
  }

  inspect("/", (page, issue) => checkPuppyCards(page, available, bySlug, "home", issue));
  inspect("/process/pricing", (page, issue) => checkPricing(page, data.pricing, issue));
  for (const puppy of puppies) {
    inspect(puppyPath(puppy), (page, issue) => checkPuppyCards(page, [puppy], bySlug, "profile", issue));
    inspect("/apply?interest=" + puppy.slug, (page, issue) => {
      const price = field(first(page, ".application-puppy-price"), "strong");
      checkPrice("Application", isAvailable(puppy) ? priceCents(puppy.price) : [], price, issue);
      const title = isAvailable(puppy) ? "Apply for " + puppy.name : "Puppy Application";
      if (field(page, "h1") !== title) issue("Application targets the wrong puppy or an unavailable puppy.");
    });
  }
  for (const litter of litters) {
    inspect(litterPath(litter), (page, issue) => checkLitterPage(page, litter, bySlug, issue));
    inspect("/apply?litter=" + litter.slug, (page, issue) => {
      checkPrice("Application", listingPrice(litter), field(first(page, ".application-puppy-price"), "strong"), issue);
    });
  }
  for (const breed of breeds) {
    const matching = item => item.breedSlug === breed.slug;
    const active = litters.filter(matching);
    const openings = available.filter(matching);
    const query = "?breed=" + breed.slug;
    inspect("/puppies/available" + query, (page, issue) => {
      if (attr(first(page, ".litter-browser-panel"), "aria-labelledby") !== "available-puppy-tab-" + breed.slug) issue("Wrong breed selected.");
      checkPuppyCards(page, openings, bySlug, "available", issue);
    });
    for (const stage of ["current", "upcoming"]) {
      inspect("/puppies/" + stage + "-litters" + query, (page, issue) => {
        if (attr(first(page, ".litter-browser-panel"), "aria-labelledby") !== "litter-tab-" + stage + "-" + breed.slug) issue("Wrong breed selected.");
        checkLitterCards(page, active.filter(l => l.stage === stage), ".litter-browser-card", issue);
      });
    }
    inspect("/puppies/" + breed.slug, (page, issue) => {
      checkPuppyCards(page, openings, bySlug, "breed", issue);
      const pairings = active.filter(l => l.stage !== "previous");
      if (["goldendoodle-puppies", "bernedoodle-puppies"].includes(breed.slug)) {
        const cards = all(first(page, ".golden-pairings"), "article");
        compareList(cards.map(c => href(first(c, "a"))), pairings.map(litterPath), "Breed pairings", issue);
        if (cards.some((c, i) => !normalize(field(c, "p")).startsWith(pairings[i]?.stage))) issue("Breed pairing stage is wrong.");
      }
      if (breed.slug !== "bernedoodle-puppies") {
        checkLitterCards(page, breed.slug === "goldendoodle-puppies" ? pairings : active, ".litter-card", issue);
      }
    });
    inspect("/previous-litters-" + normalize(breed.shortName), (page, issue) => {
      const cards = all(page, ".previous-litter-card");
      compareList(cards.map(c => href(first(first(c, ".litter-card-actions"), "a"))),
        archive.filter(matching).map(a => a.href), "Archive entries", issue);
      if (cards.some(c => /\$\s*\d|\b\d+ (?:puppies? )?available\b/i.test(text(c)))) issue("Archive advertises a price or opening.");
    });
  }
  for (const route of new Set([...policies.keys(), ...data.routes])) {
    if (!checked.has(route)) inspect(route);
  }
  return checked.size;
}
