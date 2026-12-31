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

function matchesTone(banner, tone) {
  return same(classes(banner).filter(c => /^is-(available|reserved|neutral)$/.test(c)), ["is-" + tone]);
}

function targetedApplication(link) {
  const url = new URL(link, "https://offline.invalid");
  return url.pathname === "/apply" && (url.searchParams.has("interest") || url.searchParams.has("litter"));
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
    if (normalize(text(banner)) !== state || !matchesTone(banner, tone) ||
        all(card, ".litter-puppy-status").length !== 1) report(label + " status or color differs from its record.");
    const price = field(card, home ? ".home-ready-puppy-price" : profile ? ".puppy-profile-price" : ".litter-puppy-price");
    // Some older profiles link directly to a historical page and have no
    // litters.json entry. If a price is shown there it must still be exact.
    const hidden = litter?.stage === "previous" || (profile && !litter && !isAvailable(puppy) && !price);
    checkCardPrice(label, card, hidden ? [] : priceCents(puppy.price), price.replace(/^Price:\s*/, ""), report);
    const links = all(card, "a").map(href);
    const apply = links.filter(targetedApplication);
    const canApply = isAvailable(puppy) && ["home", "profile", "available"].includes(kind);
    const expectedActions = canApply ? ["/apply?interest=" + puppy.slug] : [];
    if (!same(apply, expectedActions)) report(label + " application action disagrees with availability.");
    if (profile) {
      const mobile = all(page, ".sticky-mobile-cta");
      const actions = all(mobile[0], "a").map(href).filter(targetedApplication);
      if (mobile.length !== 1 || !same(actions, expectedActions)) report("Mobile application action disagrees with availability.");
    }
    if ((profile || kind === "available") && !links.includes(litter ? litterPath(litter) : "/" + puppy.litterSlug)) {
      report(label + " links to the wrong litter or archive.");
    }
    const born = fact(card, /^Born$/);
    if ((born || profile || kind === "breed") && born !== puppy.birthDate) report(label + " birth date differs from its record.");
    checkStatusCopy(field(card, profile ? ".puppy-profile-notes" : ".puppy-listing-notes"), [puppy], report);
  });
}

export function litterLabel(litter, detail) {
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
    const banner = first(card, ".litter-availability-banner");
    const wording = litterLabel(litter, false);
    const tone = /available$/i.test(wording) ? "available" : "neutral";
    if (text(banner) !== wording || !matchesTone(banner, tone) || all(card, ".litter-availability-banner").length !== 1) {
      report(label + " availability label or color is wrong.");
    }
    checkCardPrice(label, card, listingPrice(litter), field(first(card, ".litter-card-price"), "strong"), report);
  });
}

export function checkLitterPage(page, litter, bySlug, report) {
  const archived = litter.stage === "previous";
  const section = "/puppies/" + litter.stage + "-litters";
  const wrongStage = href(first(page, ".litter-detail-back")).split("?")[0] !== section ||
    field(page, ".litter-detail-status") !== litterLabel(litter, true);
  if (litter.derivedArchive && wrongStage) {
    report("Fully selected roster still appears outside Previous Litters. Review the selection labels and archive display.");
  } else if (field(page, "h1") !== litter.name || wrongStage) {
    report("Litter name, section or status differs from the roster.");
  }
  const facts = first(page, ".litter-primary-facts");
  const prices = archived ? [] : priceCents(litter.priceRange);
  checkCardPrice("Litter", facts, prices, fact(facts, /^Price$/), report);
  const action = href(first(first(page, ".litter-primary-cta-section"), "a"));
  if (action !== (archived ? "/apply" : "/apply?litter=" + litter.slug)) report("Wrong litter application destination.");
  const about = first(page, ".litter-about-disclosure");
  if (litter.roster.length) checkStatusCopy(text(about), litter.roster, report);
  const extra = text(about).match(/\$[\d,]+(?:\.\d+)?/g) || [];
  if (extra.some(amount => !prices.includes(priceCents(amount)[0]))) report("Additional litter price differs from the record.");
  if (litter.stage !== "upcoming" && fact(facts, /Birth/) !== litter.birthDate) report("Litter birth date differs from its record.");
  if (archived && (/\$\s*\d/.test(text(page)) || all(page, "a").some(a => targetedApplication(href(a))))) {
    report("Archived page still offers a price or an application for this litter.");
  }
  checkPuppyCards(page, litter.roster, bySlug, "litter", report);
}

