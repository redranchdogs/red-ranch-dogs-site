import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { catalog } from "./accuracy/catalog.mjs";
import { inspectPages } from "./accuracy/pages.mjs";
import { renderOffline } from "./accuracy/render.mjs";

const read = name => JSON.parse(readFileSync(new URL("../src/data/" + name + ".json", import.meta.url), "utf8"));

// Only the breed tabs and standard pricing chart come from the site. All
// litters, puppies and archives are replaced in memory before App.jsx loads.
function fixture() {
  const breeds = read("breeds");
  const litters = [];
  const puppies = [];
  function add(slug, group, birthDate, states) {
    const { slug: breedSlug, name: breed } = breeds[group];
    const common = { breedSlug, breed, birthDate, visibility: "public", goHomeDate: "August 27, 2026" };
    const name = slug + " pairing";
    const puppySlugs = Object.keys(states).map(key => slug + "-" + key.toLowerCase());
    litters.push({
      ...common, name, slug, puppySlugs, status: "Current Litter", birthConfirmed: true,
      mama: "Example mother", stud: "Example father", litterPriceConfirmed: true, priceRange: "$3,200",
      featuredAvailable: Object.values(states).includes("Available")
    });
    Object.entries(states).forEach(([puppy, status], i) => puppies.push({
      ...common, name: puppy, slug: puppySlugs[i], litterSlug: slug, litter: name,
      birthOrder: i + 1, status, gender: "Female", price: "$3,200"
    }));
  }
  add("orchard", 0, "June 20, 2026", { Plum: "Available", Apple: "Reserved" });
  add("pond", 0, "May 30, 2026", { Tulip: "Available", Fern: "Available" });
  add("grove", 1, "June 13, 2026", { Zinnia: "Pending", Acorn: "Pending" });
  add("cedar", 2, "May 22, 2026", { Zest: "Reserved", Amber: "Matched" });
  // Simulate the interval between selection and the next source review.
  Object.assign(litters.at(-1), { featuredAvailable: true, availabilityNote: "Puppies available." });
  puppies.push({ name: "PrivateFixture", slug: "private-fixture", litterSlug: "pond",
    visibility: "private", status: "Available", price: "$9,999" });
  return { breeds, litters, puppies, previousLitters: [], pricing: read("pricing"), routes: [] };
}

async function rehearse(t, data, mismatch = false) {
  const before = globalThis.structuredClone(data);
  const network = t.mock.method(globalThis, "fetch", () => { throw new Error("Unexpected network request"); });
  const problems = [];
  const report = (route, problem) => problems.push(route + " | " + problem);
  const model = catalog(data, report);
  const { pages, pricedLegacyProfiles } = await renderOffline(render => inspectPages(route => {
    const html = render(mismatch && route === "/puppies/available" ? route + "?breed=" + data.breeds[1].slug : route);
    assert.ok(!/PrivateFixture|private-fixture/.test(html), "A nonpublic puppy was rendered.");
    return html;
  }, model, data, report), [{
    name: "fictional-catalog",
    enforce: "pre",
    load(id) {
      const key = id.match(/\/src\/data\/(puppies|litters|previousLitters)\.json$/)?.[1];
      if (key) return JSON.stringify(data[key]);
    }
  }]);
  assert.ok(pages >= 50);
  assert.equal(pricedLegacyProfiles, 0);
  assert.equal(network.mock.callCount(), 0);
  assert.deepEqual(data, before);
  if (!mismatch) assert.deepEqual(problems, []);
  return { model, problems };
}

test("real React pages keep birth order, a price range, pending profiles and a newly selected archive", async t => {
  const data = fixture();
  data.litters[1].priceRange = "$3,200–$3,500";
  data.puppies.find(p => p.slug === "pond-fern").price = "$3,500";
  const { model } = await rehearse(t, data);
  assert.deepEqual(model.available.map(p => p.name), ["Tulip", "Fern", "Plum"]);
  assert.deepEqual(model.archive.map(a => a.href), ["/litters/cedar"]);
});

test("the last selection removes every opening and moves each complete roster to Previous", async t => {
  const data = fixture();
  data.puppies.forEach(p => { if (p.visibility === "public") p.status = "Reserved"; });
  const { model } = await rehearse(t, data);
  assert.equal(model.available.length, 0);
  assert.deepEqual(model.archive.map(a => a.href), ["/litters/cedar", "/litters/pond", "/litters/grove", "/litters/orchard"]);
});

test("Sold and Gone home close complete current litters even with stale promotion flags", async t => {
  const data = fixture();
  const states = ["Sold", "Gone home", "Selected", "Matched", "Reserved", "sold", " GONE HOME ", "Reserved"];
  data.puppies.filter(p => p.visibility === "public").forEach((p, i) => {
    p.status = states[i];
    Object.assign(p, { availabilityNote: "Available now. Apply for this puppy." });
  });
  for (const litter of data.litters) {
    Object.assign(litter, { featuredAvailable: true, litterAvailabilityConfirmed: true,
      availableDisplayMode: "current-litters", availabilitySummary: "Two puppies are available." });
  }
  const { model } = await rehearse(t, data);
  assert.equal(model.available.length, 0);
  assert.deepEqual(model.archive.map(a => a.href), ["/litters/cedar", "/litters/pond", "/litters/grove", "/litters/orchard"]);
});

test("an explicit archive keeps Sold and Gone home labels while a partial selection keeps its opening", async t => {
  const data = fixture();
  Object.assign(data.litters[0], { status: "Previous Litter", featuredAvailable: false, archivePuppyProfiles: true });
  data.puppies[0].status = "Sold";
  data.puppies[1].status = "Gone home";
  data.puppies[2].status = "Sold";
  const { model } = await rehearse(t, data);
  assert.deepEqual(model.available.map(p => p.name), ["Fern"]);
  assert.deepEqual(model.archive.map(a => a.href), ["/litters/cedar", "/litters/orchard"]);
});

test("an approved litter without profiles can appear without inventing individual openings", async t => {
  const data = fixture();
  data.puppies = data.puppies.filter(p => p.litterSlug !== "orchard");
  Object.assign(data.litters[0], { puppySlugs: [], publicListingStage: "awaiting-puppy-profiles",
    featuredAvailable: false, litterAvailabilityConfirmed: true });
  const { model } = await rehearse(t, data);
  assert.deepEqual(model.available.map(p => p.name), ["Tulip", "Fern"]);
});

test("a wrong default tab is caught even when every explicit breed link works", async t => {
  const { problems } = await rehearse(t, fixture(), true);
  assert.ok(problems.includes("/puppies/available | Wrong breed selected."));
  assert.ok(problems.every(problem => problem.startsWith("/puppies/available | ")));
});
