// Expected public state comes from the records, never from a rendered card.
// Array order is the stable fallback for historical rosters without ranks.
import { canonicalArchiveHref } from "../litter-archive-routes.mjs";
import { upcomingBirthTime } from "../../src/upcomingLitterOrder.js";

export const normalize = value => String(value ?? "").trim().toLowerCase();
export const same = (left, right) => left.length === right.length && left.every((v, i) => v === right[i]);
export const puppyPath = puppy => "/puppies/" + puppy.slug;
export const litterPath = litter => "/litters/" + litter.slug;
export const isAvailable = puppy => normalize(puppy.status) === "available";
export const statusLabel = puppy => normalize(puppy.status) === "matched" ? "reserved" : normalize(puppy.status);
const selected = puppy => ["reserved", "selected", "sold", "gone home"].includes(statusLabel(puppy));
const validSlug = value => typeof value === "string" && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(value);
const validStates = new Set(["available", "reserved", "selected", "sold", "gone home", "pending", "waitlist pending",
  "waitlist matching", "guardian candidate", "availability to be confirmed"]);
const stages = new Map([["current litter", "current"], ["previous litter", "previous"],
  ["upcoming litter", "upcoming"], ["planned litter", "upcoming"]]);

// Compare exact cents, including the ends of a range. Never accept a price prefix,
// a second fee, an unlabelled amount or arbitrary text in a money field.
export function priceCents(value) {
  const amounts = String(value ?? "").trim().split(/\s*(?:[-–]|to)\s*/i);
  if (amounts.length > 2) return [];
  const cents = amounts.map(amount => {
    if (!/^\$(?:[1-9]\d{0,2}(?:,\d{3})+|[1-9]\d*)(?:\.\d{2})?$/.test(amount)) return NaN;
    const [dollars, fraction = "00"] = amount.slice(1).replaceAll(",", "").split(".");
    return Number(dollars + fraction);
  });
  return cents.every(Number.isSafeInteger) && !(cents[0] > cents[1]) ? cents : [];
}

function publicRows(rows, file, report) {
  const seen = new Set();
  return rows.filter((row, index) => {
    const location = file + " row " + (index + 1);
    const visibility = normalize(row?.visibility);
    if (["hidden", "private"].includes(visibility)) return false;
    const key = file === "previousLitters.json" ? String(row?.href || "").slice(1) : row?.slug;
    if (!["", "public"].includes(visibility) || !validSlug(key) ||
        (file === "previousLitters.json" && row.href !== "/" + key)) {
      report(location, "Verify visibility and the public identifier.");
      return false;
    }
    if (seen.has(key)) report(location, "Duplicate public identifier.");
    seen.add(key);
    return true;
  });
}

export function checkStatusCopy(text, states, report) {
  const count = states.filter(isAvailable).length;
  const claims = normalize(text).replace(/\s+/g, " ").split(/[.!?;]+|\b(?:but|however)\b/);
  for (let claim of claims) {
    // Photos or pickup slots being available say nothing about a puppy.
    claim = claim.trim().replace(/\b(?:guardian (?:family )?placement|payment|pickup|paperwork) is pending\b/g, "")
      .replace(/\b(?:photos?|videos?|updates?|appointments?|pickup slots?) (?:are|is) (?:now )?available\b/g, "");
    const closed = /\b(?:no longer available|not (?:currently )?available|no (?:more )?(?:available puppies|puppies (?:are )?(?:currently )?available)|fully (?:reserved|selected|sold)|(?:all (?:of )?(?:the )?|^)puppies (?:are |have been )?(?:all |now )?(?:reserved|selected|sold|matched)|sold out)\b/;
    const counts = [...claim.matchAll(/\b(\d+) (?:pupp(?:y|ies) )?(?:are |is )?(?:currently )?available\b/g)];
    const opening = /\b(?:is|are|still|currently|now) (?:currently |still |now )?available\b|^(?:puppies )?available\b|\bavailable (?:now|for reservation)\b/;
    const pending = /\bavailability (?:is )?pending\b/.test(claim);
    if (counts.some(m => Number(m[1]) !== count) || ((closed.test(claim) || pending) && count) ||
        (!count && !closed.test(claim) && !counts.length && opening.test(claim))) {
      report("Availability wording disagrees with the roster.");
    }
    if (states.length !== 1) continue;
    const state = statusLabel(states[0]);
    const label = claim.match(/(?:^|\bis |\bhas been )(?:now |already )?(reserved|sold|matched|pending)\b/)?.[1];
    if (label && statusLabel({ status: label }) !== state && !(label === "pending" && state.endsWith("pending"))) {
      report("Selection wording disagrees with the puppy status.");
    }
  }
}

function checkRanks(rows, required, report) {
  if (!required && !rows.some(p => p.birthOrder != null)) return;
  const ranks = rows.map(p => p.birthOrder);
  if (ranks.some((rank, i) => !Number.isSafeInteger(rank) || rank <= 0 || (i && rank <= ranks[i - 1]))) {
    report("Birth ranks are missing, invalid, duplicated or out of order.");
  }
}

function compareBirth(a, b) {
  return upcomingBirthTime(a) - upcomingBirthTime(b) || 0;
}

