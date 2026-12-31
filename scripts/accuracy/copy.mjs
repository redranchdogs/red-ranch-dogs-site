// These checks are independent of the copy constants used by the pages.
const studRule = /\bstud (?:service )?fees? (?:is |are )?(?:non[ -]?refundable|not refundable)\b/;
const timing = /\b(?:between )?(?:2|two)\s*(?:and|to|-)\s*(?:4|four)[ -]weeks?(?: old| of age)?\b/;
const depositOrder = /\b(?:deposit order|order of (?:their )?deposits?)\b/;
const pick = /\b(?:picks?|picking|choos(?:e|ing)|select(?:ing|ions?|s)?)\b(?![ -]up\b)/;
const wrongOrder = /\b(?:first[ -]come|application order|order of (?:their )?applications?|random(?: order|ly)?|lottery|reverse deposit order|not (?:in |by )?deposit order)\b/;
const travel = /\b(?:delivery|transport(?:ation)?|travel (?:charges|costs|fees)|shipping (?:costs|fees) for (?:your |a )?puppy)\b/;
const separate = /\b(?:separate(?:ly)?|excluded|not included|never (?:part of|count)|do not count|does not count|costs? extra)\b/;

function refundClaim(line) {
  if (!/\bstud (?:service )?fees?\b/.test(line)) return false;
  if (studRule.test(line) && /\b(?:unless|except|but (?:we|can|you))\b/.test(line)) return true;
  // Credits, repeat service and a refund of unused shipping are different.
  const claim = line.replace(/\b(?:non[ -]?|not |never )refundable\b/g, "")
    .replace(/\b(?:never|do not|don't|will not|won't|cannot) (?:refund|return)\b/g, "");
  return /\bstud (?:service )?fees? (?:is |are |may be |can be |will be |shall be )?(?:fully |partially )?(?:refunded|refundable|returned)\b/.test(claim) ||
    /\b(?:refundable|refund(?:s|ed|ing)?|return|reimburse|refund of) (?:the |your |our |a |any )?(?:\$[\d,]+(?:\.\d+)? )?stud\b/.test(claim) ||
    /\bstud (?:service )?fees? (?:qualif(?:y|ies) for|(?:is|are) eligible for) (?:a )?refund\b/.test(claim);
}

function travelClaim(line) {
  if (!travel.test(line)) return /\$\s*[\d,.]+ (?:delivered|with shipping)\b/.test(line);
  if (/\b(?:not|never|isn't|aren't) (?:charged |billed |arranged )?separate(?:ly)?\b/.test(line)) return true;
  // Remove only the negated clause, leaving any additional claim visible.
  const claim = line.replace(/\b(?:never|not|does not|do not|don't|doesn't|isn't|aren't) (?:count(?:s)? towards?|go(?:es)? towards?|part of|includ(?:e|ed|es)|added to|paid to|go(?:es)? to|collect|charge|receive|cover|pay)\b/g, "");
  return /\b(?:includ(?:e|es|ed|ing)|bundled|part of|added to|appl(?:y|ies|ied) (?:to|towards?)|(?:counts?|go(?:es)?) towards?|credited to|rolled into|factored into|built into)\b/.test(claim) ||
    /\b(?:paid|payable|sent|goes?) (?:directly )?to red ranch|\b(?:(?:collected|charged|billed) by red ranch|pay red ranch|red ranch(?: dogs)? (?:collects|charges|receives|bills))\b/.test(claim) ||
    /\b(?:price|balance|total|quote|cost) (?:also )?(?:covers|pays for|reflects|combines|plus)|\b(?:transport|delivery) (?:fees? )?(?:increase|raise|add to)\b/.test(claim) ||
    /\$[\d,.]+\s*(?:\+|plus|with)\s*(?:delivery|transport)|\b(?:price|balance|total)\s*\+\s*(?:delivery|transport)/.test(claim);
}

export function policyFindings(source, required = []) {
  const lines = source.toLowerCase().replace(/[–—]/g, "-").replaceAll("’", "'")
    .split(/[!?;\n]+|\.(?!\d)/).map(line => line.replace(/\s+/g, " ").trim()).filter(Boolean);
  const findings = new Set();
  const hasWindow = line => pick.test(line) && timing.test(line) && depositOrder.test(line);
  if (required.includes("stud") && !lines.some(line => studRule.test(line))) {
    findings.add("State that the stud fee is nonrefundable.");
  }
  if (required.includes("waitlist") && !lines.some(line => /\bwaitlist families\b/.test(line) && hasWindow(line))) {
    findings.add("State that waitlist families pick at 2 to 4 weeks in deposit order.");
  }
  if (required.includes("travel") && !lines.some(line => travel.test(line) && separate.test(line))) {
    findings.add("State that delivery and transport are separate from the puppy price.");
  }
  for (const [index, line] of lines.entries()) {
    if (refundClaim(line)) findings.add("Stud fee refund conflicts with the nonrefundable fee.");
    const picking = pick.test(line);
    const anotherTime = /\b(?:weeks?|days? \d+|\d+ days? old|months? old)\b/.test(line.replace(timing, ""));
    if ((picking && (anotherTime || (timing.test(line) && !hasWindow(line)))) ||
        ((picking || /\bwaitlist\b/.test(line)) && wrongOrder.test(line))) {
      findings.add("Check the puppy selection window and deposit order.");
    }
    const previous = lines[index - 1] || "";
    const continuation = travel.test(previous) && /^(?:they|these fees|those costs|this fee|it) /.test(line);
    if (travelClaim(continuation ? "delivery " + line : line)) {
      findings.add("Travel must be separate from the puppy price, balance and Red Ranch receipts.");
    }
  }
  return [...findings];
}

const both = ["waitlist", "travel"];
export const policies = new Map([
  ["/", ["waitlist"]],
  ["/process/how-it-works", ["waitlist"]],
  ["/process/application-and-waitlist", ["waitlist"]],
  ["/process/waitlist", ["waitlist"]],
  ["/process/faq", both],
  ["/process/pricing", both],
  ["/puppy-guide/what-happens-after-you-apply-for-a-puppy", both],
  ["/apply", ["travel"]],
  ["/process/pickup-and-delivery", ["travel"]],
  ["/stud-services", ["stud"]],
  ["/stud-services/our-studs", ["stud"]],
  ["/stud-services/reproductive-services", ["stud"]]
]);
