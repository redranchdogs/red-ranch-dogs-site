export const STUD_AGREEMENT_PATH = "/stud-agreement";
export const STUD_AGREEMENT_TITLE = "STUD CONTRACT";
export const STUD_OWNER_EMAIL = "adam@redranchdogs.com";
export const AGREEMENT_CHECKBOX_LABEL = "I have read and agree to the Red Ranch Dogs Stud Agreement.";

const CURLY_APOSTROPHE = "\u2019";
const LEFT_QUOTE = "\u201c";
const RIGHT_QUOTE = "\u201d";

export const FEMALE_PRIORITY_CLAUSE =
  "Priority of Red Ranch Dogs Females: Red Ranch Dogs' own breeding females take priority for use of the Stud Dog. While we do not anticipate a scheduling conflict, if one of Red Ranch Dogs' own females comes into heat at the same time and requires the Stud Dog, our female will take precedence over the Dam, and the Dam Owner will need to use their backup stud.";

export function chicagoDateParts(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Chicago",
    year: "numeric",
    month: "long",
    day: "numeric"
  }).formatToParts(now);
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return {
    isoDate: new Intl.DateTimeFormat("en-CA", {
      timeZone: "America/Chicago",
      year: "numeric",
      month: "2-digit",
      day: "2-digit"
    }).format(now),
    longDate: `${values.month} ${values.day}, ${values.year}`
  };
}

export function chicagoTimestamp(now = new Date()) {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Chicago",
    year: "numeric",
    month: "long",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
    timeZoneName: "short"
  }).format(now);
}

export function resolveStudName(raw, studs = []) {
  const value = String(raw || "").trim().replace(/\s+/g, " ");
  if (!value) return "";
  const needle = value.toLowerCase();
  const exact = studs.find((stud) => stud.name.toLowerCase() === needle || stud.slug === needle);
  if (exact) return exact.name;
  const firstNameMatches = studs.filter((stud) => {
    const first = stud.name.toLowerCase().split(/\s+/)[0];
    return first === needle || stud.slug.split("-")[0] === needle;
  });
  if (firstNameMatches.length === 1) return firstNameMatches[0].name;
  return value;
}

export function publicStudOptions(parents = []) {
  return parents
    .filter((parent) => String(parent.role || "").toLowerCase() === "stud")
    .filter((parent) => !["hidden", "private"].includes(String(parent.visibility || "public").trim().toLowerCase()))
    .map((parent) => ({ name: parent.name, slug: parent.slug }))
    .sort((left, right) => left.name.localeCompare(right.name));
}

