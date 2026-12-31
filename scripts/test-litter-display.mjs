import assert from "node:assert/strict";
import test from "node:test";
import { breedListings, displayLitters, litterSection, sortedLitterEntries } from "../src/litterDisplay.js";
import { archiveNotes, litterCardAvailability, litterCardPrice } from "../src/litterCardAvailability.js";
import { sortPuppiesWithinLitters } from "../src/puppyBirthOrder.js";

const current = Object.freeze({
  slug: "sample", status: "Current Litter", puppySlugs: ["a", "b"], birthDate: "2026-09-02",
  goHomeDate: "2026-11-01", featuredAvailable: true, availabilityNote: "Check current availability."
});
const first = Object.freeze({ slug: "a", litterSlug: "sample", status: "Reserved", birthOrder: 1 });
const second = Object.freeze({ slug: "b", litterSlug: "sample", status: " matched ", birthOrder: 2 });
const selected = Object.freeze([second, first]);

test("only a complete selected roster moves to Previous, without a source change", () => {
  for (const snapshot of [true, false]) {
    const [past] = displayLitters([current], selected, snapshot);
    assert.equal(past.status, "Previous Litter");
    assert.equal(past.slug, current.slug);
    assert.equal(past.archivePuppyProfiles, true);
    assert.equal(past.archivedBySelection, true);
    assert.equal(past.featuredAvailable, false);
    assert.equal(past.availabilityNote, "");
    assert.equal(litterCardAvailability(past, selected).label, "Previous litter");
    assert.equal(litterCardPrice(past, selected), null);
  }
  assert.equal(current.status, "Current Litter");
  assert.equal(displayLitters([current], [first, { ...second, status: "Available" }])[0].status, "Current Litter");
});

test("a hidden, partial, ambiguous or unconfirmed roster stays current", () => {
  for (const roster of [
    [], [first], [first, first], [...selected, { ...first, slug: "extra" }],
    [first, { ...second, slug: "other" }], [first, { ...second, litterSlug: "other" }],
    ...["hidden", "private"].map(visibility => [first, { ...second, visibility }]),
    ...["Available", "Waitlist Pending", "Waitlist matching", "Pending", "Guardian Candidate",
      "Availability to be confirmed", "", null].map(status => [first, { ...second, status }])
  ]) {
    assert.equal(displayLitters([current], roster)[0].status, "Current Litter");
    assert.equal(displayLitters([current], roster, true)[0].status, "Current Litter");
    assert.notEqual(litterCardAvailability(current, roster).tone, "reserved");
  }
  for (const puppySlugs of [[], undefined, ["a", "a"], ["a", "b", "missing"]]) {
    const incomplete = { ...current, puppySlugs };
    assert.equal(displayLitters([incomplete], selected)[0].status, "Current Litter");
  }
});

test("planned, upcoming and manually archived litters retain their stage", () => {
  for (const status of ["Planned Litter", "Upcoming Litter", "Previous Litter"]) {
    const pairing = { ...current, status };
    assert.equal(displayLitters([pairing], selected)[0], pairing);
    assert.equal(displayLitters([pairing], [])[0], pairing);
  }
});

test("breed links keep upcoming litters and follow the last selection in birth order", () => {
  const breed = "sample-breed";
  const present = { ...current, breedSlug: breed };
  const planned = { slug: "future", breedSlug: breed, status: "Planned Litter", expectedTiming: "March 2027" };
  const source = [planned, { ...planned, slug: "other", breedSlug: "another-breed" }, present];
  const available = selected.map(puppy => ({ ...puppy, breedSlug: breed, status: "Available" }));
  const open = breedListings(breed, displayLitters(source, available), available);
  assert.deepEqual(open.available.map(item => item.slug), ["a", "b"]);
  assert.deepEqual(open.pairings.map(litterSection), ["/puppies/current-litters", "/puppies/upcoming-litters"]);
  const closed = selected.map(puppy => ({ ...puppy, breedSlug: breed }));
  const litters = displayLitters(source, closed);
  assert.equal(litterSection(litters[0]), "/puppies/previous-litters");
  assert.deepEqual(breedListings(breed, litters, closed), { available: [], pairings: [planned] });
});

test("archive notes preserve history without obsolete invitations or prices", () => {
  assert.deepEqual(archiveNotes([
    "One puppy was reserved for a family from the waitlist.",
    "Our first litter. Puppies will be $3,200. We recommend joining the breed waitlist early.",
    "Join our waitlist."
  ]), ["One puppy was reserved for a family from the waitlist.", "Our first litter."]);
});

test("birth dates outrank pickup dates and puppy ranks start over in each litter", () => {
  const older = { ...current, slug: "earlier", birthDate: "August 20, 2026", goHomeDate: "2026-11-08" };
  const third = { slug: "c", litterSlug: "earlier", birthOrder: 3 };
  const pups = [...selected, third];
  const litters = displayLitters([current, older], pups);
  assert.deepEqual(litters.map(l => l.slug), ["earlier", "sample"]);
  assert.deepEqual(sortPuppiesWithinLitters(pups, pups, litters).map(p => p.slug), ["c", "a", "b"]);
});

test("one archive entry per canonical URL keeps repeat pairings in birth order", () => {
  const recent = { href: "/litters/new", litter: { ...current, name: "Example pair" } };
  const older = { href: "/earlier", litter: { name: "Example pair", facts: [["Delivery", "June 4, 2025"]] } };
  const upcoming = { href: "/litters/next", litter: { expectedTiming: "Early January 2027" } };
  assert.deepEqual(sortedLitterEntries([upcoming, recent, older, { ...older, href: recent.href }]), [older, recent, upcoming]);
});
