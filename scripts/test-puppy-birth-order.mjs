import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  birthOrderRank,
  comparePuppiesByBirthOrder,
  sortPuppiesByBirthOrder,
  sortPuppiesWithinLitters
} from "../src/puppyBirthOrder.js";

const records = [
  { slug: "late-file", name: "Late File" },
  { slug: "second", name: "Second", birthOrder: 2 },
  { slug: "first", name: "First", birthOrder: 1 },
  { slug: "missing-a", name: "Missing A" },
  { slug: "also-second", name: "Also Second", birthOrder: 2 },
  { slug: "missing-b", name: "Missing B", birthOrder: null },
  { slug: "zero", name: "Zero", birthOrder: 0 },
  { slug: "third", name: "Third", birthOrder: 3 }
];

assert.equal(birthOrderRank({ birthOrder: 1 }), 1);
assert.equal(birthOrderRank({}), Number.POSITIVE_INFINITY);
assert.equal(birthOrderRank({ birthOrder: 0 }), Number.POSITIVE_INFINITY);
assert.equal(comparePuppiesByBirthOrder(records[2], records[1], 2, 1) < 0, true);

assert.deepEqual(
  sortPuppiesByBirthOrder(records).map((puppy) => puppy.slug),
  ["first", "second", "also-second", "third", "late-file", "missing-a", "missing-b", "zero"]
);

const mixedLitters = [
  { slug: "luna-b", litterSlug: "luna", birthOrder: 2 },
  { slug: "whitley-a", litterSlug: "whitley" },
  { slug: "luna-a", litterSlug: "luna", birthOrder: 1 },
  { slug: "luna-missing", litterSlug: "luna" },
  { slug: "whitley-b", litterSlug: "whitley" }
];
assert.deepEqual(
  sortPuppiesWithinLitters(mixedLitters).map((puppy) => puppy.slug),
  ["luna-a", "luna-b", "luna-missing", "whitley-a", "whitley-b"]
);

const puppies = JSON.parse(readFileSync(new URL("../src/data/puppies.json", import.meta.url), "utf8"));
const litters = JSON.parse(readFileSync(new URL("../src/data/litters.json", import.meta.url), "utf8"));
assert.equal(
  puppies.some((puppy) => puppy.litterSlug === "mabel-bram-december-2026"),
  false,
  "Mabel + Bram has no puppy records yet"
);
assert.deepEqual(
  litters.find((litter) => litter.slug === "mabel-bram-december-2026")?.puppySlugs,
  []
);

const expectedBirthOrders = {
  "luna-rose-sundance-december-2026": [
    ["luna-rose-fezzik", 1],
    ["luna-rose-westley", 2],
    ["luna-rose-inigo", 3],
    ["luna-rose-buttercup", 4],
    ["luna-rose-valerie", 5]
  ],
  "whitley-wyatt-november-2026": [
    ["whitley-liberty", 1],
    ["whitley-astoria", 2],
    ["whitley-ellis", 3],
    ["whitley-astor", 4],
    ["whitley-lennox", 5],
    ["whitley-sutton", 6],
    ["whitley-mercer", 7],
    ["whitley-macy", 8],
    ["whitley-crosby", 9]
  ]
};

for (const [litterSlug, expected] of Object.entries(expectedBirthOrders)) {
  const litterPuppies = puppies.filter((puppy) => puppy.litterSlug === litterSlug);
  assert.deepEqual(
    litterPuppies.map((puppy) => [puppy.slug, puppy.birthOrder]),
    expected,
    `${litterSlug}: puppies.json records follow birth order`
  );
  assert.deepEqual(
    litters.find((litter) => litter.slug === litterSlug)?.puppySlugs,
    expected.map(([slug]) => slug),
    `${litterSlug}: puppySlugs follow birth order`
  );
  assert.deepEqual(
    sortPuppiesByBirthOrder(litterPuppies, puppies).map((puppy) => puppy.slug),
    expected.map(([slug]) => slug),
    `${litterSlug}: rendered sort follows birth order`
  );
}

for (const litter of litters) {
  const litterPuppies = puppies.filter((puppy) => puppy.litterSlug === litter.slug);
  const sorted = sortPuppiesByBirthOrder(litterPuppies, puppies);
  const withOrder = sorted.filter((puppy) => Number.isInteger(puppy.birthOrder) && puppy.birthOrder > 0);
  const withoutOrder = sorted.filter((puppy) => !(Number.isInteger(puppy.birthOrder) && puppy.birthOrder > 0));
  assert.deepEqual(
    withOrder.map((puppy) => puppy.birthOrder),
    [...withOrder.map((puppy) => puppy.birthOrder)].sort((a, b) => a - b),
    `${litter.slug}: birthOrder ascending`
  );
  assert.deepEqual(
    sorted.map((puppy) => puppy.slug),
    [...withOrder, ...withoutOrder].map((puppy) => puppy.slug),
    `${litter.slug}: missing birthOrder last`
  );
  if (!litterPuppies.some((puppy) => Number.isInteger(puppy.birthOrder))) {
    assert.deepEqual(
      sorted.map((puppy) => puppy.slug),
      litterPuppies.map((puppy) => puppy.slug),
      `${litter.slug}: file order is the stable tiebreak when birthOrder is absent`
    );
  }
}

console.log("Puppy birth-order sort passed: ascending birthOrder, missing last, stable file-order ties, and litter grouping preserved.");