// Accept a single mailbox, never a display name, list, or truncated input.
export function isStudAgreementEmail(value) {
  if (typeof value !== "string" || value.length > 160 || /[,;\s]/.test(value)) return false;
  const parts = value.split("@");
  if (parts.length !== 2) return false;
  const [local, domain] = parts;
  const labels = domain.split(".");
  return local.length <= 64 && /^[a-z0-9!#$%&'*+/=?^_`{|}~.-]+$/i.test(local)
    && !local.startsWith(".") && !local.endsWith(".") && !local.includes("..")
    && labels.length > 1 && labels.every((label) => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(label));
}

function blank(value, fallback) {
  const text = String(value || "").trim();
  return text || fallback;
}

export function filledStudAgreement(fields = {}) {
  const date = blank(fields.date, "__________");
  const damOwnerName = blank(fields.damOwnerName, "");
  const programName = blank(fields.programName, "");
  const email = blank(fields.email, "");
  const phone = blank(fields.phone, "");
  const studName = blank(fields.studName, "");
  const damName = blank(fields.damName, "");
  const damOwnerLabel = damOwnerName ? `${damOwnerName} ("Dam Owner")` : "the Dam Owner named below";
  const studLabel = studName || '("Stud Dog")';
  const damLabel = damName || "____________________";

  return {
    title: STUD_AGREEMENT_TITLE,
    intro: `This contract ("Contract") is made and entered into on ${date} (date), by and between Red Ranch Dogs ("Stud Owner") and ${damOwnerLabel}:`,
    partyLines: [
      `Name: ${damOwnerName || "____________________________________"}`,
      `Program Name: ${programName || "____________________________"}`,
      `Email: ${email || "____________________________________"}`,
      `Phone Number: ${phone || "____________________________"}`
    ],
    sections: [
      {
        heading: "1. Stud Services",
        blocks: [
          {
            type: "p",
            text: `The Stud Owner agrees to provide stud services for ${studLabel}${studName ? ' ("Stud Dog")' : ""} to the Dam Owner${CURLY_APOSTROPHE}s dog, ${damLabel} ("Dam").`
          },
          { type: "p", text: FEMALE_PRIORITY_CLAUSE }
        ]
      },
      {
        heading: "2. Payment Terms",
        blocks: [
          { type: "p", text: "The Dam Owner agrees to pay the Stud Owner as follows:" },
          { type: "bullet", text: "Stud Service Fee: $1,500" },
          { type: "bullet", text: "Shipped Semen Fee: $350 per shipment" },
          { type: "p", text: "The $1,500 stud fee is nonrefundable once paid; if a booking is bumped or a breeding does not take, the Dam Owner will receive a credit or a rebreed under the terms of this agreement, never a refund." },
          { type: "p", text: "Preferred Payment Methods:" },
          { type: "bullet", text: "Zelle (associated email: adam@redranchdogs.com)" },
          { type: "bullet", text: "Venmo (handle to be provided upon request)" },
          { type: "p", text: "All payments must be made prior to the breeding of the Dam or shipment of semen." }
        ]
      },
      {
        heading: "3. Pregnancy Guarantee",
        blocks: [
          { type: "p", text: "The following terms apply regarding pregnancy and litter guarantees:" },
          {
            type: "bullet",
            text: "Should the Dam not conceive during the current heat cycle, the Stud Owner guarantees one repeat stud service for the Dam's subsequent heat cycle, provided the stud is available. If the original stud is unavailable, a suitable replacement option will be offered."
          },
          { type: "bullet", text: "The Dam Owner must provide a licensed veterinarian's certification that the Dam did not conceive." },
          {
            type: "bullet",
            text: `The repeat service does not cover shipping, veterinary services, or the $125 per session payment to the Stud Dog${CURLY_APOSTROPHE}s guardian family.`
          },
          { type: "bullet", text: "A litter is defined as at least two live puppies." },
          { type: "p", text: "The Dam Owner agrees to:" },
          { type: "bullet", text: "Conduct progesterone testing to determine the optimal time for breeding or shipment." },
          { type: "bullet", text: "Limit breeding attempts to two sessions or shipments per heat cycle." }
        ]
      },
      {
        heading: "4. Shipped Semen Protocol",
        blocks: [
          { type: "bullet", text: "A semen evaluation will be conducted before the first shipment to ensure viability." },
          { type: "bullet", text: "If semen is deemed non-viable, it will not be shipped." },
          { type: "bullet", text: "Shipped semen is recommended for Transcervical Insemination (TCI) or Surgical Artificial Insemination (AI)." },
          { type: "bullet", text: "Semen is extended using Exodus Canine Extender (4:1 ratio) and transported in a Canine Express Semen Transport container." },
          { type: "bullet", text: "Semen shipments include a pregnancy guarantee only if handled by a licensed reproductive veterinary clinic." }
        ]
      },
      {
        heading: "5. Health Requirements",
        blocks: [
          { type: "p", text: "Both the Stud Dog and the Dam must be in good health and free from communicable diseases." },
          { type: "p", text: "The Dam Owner must provide:" },
          { type: "number", text: "Genetic testing results for the Dam prior to breeding." },
          { type: "number", text: "A negative Brucellosis test for side-by-side artificial insemination." }
        ]
      },
      {
        heading: "6. Dam Owner Responsibilities",
        blocks: [
          { type: "p", text: "The Dam Owner agrees to:" },
          { type: "bullet", text: "Transport the Dam to the Stud Owner's location or handle semen shipment logistics." },
          { type: "bullet", text: `Cover all expenses related to the Dam${CURLY_APOSTROPHE}s care, transportation, and veterinary needs.` },
          { type: "bullet", text: "Ensure the Dam and her litter are well-cared for, including proper nutrition, shelter, and veterinary care." },
          { type: "bullet", text: "Notify the Stud Owner if any health issues arise in the resulting puppies that may have a hereditary basis." },
          { type: "bullet", text: `Provide the Stud Owner with the litter${CURLY_APOSTROPHE}s whelping date, along with photos or videos.` },
          { type: "bullet", text: `Refer to the Stud Dog as ${LEFT_QUOTE}Red Ranch Dogs${RIGHT_QUOTE} in any promotions.` }
        ]
      },
      {
        heading: "7. Ownership and Sale of Puppies",
        blocks: [
          { type: "bullet", text: "All puppies from the litter will be the property of the Dam Owner." },
          { type: "bullet", text: "Puppies from the litter may not be sold to pet stores, research facilities, or shelters." }
        ]
      },
      {
        heading: "8. Liability",
        blocks: [
          {
            type: "p",
            text: "The Dam Owner assumes all risks and responsibilities for injuries, illnesses, or damages that may arise during or as a result of the breeding process, including but not limited to:"
          },
          { type: "bullet", text: "Transporting the Dam." },
          { type: "bullet", text: "Veterinary care." },
          { type: "bullet", text: "Pregnancy complications or issues with the resulting puppies." },
          {
            type: "p",
            text: "The Stud Owner is not liable for any damages, injuries, or losses resulting from the breeding process, except in cases of gross negligence or willful misconduct."
          },
          { type: "p", text: "Unforeseen Circumstances:" },
          {
            type: "p",
            text: "The Stud Owner is not responsible for delays or complications caused by unforeseen circumstances, including but not limited to acts of God, shipping delays, courier errors, or the actions of third-party service providers."
          }
        ]
      },
      {
        heading: "9. Governing Law",
        blocks: [
          { type: "p", text: "This Contract is governed by the laws of the State of Texas. Any disputes shall be resolved exclusively in Texas courts." }
        ]
      },
      {
        heading: "10. Entire Agreement",
        blocks: [
          { type: "p", text: "This Contract constitutes the entire agreement between the parties and supersedes all prior agreements, whether oral or written." }
        ]
      },
      {
        heading: "11. Amendments",
        blocks: [
          { type: "p", text: "This Contract may only be amended in writing and signed by both parties." }
        ]
      }
    ],
    signatures: {
      heading: "Signatures",
      studOwner: "Stud Owner - Red Ranch Dogs",
      studOwnerRole: "Authorized Representative of Red Ranch Dogs",
      damOwner: "Dam Owner"
    }
  };
}

export function agreementPlainText(fields = {}) {
  const agreement = filledStudAgreement(fields);
  const lines = [agreement.title, agreement.intro, ...agreement.partyLines, ""];
  for (const section of agreement.sections) {
    lines.push(section.heading);
    for (const block of section.blocks) {
      if (block.type === "bullet") lines.push(`● ${block.text}`);
      else if (block.type === "number") lines.push(block.text);
      else lines.push(block.text);
    }
    lines.push("");
  }
  lines.push(agreement.signatures.heading);
  lines.push(agreement.signatures.studOwner);
  lines.push(agreement.signatures.studOwnerRole);
  lines.push(agreement.signatures.damOwner);
  return lines.join("\n");
}

export function containsForbiddenDash(value) {
  return /[\u2013\u2014]/.test(String(value || ""));
}
