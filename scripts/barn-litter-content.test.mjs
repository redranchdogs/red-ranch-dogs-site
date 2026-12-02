import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { URL } from "node:url";
import { applyBarnLitterContent, loadBarnLitterContent, projectBarnLitterContent, publicWebsitePuppy } from "./barn-litter-content.mjs";

const readJson = (file) => JSON.parse(readFileSync(new URL(file, import.meta.url), "utf8"));
const fixture = readJson("../contracts/litter-content/whitley-fixture.json");
const websiteLitters = readJson("../src/data/litters.json");
const websitePuppies = readJson("../src/data/puppies.json");
const slug = "whitley-waylon-november-2026";
const now = Date.parse(fixture.generatedAt);
const options = { litterSlugs: new Set([slug]), websiteLitters, websitePuppies, now };
const copy = () => JSON.parse(JSON.stringify(fixture));
const env = {
  BARN_LITTER_CONTENT_ENABLED: "true",
  BARN_LITTER_CONTENT_URL: "https://barn.example.test/api/publication/litter-content",
  BARN_LITTER_CONTENT_TOKEN: "fixture-token",
  BARN_LITTER_CONTENT_LITTERS: slug,
};

test("a default build keeps existing data and makes no Barn request", async () => {
  const publication = await loadBarnLitterContent({ env: {}, fetchImpl: () => assert.fail("Unexpected Barn request") });
  assert.equal(publication, null);
  const unchanged = applyBarnLitterContent(websiteLitters, websitePuppies, publication);
  assert.equal(unchanged.litters, websiteLitters);
  assert.equal(unchanged.puppies, websitePuppies);
});

test("public puppy data omits existing internal identifiers and family labels", () => {
  const record = { name: "Fixture puppy", sourcePuppyId: "internal", matchedFamilyDisplay: "Fixture family" };
  assert.deepEqual(publicWebsitePuppy(record), { name: "Fixture puppy" });
  assert.equal(record.sourcePuppyId, "internal");
});

test("the approved Whitley fixture fills all nine existing pages and keeps their public presentation", () => {
  const publication = projectBarnLitterContent(fixture, options);
  const { litters, puppies } = applyBarnLitterContent(websiteLitters, websitePuppies, publication);
  const original = websiteLitters.find((litter) => litter.slug === slug);
  const current = litters.find((litter) => litter.slug === slug);
  assert.equal(current.currentPhotoWeek, "Week 3");
  assert.deepEqual(current.puppySlugs, original.puppySlugs);
  assert.equal(current.puppySlugs.length, 9);
  assert.equal(current.availableDisplayMode, original.availableDisplayMode);
  assert.deepEqual(current.weeklyUpdateGallery, original.weeklyUpdateGallery);
  assert.equal(current.weeklyUpdateStatus, original.weeklyUpdateStatus);
  assert.equal(current.videoPlaylistUrl, original.videoPlaylistUrl);
  for (const profile of puppies.filter((puppy) => puppy.litterSlug === slug)) {
    const previous = websitePuppies.find((puppy) => puppy.slug === profile.slug);
    for (const field of ["name", "gender", "collarColor", "mainPhoto", "description", "status", "price", "goHomeDate", "youtube_video_url"]) {
      assert.equal(profile[field], previous[field]);
    }
    assert.deepEqual(profile.weeklyPhotos, previous.weeklyPhotos.map(({ week, photos }) => ({ week, photos })));
  }
  const photos = publication[0].puppies.flatMap((puppy) => puppy.weeklyPhotos.flatMap((group) => group.photos));
  assert.equal(photos.length, 27);
  assert.equal(photos.filter((photo) => photo.endsWith("-v2.jpg")).length, 12);
  assert.equal(puppies.find((puppy) => puppy.slug === "hook"), websitePuppies.find((puppy) => puppy.slug === "hook"));
});

