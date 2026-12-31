// These are independent policy checks. Importing the same copy constants as
// the pages would let a single edit silently change both sides of the test.
const studRule = /\bstud (?:service )?fees? (?:is |are )?(?:non[ -]?refundable|not refundable)\b/;
const timing = /\b(?:between )?(?:2|two)\s*(?:and|to|-)\s*(?:4|four)[ -]weeks?(?: old| of age)?\b/;
const depositOrder = /\b(?:in |by )?(?:deposit order|order of (?:their )?deposits?)\b/;
const pick = /\b(?:picks?|picking|choos(?:e|ing)|select(?:ing|ion|s)?)\b(?! up\b)/;
const travel = /\b(?:delivery|transport(?:ation)?|travel (?:charges|costs|fees))\b/;
const separate = /\b(?:separate(?:ly)?|excluded|not included|never (?:part of|count)|do not count|does not count|costs? extra)\b/;

export function policyFindings(source, required = []) {
  const lines = source.toLowerCase().replace(/[–—]/g, "-").replaceAll("’", "'")
    .split(/[.!?;\n]+/).map(line => line.replace(/\s+/g, " ").trim());
  const findings = new Set();
  const hasWindow = line => pick.test(line) && timing.test(line) && depositOrder.test(line);
  if (required.includes("stud") && !lines.some(line => studRule.test(line))) {
    findings.add("State that the stud fee is nonrefundable.");
  }
  if (required.includes("waitlist") && !lines.some(hasWindow)) {
    findings.add("State that waitlist families pick at 2 to 4 weeks in deposit order.");
  }
  if (required.includes("travel") && !lines.some(line => travel.test(line) && separate.test(line))) {
    findings.add("State that delivery and transport are separate from the puppy price.");
  }
  for (const line of lines) {
    const fee = /\bstud (?:service )?fees?\b/.test(line);
    if (fee && /\brefundable\b|\brefund(?:s|ed|ing)? (?:the |your |our |a |any )?(?:\$[\d,]+ )?stud|\bstud (?:service )?fees? (?:can be |will be |is |are )?refunded\b/.test(
      line.replace(/\b(?:non[ -]|not |never )refundable\b/g, ""))) {
      findings.add("Stud fee refund conflicts with the nonrefundable fee.");
    }
    if ((pick.test(line) && /\bweeks?\b/.test(line) && !hasWindow(line)) ||
        (/\b(?:waitlist|puppy picks?|families (?:pick|choose|select))\b/.test(line) &&
          /\b(?:first come|first-come|application order|order of application|random order|reverse deposit order|not in deposit order)\b/.test(line))) {
      findings.add("Check the puppy selection window and deposit order.");
    }
    if (!travel.test(line)) continue;
    // Remove only explicitly negated claims. An unrelated valid disclaimer
    // must not mask an additional sentence that adds travel to a balance.
    const claim = line.replace(/\b(?:never|not|does not|do not|don't|doesn't|isn't|aren't) (?:count(?:s)? toward|part of|includ(?:e|ed|es)|added to|paid to|go(?:es)? to)\b/g, "");
    if (/\b(?:includ(?:e|es|ed|ing)|bundled|part of|added to|appl(?:y|ies|ied) (?:to|toward)|counts? toward|credited to|rolled into)\b/.test(claim) ||
        /\b(?:paid|payable|sent|goes?) (?:directly )?to red ranch|\b(?:pay red ranch|red ranch (?:collects|charges|receives))\b/.test(claim) ||
        /\$[\d,]+\s*(?:\+|plus|with)\s*(?:delivery|transport)|\b(?:price|balance|total)\s*\+\s*(?:delivery|transport)/.test(claim)) {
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
