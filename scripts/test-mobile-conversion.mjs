import assert from "node:assert/strict";
import test from "node:test";
import { availableListingSummary } from "../src/availableListingSummary.js";
import { claimFormStart, resetFormStarts } from "../src/formStart.js";
import { ga4LocationParamNames, ga4PageLocation } from "../src/ga4Location.js";

test("GA4 page_location keeps only the ad attribution allowlist", () => {
  const search = [
    "email=family@example.com",
    "interest=amy",
    "breed=goldendoodle-puppies",
    "fbclid=should-not-pass",
    "gclid=test-gclid",
    "utm_source=google",
    "utm_medium=cpc",
    "utm_campaign=puppies",
    "utm_content=ad-1",
    "utm_term=goldendoodle",
    "gbraid=test-gbraid",
    "wbraid=test-wbraid",
    "phone=555-010-0000"
  ].join("&");
  const view = ga4PageLocation({
    origin: "https://www.redranchdogs.com",
    pathname: "/puppies/available/",
    search: `?${search}`
  });

  assert.equal(view.page_path, "/puppies/available");
  assert.equal(
    view.page_location,
    "https://www.redranchdogs.com/puppies/available?gclid=test-gclid&gbraid=test-gbraid&wbraid=test-wbraid&utm_source=google&utm_medium=cpc&utm_campaign=puppies&utm_content=ad-1&utm_term=goldendoodle"
  );
  for (const key of ga4LocationParamNames) {
    assert.match(view.page_location, new RegExp(`[?&]${key}=`));
  }
  assert.doesNotMatch(view.page_location, /email|family@|interest|breed|fbclid|phone|555/);
});

test("GA4 page_location stays on the clean path when no allowlisted params are present", () => {
  const view = ga4PageLocation({
    origin: "https://www.redranchdogs.com",
    pathname: "/apply",
    search: "?interest=amy&email=family@example.com"
  });

  assert.equal(view.page_path, "/apply");
  assert.equal(view.page_location, "https://www.redranchdogs.com/apply");
});

test("form_start is claimed once per form per page view", () => {
  resetFormStarts();
  assert.equal(claimFormStart("contact", "/contact"), true);
  assert.equal(claimFormStart("contact", "/contact"), false);
  assert.equal(claimFormStart("application", "/apply"), true);
  resetFormStarts();
  assert.equal(claimFormStart("contact", "/contact"), true);
  assert.equal(claimFormStart("application", "/apply"), true);
});

test("available listing summary uses listed counts and go-home bounds only", () => {
  const litters = new Map([
    ["first-litter", { goHomeDate: "December 12-14, 2026" }],
    ["daisy", { goHome: "December 17-19, 2026" }],
    ["whitley", { goHomeDate: "Estimated December 30, 2026 - January 1, 2027" }]
  ]);
  const puppies = [
    { litterSlug: "first-litter" },
    { litterSlug: "first-litter" },
    { litterSlug: "daisy" },
    { litterSlug: "whitley", breed: "Multigen Mini Goldendoodle" }
  ];
  const summary = availableListingSummary(puppies, litters);

  assert.equal(summary, "4 puppies are listed in 3 litters. Go-home dates run from December 12, 2026 to January 1, 2027.");
  assert.doesNotMatch(summary, /Micro|ready now|about 2 minutes|health|genetic/i);
  assert.doesNotMatch(summary, /Mini/);
  assert.equal(availableListingSummary([]), "");
  assert.equal(
    availableListingSummary([{ litterSlug: "first-litter", goHomeDate: "December 12-14, 2026" }], new Map()),
    "1 puppy is listed in 1 litter. Go-home dates run from December 12, 2026 to December 14, 2026."
  );
});
