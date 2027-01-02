// These checks are independent of the copy constants used by the pages.
const studRule = /\bstud (?:service )?fees? (?:is |are )?(?:non[ -]?refundable|(?:not|never) refundable)\b/;
const timing = /\b(?:between )?(?:2|two)\s*(?:and|to|-)\s*(?:4|four)[ -]weeks?(?: old| of age)?\b/;
const depositOrder = /\b(?:deposit order|order of (?:their )?deposits?)\b/;
const pick = /\b(?:picks?|picking|choos(?:e|ing)|select(?:ing|ions?|s)?)\b(?![ -]up\b)/;
const wrongOrder = /\b(?:first[ -]come|application order|order of (?:their )?applications?|random(?: order|ly)?|lottery|reverse (?:deposit order|order of (?:their )?deposits?)|not (?:in |by )?deposit order)\b/;
const negatedPick = /\b(?:not|never|cannot|can't|won't|don't|no longer) (?:pick|choose|select|between)\b/;
const travel = /\b(?:delivery|transport(?:ation)?|travel (?:charges|costs|fees)|shipping (?:costs|fees) for (?:your |a )?puppy)\b/;
const separate = /\b(?:separate(?:ly)?|excluded|not included|never (?:part of|count)|do not count|does not count|costs? extra)\b/;

function refundClaim(line) {
  if (!/\bstud (?:service )?fees?\b/.test(line)) return false;
  if (studRule.test(line) && /\b(?:unless|except|but (?:we|can|you))\b/.test(line)) return true;
  // Credits, repeat service and a refund of unused shipping are different.
  const claim = line.replace(/\b(?:non[ -]?|not |never )refundable\b/g, "")
    .replace(/\b(?:never|do not|don't|will not|won't|cannot|can't|no) (?:(?:offer|issue|give|provide|allow|receive|get) )?(?:a |any )?(?:full |partial )?(?:refunds?|return|get|receive)\b/g, "");
  return /\bstud (?:service )?fees? (?:is |are |may be |can be |will be |shall be )?(?:fully |partially )?(?:refunded|refundable|returned)\b/.test(claim) ||
    /\b(?:refundable|refund(?:s|ed|ing)?|return|reimburse|refunds? (?:of|on|for)) (?:the |your |our |a |any )?(?:\$[\d,]+(?:\.\d+)? )?stud\b/.test(claim) ||
    /\b(?:get|receive) (?:the |your |our |a )?stud (?:service )?fees? back\b/.test(claim) ||
    /\bstud (?:service )?fees? (?:qualif(?:y|ies) for|(?:is|are) eligible for) (?:a )?refund\b/.test(claim);
}

// Only negate the matched promise. A separate charge later in the sentence
// still matters, even when an earlier clause says "not included".
function affirmative(line, claims) {
  const negative = /\b(?:never|not|cannot|can't|won't|don't|doesn't|isn't|aren't)(?: be)? $/;
  return [...line.matchAll(claims)].some(match => !negative.test(line.slice(0, match.index)));
}

const transportPayment = "families always pay red ranch dogs by zelle (adam@redranchdogs.com) for delivery and transport";

function travelClaim(line) {
  if (!travel.test(line)) return /\$\s*[\d,.]+ (?:delivered|with shipping)\b/.test(line);
  if (/\b(?:not|never|isn't|aren't) (?:charged |billed |arranged )?(?:separate(?:ly)?|excluded)\b/.test(line)) return true;
  const bundled = /\b(?:includ(?:e|es|ed|ing)|bundled|part of|added to|appl(?:y|ies|ied) (?:to|towards?)|(?:counts?|go(?:es)?) towards?|credited to|rolled into|factored into|built into)\b/g;
  const paymentInstruction = /\b(?:paid (?:directly )?to|payable to|pay|billed by|collect (?:delivery|transport)|zelle|venmo)\b/;
  return affirmative(line, bundled) || paymentInstruction.test(line.replaceAll(transportPayment, "")) ||
    /\b(?:price|balance|total|quote|cost) (?:also )?(?:covers|pays for|reflects|combines|plus)|\b(?:transport|delivery) (?:fees? )?(?:increase|raise|add to)\b/.test(line) ||
    /\b(?:price|balance|quote) and (?:delivery|transport(?:ation)?) (?:fees? )?(?:combined|total|come to|are \$)/.test(line) ||
    /\$[\d,.]+\s*(?:\+|plus|with)\s*(?:delivery|transport)|\b(?:price|balance|total|quote)(?:\s*\+\s*| with )(?:delivery|transport)/.test(line);
}

export function policyFindings(source, required = []) {
  const lines = source.toLowerCase().replace(/[–—]/g, "-").replaceAll("’", "'")
    .split(/[!?;\n]+|\.(?!\d|[a-z])|\s+(?:but|whereas|while|and)\s+(?=(?:delivery|transport(?:ation)?)(?: fees?)? (?:is|are|costs?)\b)/)
    .map(line => line.replace(/\s+/g, " ").trim()).filter(Boolean);
  const findings = new Set();
  const hasWindow = line => pick.test(line) && timing.test(line) && depositOrder.test(line);
  if (required.includes("stud") && !lines.some(line => studRule.test(line))) {
    findings.add("State that the stud fee is nonrefundable.");
  }
  if (required.includes("waitlist") && !lines.some(line => /\bwaitlist families\b/.test(line) && hasWindow(line))) {
    findings.add("State that waitlist families pick at 2 to 4 weeks in deposit order.");
  }
  if (required.includes("travel") && (!lines.some(line => travel.test(line) && separate.test(line)) || !lines.some(line => line.includes(transportPayment)))) {
    findings.add("State the separate transport fee and Red Ranch Dogs Zelle instructions.");
  }
  for (const [index, line] of lines.entries()) {
    if (refundClaim(line)) findings.add("Stud fee refund conflicts with the nonrefundable fee.");
    const picking = pick.test(line);
    const otherTerms = line.replace(timing, "")
      .replace(/\b(?:go home|leave|are picked up) (?:at |around )?(?:\d+|eight|nine|ten) weeks?(?: old)?\b/g, "");
    const anotherTime = /\b(?:weeks?|days? \d+|\d+ days? old|months? old)\b/.test(otherTerms);
    if ((picking && (anotherTime || (timing.test(line) && (!hasWindow(line) || negatedPick.test(line))))) ||
        ((picking || /\bwaitlist\b/.test(line)) && wrongOrder.test(line))) {
      findings.add("Check the puppy selection window and deposit order.");
    }
    const previous = lines[index - 1] || "";
    const continuation = travel.test(previous) && /^(?:they|these fees|those costs|this fee|it) /.test(line);
    if (travelClaim(continuation ? "delivery " + line : line)) {
      findings.add("Check the separate transport charge and Red Ranch Dogs Zelle instructions.");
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
