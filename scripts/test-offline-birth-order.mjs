import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { reviewBirthOrder } from "./offline/birth-order.mjs";
import { readTable } from "./offline/inputs.mjs";

const litter = { slug: "grove", puppySlugs: ["plum", "apple"], birthDate: "May 12, 2026" };
const puppies = litter.puppySlugs.map(slug => ({ slug, litterSlug: litter.slug, birthDate: litter.birthDate }));
const rows = puppies.map((p, i) => ({ puppy_slug: p.slug, litter_slug: p.litterSlug,
  birth_date: "2026-05-12", birth_time: i ? "11:03" : "09:05" }));
const links = rows.map((r, i) => ({ puppyId: "fake-" + i, litterId: "fake-group",
  puppySlug: r.puppy_slug, litterSlug: r.litter_slug }));
const native = links.map((link, i) => ({ id: link.puppyId, litter_id: link.litterId,
  birth_time: rows[i].birth_time, birth_date: rows[i].birth_date }));
const examine = (...inputs) => reviewBirthOrder(puppies, [litter], inputs).results[0];
const confirmed = result => {
  assert.deepEqual(result.issues, []);
  return result.ordered.map(r => [r.slug, r.rank, r.basis]);
};
const rank = "recorded rank";
const time = "recorded time";
const chronological = [["plum", 1, time], ["apple", 2, time]];

test("recorded timestamps outrank row order and never change input or infer a new time", () => {
  const input = { puppies: [...rows].reverse() };
  const before = globalThis.structuredClone(input);
  assert.deepEqual(confirmed(examine(input)), chronological);
  assert.deepEqual(input, before);
  const reversed = examine(rows.map((r, i) => ({ ...r, birth_time: rows[1 - i].birth_time })));
  assert.equal(reversed.reordered, true);
  assert.deepEqual(confirmed(reversed), [["apple", 1, time], ["plum", 2, time]]);
});

test("Barn tables use a verified identity map or an existing exact website source id", () => {
  const barn = { tables: { puppies: [...native].reverse(), puppy_weights: [{ recorded_at: "ignored" }] } };
  const checked = reviewBirthOrder(puppies, [litter], [barn], links);
  assert.deepEqual(confirmed(checked.results[0]), chronological);
  const stored = puppies.map((p, i) => ({ ...p, sourcePuppyId: native[i].id }));
  assert.deepEqual(confirmed(reviewBirthOrder(stored, [litter], [barn]).results[0]), chronological);
  const unknown = reviewBirthOrder(puppies, [litter], [barn]);
  assert.equal(unknown.unmatched.length, 2);
  assert.deepEqual(unknown.results[0].ordered, []);
  for (const bad of [[...links, links[0]], [{ ...links[0], litterSlug: "other" }],
    [links[0], { ...links[1], puppySlug: "plum" }], [{ ...links[0], litterId: "other" }]]) {
    assert.throws(() => reviewBirthOrder(puppies, [litter], [barn], bad));
  }
});

test("an extra sibling or inconsistent litter ID in another file blocks ranking in either file order", () => {
  const identified = rows.map((row, i) => ({ ...row, ...native[i] }));
  const extra = [{ id: "other", litter_id: "fake-group" }];
  const conflict = [{ ...identified[0], litter_id: "other" }];
  for (const files of [[extra, identified], [identified, extra]]) {
    assert.deepEqual(examine(...files).ordered, []);
  }
  assert.throws(() => examine(identified, conflict));
  assert.throws(() => examine(conflict, identified));
});

test("nested CRM exports use only the individual birth fields and verify the parent link", () => {
  const crm = { payload: { litters: [{ ops_litter_id: "fake-group", birthDate: "2026-05-12",
    puppies: native.map((p, i) => ({ ops_puppy_id: p.id, birth_order: String(i + 1),
      birth_time: p.birth_time, original_birth_at: i ? "2026-05-12T16:03:00Z" : "2026-05-12T09:05:00-05:00" })) }] } };
  const review = () => reviewBirthOrder(puppies, [litter], [crm], links).results[0];
  assert.deepEqual(confirmed(review()), [["plum", 1, rank], ["apple", 2, rank]]);
  const first = crm.payload.litters[0].puppies[0];
  delete first.birth_order;
  delete first.original_birth_at;
  assert.deepEqual(review().ordered, [], "a litter date cannot fill a missing individual date");
  Object.assign(first, { ops_litter_id: "other" });
  assert.throws(review);
});

test("explicit orders, timestamps and the website must agree in each litter", () => {
  const explicit = puppies.map((p, i) => ({ source_slug: p.slug, litter_slug: p.litterSlug, birthOrder: i + 1 }));
  assert.deepEqual(confirmed(examine(explicit)), [["plum", 1, rank], ["apple", 2, rank]]);
  assert.deepEqual(confirmed(examine(rows, explicit)), [["plum", 1, rank], ["apple", 2, rank]]);
  assert.deepEqual(confirmed(examine(rows, explicit.slice(0, 1))), [["plum", 1, rank], ["apple", 2, time]]);
  const reversed = explicit.map((row, i) => ({ ...row, birthOrder: 2 - i }));
  for (const files of [[rows, reversed], [explicit, reversed],
    [rows, [{ ...rows[1], birth_time: "12:45" }]], [[...explicit, explicit[0]]]]) {
    const result = examine(...files);
    assert.ok(result.issues.length);
    assert.deepEqual(result.ordered, []);
  }
  const wrongWebsite = [{ ...puppies[0], birthOrder: 2 }, puppies[1]];
  const review = reviewBirthOrder(wrongWebsite, [litter], [rows]).results[0];
  assert.ok(review.issues.includes("website rank conflict"));
  assert.deepEqual(review.ordered, []);
});

