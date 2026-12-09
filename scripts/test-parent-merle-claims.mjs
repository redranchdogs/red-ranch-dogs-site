import assert from "node:assert/strict";
import { test } from "node:test";
import { verifiedMerleResult } from "../src/embarkMerle.js";
import { hasUnsupportedMerleClaim } from "./parent-merle-claims.mjs";

const sourceUrl = "https://app.embarkvet.com/pet/11111111-1111-4111-8111-111111111111/traits";
const parentWith = (genotype, url = sourceUrl) => ({ embarkMerle: { genotype, sourceUrl: url } });

test("no-merle wording requires a linked Embark N/N result", () => {
  for (const claim of ["No merle", "merle-free", "clear of merle", "does not carry a merle allele", "non-merle"]) {
    assert.equal(hasUnsupportedMerleClaim({}, claim), true);
    assert.equal(hasUnsupportedMerleClaim(parentWith("M*m"), claim), true);
    assert.equal(hasUnsupportedMerleClaim(parentWith("N/N", "https://example.test/traits"), claim), true);
    assert.equal(hasUnsupportedMerleClaim(parentWith("N/N"), claim), false);
  }
});

test("a sourced allele result preserves the reported genotype without a coat-color claim", () => {
  assert.deepEqual(verifiedMerleResult(parentWith("M*m")), {
    sourceUrl,
    text: "One merle allele (M*m). May express merle."
  });
  assert.equal(hasUnsupportedMerleClaim(parentWith("M*m"), "One merle allele (M*m). May express merle."), false);
  assert.equal(verifiedMerleResult(parentWith("M*m", "https://my.embarkvet.com/dog/fictional")), null);
  assert.equal(verifiedMerleResult(parentWith("unconfirmed")), null);
});