function archiveOffer(page) {
  return /\$\s*\d|\b(?:\d+ (?:pupp(?:y|ies) )?available|puppies (?:are )?available|available (?:now|puppies))\b/i.test(text(page)) ||
    all(page, "a").some(a => targetedApplication(href(a)));
}

export function checkArchiveCards(page, expected, report) {
  const cards = all(page, ".previous-litter-card");
  compareList(cards.map(c => href(first(first(c, ".litter-card-actions"), "a"))),
    expected.map(a => a.href), "Archive entries", report);
  cards.forEach((card, i) => {
    const record = expected[i];
    if (!record) return;
    const count = field(card, ".previous-litter-card-summary").match(/\b(\d+) pupp(?:y|ies)\b/)?.[1];
    if (field(card, "h2") !== record.name || fact(card, /^Date$/) !== record.birthDate ||
        Number(count || 0) !== record.names.length) {
      report("Archive name, date or puppy count is wrong at position " + (i + 1) + ".");
    }
    if (archiveOffer(card)) report("Archive advertises a price, opening or targeted application.");
  });
}

export function checkHistoricalPage(page, record, report) {
  const panel = first(page, ".previous-litter-overview-panel");
  if (field(page, "h1") !== record.name || field(panel, "h2") !== "Previous litter" ||
      fact(panel, /^(Born|Delivery|Expected)$/) !== record.birthDate) {
    report("Historical name, stage or date differs from the archive.");
  }
  compareList(all(page, ".previous-puppy-photo-card").map(card => field(card, "h3")),
    record.names, "Historical puppy names", report);
  if (archiveOffer(page)) report("Historical page advertises a price, opening or targeted application.");
}

function checkPricing(page, pricing, report) {
  const cards = all(page, ".pricing-profile-card");
  compareList(cards.map(c => field(c, "h2")), pricing.map(p => p.breed), "Pricing groups", report);
  cards.forEach((card, i) => {
    const items = pricing[i]?.items || [];
    const labels = all(card, "dt").map(text);
    const amounts = all(card, "dd").map(text);
    if (labels.some(label => /\b(?:delivery|transport(?:ation)?|travel)\b/i.test(label)) ||
        labels.length !== items.length || amounts.length !== items.length ||
        items.some((item, j) => {
          const [label, amount] = item.split(": ");
          const recorded = priceCents(amount);
          return labels[j] !== label || !recorded.length || !same(recorded, priceCents(amounts[j]));
        })) report("Check pricing chart " + (i + 1) + " against pricing.json.");
  });
}

export function checkApplication(page, puppy, litter, report) {
  const active = !puppy || isAvailable(puppy);
  const title = !active ? "Puppy Application" : puppy ? "Apply for " + puppy.name :
    litter.stage === "previous" ? "Apply for a Similar Litter" : "Apply for " + litter.name;
  const summary = first(page, ".application-interest-summary");
  const links = all(page, ".application-litter-link").map(href);
  const expected = active && litter ? [litterPath(litter)] : [];
  if (field(page, "h1") !== title || Boolean(summary) !== active || !same(links, expected)) {
    report("Application targets the wrong puppy or litter.");
  }
  const prices = !active ? [] : puppy ? priceCents(puppy.price) : listingPrice(litter);
  const fields = all(page, ".application-puppy-price");
  if (fields.length !== (prices.length ? 1 : 0)) report("Unexpected or missing application price field.");
  checkCardPrice("Application", summary, prices, field(fields[0], "strong"), report);
}