test("never infer a position from an incomplete roster, display fields, duplicate, imprecise or unrecorded times", () => {
  for (const input of [
    rows.slice(1), [...rows, rows[1]], [...rows, { ...rows[0], puppy_slug: "extra" }],
    rows.map(r => ({ ...r, birth_time: "09:05" })),
    rows.map((r, i) => ({ ...r, birth_time: i ? "09:05:59" : "09:05" })),
    rows.map((r, i) => ({ ...r, birth_time: "", birthOrderDisplay: i + 1, rank: i + 1, recorded_at: r.birth_time })),
    rows.map((r, i) => ({ ...r, birth_time: "", birthOrder: i + 2 })),
    rows.map(r => ({ ...r, birthOrder: 1 })),
    rows.map(r => ({ ...r, puppy_slug: undefined, name: r.puppy_slug, collar: r.puppy_slug })),
    rows.map(r => ({ ...r, litter_slug: undefined })),
    ...[{ birth_time: "24:01" }, { birth_time: "09:80" }, { birth_time: "9ish" }, { birth_date: "2026-02-30" },
      { birth_date: "2026-05-11" }, { birth_date: "" }, { birth_at: "2026-05-12T09:05:00" },
      { birth_at: "2026-05-12T14:06:00Z" }, { ownerBirthDate: "2026-05-13" }, { birth_precision: "date" },
      ...[0, -2, 1.5, "3rd", true, "01", [], 2 ** 53].map(birth_order => ({ birth_order }))
    ].map(change => [{ ...rows[0], ...change }, rows[1]])
  ]) {
    const review = examine(input);
    assert.ok(review.issues.length);
    assert.deepEqual(review.ordered, []);
  }
  assert.throws(() => examine([]));
  assert.throws(() => examine([{ ...rows[0], litter_slug: "other" }, rows[1]]));
  assert.equal(examine().ordered.length, 0);
});

test("Chicago summer, midnight, spring gap and fall fold do not depend on the machine timezone", () => {
  function review(dates, times, at = []) {
    const site = puppies.map((p, i) => ({ ...p, birthDate: dates[i] }));
    return reviewBirthOrder(site, [litter], [rows.map((r, i) => ({ ...r,
      birth_date: dates[i], birth_time: times[i], birth_at: at[i] }))]).results[0];
  }
  assert.deepEqual(confirmed(review(["2026-05-12", "2026-05-13"], ["23:58", "00:02"])), chronological);
  assert.deepEqual(review(["2026-03-08", "2026-03-08"], ["02:30", "03:00"]).ordered, []);
  const fall = ["2026-11-01", "2026-11-01"];
  assert.deepEqual(review(fall, ["01:55", "01:20"]).ordered, []);
  assert.deepEqual(confirmed(review(fall, ["01:55", "01:20"],
    ["2026-11-01T01:55:00-05:00", "2026-11-01T01:20:00-06:00"])), chronological);
});

test("strict spreadsheet reading keeps quoted fields together and rejects bad row shapes", () => {
  assert.deepEqual(readTable('a,b\r\n"one, two","line\n""two"""\r\n', ","), [["a", "b"], ["one, two", 'line\n"two"']]);
  assert.deepEqual(readTable("a\tb\nx\t\n", "\t"), [["a", "b"], ["x", ""]]);
  for (const input of ['a,b\n"unfinished', 'a,b\n"bad"x,y', "a,b\nx", "a,b\nx,y,z", ""]) {
    assert.throws(() => readTable(input, ","));
  }
});

test("the dry run prints public keys or positions only, ignores private notes and makes no files", t => {
  const folder = mkdtempSync(path.join(tmpdir(), "offline-birth-"));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  const file = path.join(folder, "private-canary.csv");
  const command = ["scripts/review-birth-order.mjs", file];
  const run = status => {
    const result = spawnSync(process.execPath, command, { encoding: "utf8", env: {} });
    assert.equal(result.status, status);
    assert.doesNotMatch(result.stdout + result.stderr, /private-canary|not-a-public-slug|secret-test-value|07:13/);
  };
  const csv = 'litter_slug,source_slug,birth_time,notes\nexample,not-a-public-slug,07:13,"secret-test-value, extra"';
  writeFileSync(file, csv);
  run(1);
  assert.deepEqual(readdirSync(folder), [path.basename(file)]);
  assert.equal(readFileSync(file, "utf8"), csv);
  writeFileSync(file, "litter_slug,litter_slug\nsecret-test-value,x");
  run(2);
  command.push("--write");
  run(2);
});