function checkRoster(litter, rows, report) {
  const expected = Array.isArray(litter.puppySlugs) ? litter.puppySlugs : [];
  const actual = rows.map(p => p.slug);
  const complete = Array.isArray(litter.puppySlugs) && new Set(expected).size === expected.length &&
    same([...expected].sort(), [...actual].sort());
  if (!complete) report("Puppy roster is incomplete, duplicated or linked to another litter.");
  else if (!same(actual, expected)) report("Puppy order differs between the two records.");
  checkRanks(rows, litter.stage === "current", report);
  if (rows.some(p => p.breedSlug !== litter.breedSlug || p.birthDate !== litter.birthDate)) {
    report("Puppy birth date or breed differs from the litter.");
  }
  if (litter.stage === "current" && complete && rows.length && rows.every(selected)) {
    // A complete selected roster belongs in Previous even before the next Hub refresh.
    litter.stage = "previous";
    litter.derivedArchive = true;
  }
  if (litter.stage === "previous") {
    if (!litter.derivedArchive) checkStatusCopy([litter.availabilitySummary, litter.availabilityNote].join(". "), rows, report);
    const promoted = litter.featuredAvailable || litter.litterAvailabilityConfirmed || litter.availableDisplayMode === "current-litters";
    if (rows.some(p => !selected(p)) || (!litter.derivedArchive && promoted)) {
      report("Archive contains an opening, an unresolved puppy or an active listing flag.");
    }
    return;
  }
  if (litter.stage === "upcoming" && rows.length) report("Upcoming litter has individual public profiles.");
  const available = rows.some(isAvailable);
  const approved = litter.featuredAvailable === true || litter.availableDisplayMode === "current-litters";
  const beforeProfiles = litter.stage === "current" && !rows.length && !expected.length &&
    litter.birthConfirmed === true && litter.litterAvailabilityConfirmed === true;
  if (available !== approved && !beforeProfiles) report("Listing approval and available puppy count disagree.");
  if (!beforeProfiles) checkStatusCopy([litter.availabilitySummary, litter.availabilityNote].join(". "), rows, report);
  const prices = priceCents(litter.priceRange);
  if (!prices.length || rows.some(p => {
    const [amount] = priceCents(p.price);
    return amount < prices[0] || amount > prices.at(-1);
  })) report("Check the recorded litter price or range against individual puppy prices.");
}

export function catalog(data, report) {
  const puppies = publicRows(data.puppies, "puppies.json", report);
  const litters = publicRows(data.litters, "litters.json", report).map(litter => ({
    ...litter, stage: stages.get(normalize(litter.status)),
    roster: puppies.filter(p => p.litterSlug === litter.slug)
  })).sort(compareBirth);
  const legacy = publicRows(data.previousLitters, "previousLitters.json", report);
  const bySlug = new Map(litters.map(litter => [litter.slug, litter]));
  const breeds = publicRows(data.breeds, "breeds.json", report);
  if (!breeds.length || (!litters.length && !legacy.length)) report("Catalog", "Missing public breeds or litters.");
  for (const litter of litters) {
    const issue = reason => report(litterPath(litter), reason);
    if (!litter.stage || !breeds.some(b => b.slug === litter.breedSlug)) issue("Unknown litter status or breed.");
    if (litter.stage !== "upcoming" && !Number.isFinite(upcomingBirthTime({ birthDate: litter.birthDate }))) {
      issue("Missing or invalid birth date.");
    }
    checkRoster(litter, litter.roster, issue);
  }
  const archive = litters.filter(l => l.stage === "previous" && (l.archivePuppyProfiles || l.derivedArchive))
    .map(l => ({ href: litterPath(l), name: l.name, birthDate: l.birthDate, breedSlug: l.breedSlug,
      names: l.roster.map(p => p.name) }));
  for (const record of legacy) {
    const href = canonicalArchiveHref(record.href);
    const birthDate = record.facts?.find(([key]) => ["Born", "Delivery", "Expected"].includes(key))?.[1];
    const breedSlug = breeds.find(b => b.shortName === record.group)?.slug;
    if (!breedSlug) report(record.href, "No public archive for this breed.");
    const profiles = puppies.filter(p => "/" + p.litterSlug === record.href);
    if (!bySlug.has(record.href.slice(1))) checkRanks(profiles, false, reason => report(record.href, reason));
    if (profiles.length && (!same(profiles.map(p => p.name), record.puppies || []) ||
        profiles.some(p => !selected(p) || p.birthDate !== birthDate || p.breedSlug !== breedSlug))) {
      report(record.href, "Historical roster, order, selection, birth date or breed disagrees with puppy records.");
    }
    const names = record.puppies || [];
    if (new Set(names.map(normalize)).size !== names.length || names.some(name => !normalize(name))) {
      report(record.href, "Historical roster contains missing or duplicated names.");
    }
    if (!archive.some(a => a.href === href)) archive.push({ href, name: record.name, birthDate, breedSlug, names });
  }
  for (const litter of litters) {
    if ((litter.stage === "previous") !== archive.some(a => a.href === litterPath(litter))) {
      report(litterPath(litter), "Archive membership disagrees with the litter stage.");
    }
  }
  for (const puppy of puppies) {
    const issue = reason => report(puppyPath(puppy), reason);
    const litter = bySlug.get(puppy.litterSlug);
    if (!litter && !legacy.some(a => a.href === "/" + puppy.litterSlug)) issue("Missing public litter or historical archive.");
    if (litter && puppy.litter && puppy.litter !== litter.name) issue("Puppy lists a different litter name than its linked record.");
    if (!validStates.has(statusLabel(puppy))) issue("Unknown public status.");
    if (priceCents(puppy.price).length !== 1) issue("Expected one recorded puppy price without fees.");
    if (!litter?.derivedArchive) checkStatusCopy(puppy.availabilityNote, [puppy], issue);
  }
  const available = litters.filter(l => l.stage === "current").flatMap(l => l.roster.filter(isAvailable));
  return { puppies, litters, breeds, bySlug, archive: archive.sort(compareBirth), available };
}