export function checkAvailableGroups(page, litters, report) {
  const open = litters.filter(l => l.roster.some(isAvailable));
  const links = all(first(page, ".available-litter-jumps"), "a");
  const groups = all(page, ".available-litter-group");
  compareList(links.map(href), open.flatMap(l => ["#available-" + l.slug, "/apply?litter=" + l.slug]), "Litter shortcuts", report);
  compareList(groups.map(g => attr(first(g, "h2"), "id")), open.map(l => "available-" + l.slug), "Puppy groups", report);
  open.forEach((litter, i) => {
    const link = links[i * 2];
    const puppies = litter.roster.filter(isAvailable);
    if (field(link, "strong") !== litter.name || field(link, "span") !== puppies.length + " available" ||
        field(groups[i], "h2") !== litter.name || all(groups[i], ".litter-puppy-profile").length !== puppies.length) {
      report("Litter name or available count is wrong at position " + (i + 1) + ".");
    }
  });
}

export function inspectPages(render, model, data, report) {
  const { litters, bySlug, puppies, available, breeds, archive } = model;
  const checked = new Set();
  const archiveLinks = new Set(archive.map(record => record.href));
  let pricedLegacyProfiles = 0;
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
    inspect(puppyPath(puppy), (page, issue) => {
      checkPuppyCards(page, [puppy], bySlug, "profile", issue);
      if (!bySlug.has(puppy.litterSlug) && archiveLinks.has("/" + puppy.litterSlug) &&
          field(page, ".puppy-profile-price")) pricedLegacyProfiles++;
    });
    inspect("/apply?interest=" + puppy.slug, (page, issue) => checkApplication(page, puppy, bySlug.get(puppy.litterSlug), issue));
  }
  for (const litter of litters) {
    inspect(litterPath(litter), (page, issue) => checkLitterPage(page, litter, bySlug, issue));
    inspect("/apply?litter=" + litter.slug, (page, issue) => checkApplication(page, null, litter, issue));
  }

  // Check the initial tab as well as every explicit breed choice. The landing
  // pages can select the wrong breed even if the query links all work.
  for (const mode of ["available", "current", "upcoming"]) {
    const path = mode === "available" ? "/puppies/available" : "/puppies/" + mode + "-litters";
    const rows = litters.filter(l => l.stage === mode);
    const landing = breeds.find(b => rows.some(l => l.breedSlug === b.slug)) || breeds[0];
    for (const choice of [null, ...breeds]) {
      const breed = choice || landing;
      if (!breed) continue;
      const route = path + (choice ? "?breed=" + breed.slug : "");
      inspect(route, (page, issue) => {
        const prefix = mode === "available" ? "available-puppy-tab-" : "litter-tab-" + mode + "-";
        const selected = all(first(page, ".litter-browser-tabs"), "button").filter(b => attr(b, "aria-selected") === "true");
        if (!same(selected.map(b => attr(b, "id")), [prefix + breed.slug]) ||
            attr(first(page, ".litter-browser-panel"), "aria-labelledby") !== prefix + breed.slug) issue("Wrong breed selected.");
        const match = row => row.breedSlug === breed.slug;
        if (mode === "available") {
          checkAvailableGroups(page, litters.filter(match), issue);
          checkPuppyCards(page, available.filter(match), bySlug, mode, issue);
        } else {
          checkLitterCards(page, rows.filter(match), ".litter-browser-card", issue);
        }
      });
    }
  }
  for (const breed of breeds) {
    const matching = item => item.breedSlug === breed.slug;
    const active = litters.filter(matching);
    const openings = available.filter(matching);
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
    inspect("/previous-litters-" + normalize(breed.shortName),
      (page, issue) => checkArchiveCards(page, archive.filter(matching), issue));
  }
  // Redirect twins were already checked using the canonical litter detail.
  for (const record of archive) {
    if (!record.href.startsWith("/litters/")) inspect(record.href, (page, issue) => checkHistoricalPage(page, record, issue));
  }
  for (const route of new Set([...policies.keys(), ...data.routes])) {
    if (!checked.has(route)) inspect(route);
  }
  return { pages: checked.size, pricedLegacyProfiles };
}