test("new Barn photos and identities flow into the existing template without pricing or availability changes", () => {
  const snapshot = copy();
  const ellis = snapshot.litters[0].puppies[0];
  ellis.name = "Fixture Ellis";
  ellis.collar = "Silver";
  ellis.sex = "male";
  const nextCover = ellis.weeks[0].photos[1];
  ellis.weeks.push({ week: 4, photos: [nextCover] });
  delete ellis.youtubeVideoId;
  const publication = projectBarnLitterContent(snapshot, options);
  const { litters, puppies } = applyBarnLitterContent(websiteLitters, websitePuppies, publication);
  const projectedPuppy = puppies.find((puppy) => puppy.slug === ellis.slug);
  const projectedLitter = litters.find((litter) => litter.slug === slug);
  assert.equal(projectedPuppy.name, "Fixture Ellis");
  assert.equal(projectedPuppy.collarColor, "Silver");
  assert.equal(projectedPuppy.gender, "Male");
  assert.equal(projectedPuppy.mainPhoto, nextCover);
  assert.deepEqual(projectedPuppy.weeklyPhotos.map(({ week }) => week), ["Week 4", "Week 3"]);
  assert.equal(projectedPuppy.youtube_video_url, "");
  assert.equal(projectedPuppy.status, "Available");
  assert.equal(projectedPuppy.price, "$3,200");
  assert.equal(projectedLitter.currentPhotoWeek, "Week 4");
  assert.deepEqual(projectedLitter.weeklyUpdateGallery, [nextCover]);
  assert.equal(projectedLitter.litterAvailabilityConfirmed, false);
  assert.equal(projectedLitter.availableDisplayMode, "current-litters");
});

for (const [label, change, expected] of [
  ["unreviewed litter", (value) => { value.litters[0].approvedForWebsite = false; }, /approved scope/],
  ["unreviewed puppy", (value) => { value.litters[0].puppies[0].approvedForWebsite = false; }, /missing an approved/],
  ["incomplete roster", (value) => { value.litters[0].puppies.pop(); }, /does not match/],
  ["duplicate puppy route", (value) => { value.litters[0].puppies[0].slug = "whitley-astor"; }, /repeated or lacks/],
  ["puppy route from a different litter", (value) => { value.litters[0].puppies[0].slug = "hook"; }, /repeated or lacks/],
  ["unknown puppy route", (value) => { value.litters[0].puppies[0].slug = "whitley-new"; }, /repeated or lacks/],
  ["private fields", (value) => { value.litters[0].puppies[0].familyEmail = "fixture@example.test"; }, /outside the website contract/],
  ["commercial fields", (value) => { value.litters[0].puppies[0].price = "$0"; }, /outside the website contract/],
  ["stale snapshot", (value) => { value.generatedAt = "2026-11-30T00:00:00.000Z"; }, /invalid or stale/],
  ["future snapshot", (value) => { value.generatedAt = "2026-12-03T00:00:00.000Z"; }, /invalid or stale/],
  ["malformed photo", (value) => { value.litters[0].puppies[0].weeks[0].photos[0] = "/images/puppies/../hidden.png"; }, /outside the approved/],
  ["missing local photo", (value) => { value.litters[0].puppies[0].weeks[0].photos[0] = "/images/puppies/fixture-missing.png"; }, /outside the approved/],
  ["external video URL", (value) => { value.litters[0].puppies[0].youtubeVideoId = "https://unapproved.example.test"; }, /video ID is invalid/],
]) {
  test(`publication rejects ${label}`, () => {
    const snapshot = copy();
    change(snapshot);
    assert.throws(() => projectBarnLitterContent(snapshot, options), expected);
  });
}

test("only exact reviewed HTTPS image origins and public, unsigned URLs are accepted", () => {
  const snapshot = copy();
  const photos = snapshot.litters[0].puppies[0].weeks[0].photos;
  photos[0] = "https://images.example.test/puppies/ellis.webp";
  const allowed = { ...options, imageOrigins: new Set(["https://images.example.test"]) };
  assert.throws(() => projectBarnLitterContent(snapshot, options), /outside the approved/);
  assert.equal(projectBarnLitterContent(snapshot, allowed)[0].puppies[0].weeklyPhotos[0].photos[0], photos[0]);
  photos[0] += "?signature=example";
  assert.throws(() => projectBarnLitterContent(snapshot, allowed), /outside the approved/);
});

test("the reader uses an authenticated, scoped GET and rejects non-JSON success", async () => {
  const fetchImpl = (url, request) => {
    assert.equal(url.href, `${env.BARN_LITTER_CONTENT_URL}?litter=${slug}`);
    assert.equal(request.headers.Authorization, "Bearer fixture-token");
    assert.equal(request.method, "GET");
    assert.equal(request.redirect, "error");
    return globalThis.Response.json(fixture);
  };
  assert.equal((await loadBarnLitterContent({ env, now: () => now, fetchImpl }))[0].puppies.length, 9);
  await assert.rejects(loadBarnLitterContent({ env, fetchImpl: () => new globalThis.Response("<html>OK</html>") }), /successful JSON/);
});

test("oversize feed responses fail before building", async () => {
  const fetchImpl = () => globalThis.Response.json({ invalid: "x".repeat(257 * 1024) });
  await assert.rejects(loadBarnLitterContent({ env, fetchImpl }), /size limit/);
});
