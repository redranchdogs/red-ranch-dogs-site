import fs from "node:fs";
import path from "node:path";
import { displayLitters, isSelectedPuppy } from "../src/litterDisplay.js";
import { litterCardAvailability } from "../src/litterCardAvailability.js";
import { reservationRule, waitlistTerm } from "../src/data/waitlistPolicy.js";

const root = process.cwd();
const outputPath = path.join(root, "docs", "CURRENT_LITTER_CLARITY_REVIEW.md");

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(path.join(root, filePath), "utf8"));
}

function normalize(value = "") {
  return String(value).trim().toLowerCase();
}

function isPublicRecord(record = {}) {
  const visibility = normalize(record.visibility || "public");
  return visibility !== "hidden" && visibility !== "private";
}

function isCurrentLitter(litter = {}) {
  return normalize(litter.status).includes("current");
}

function table(items, headers, renderRow) {
  if (!items.length) return "_None right now._";
  return [
    `| ${headers.join(" | ")} |`,
    `| ${headers.map(() => "---").join(" | ")} |`,
    ...items.map(renderRow),
  ].join("\n");
}

const appSource = fs.readFileSync(path.join(root, "src", "App.jsx"), "utf8");
const puppies = readJson("src/data/puppies.json").filter(isPublicRecord);
const litters = displayLitters(readJson("src/data/litters.json").filter(isPublicRecord), puppies);
const completed = litters.filter(litter => litter.archivedBySelection);
const puppiesByLitter = new Map();

puppies.forEach((puppy) => {
  if (!puppy.litterSlug) return;
  puppiesByLitter.set(puppy.litterSlug, [...(puppiesByLitter.get(puppy.litterSlug) || []), puppy]);
});

const rows = litters.filter(isCurrentLitter).map((litter) => {
  const litterPuppies = puppiesByLitter.get(litter.slug) || [];
  const available = litterPuppies.filter((puppy) => normalize(puppy.status) === "available");
  const reserved = litterPuppies.filter(isSelectedPuppy);
  const waitlist = litterPuppies.filter(puppy => normalize(puppy.status).startsWith("waitlist"));
  const status = litterCardAvailability(litter, litterPuppies);
  const galleryCount = litter.weeklyUpdateGallery?.length || 0;

  return {
    available: available.length,
    galleryCount,
    litter,
    pending: litterPuppies.filter(puppy => normalize(puppy.status) === "pending").length,
    puppies: litterPuppies.length,
    status,
    reserved: reserved.length,
    waitlist: waitlist.length,
  };
});

const blockers = [];

const answers = readJson("src/data/faqs.json").filter(isPublicRecord).map(item => item.answer);
if (!answers.some(answer => answer.includes(reservationRule)) || !answers.some(answer => answer.includes(waitlistTerm))) {
  blockers.push("The public FAQ must include the reservation rule, the two-year waitlist term and later deposit use.");
}
if (rows.some(row => row.waitlist > 0) && (!appSource.includes("waitlist in deposit order") || !appSource.includes("confirm any openings"))) {
  blockers.push("Explain deposit order and how families can check openings after waitlist selections.");
}
if (!appSource.includes("No puppies are listed as available right now")) {
  blockers.push("Available Puppies empty state does not clarify public availability.");
}
if (!appSource.includes("Weekly photos will appear here after photo day.")) blockers.push("Current litter empty photo-gallery state is missing.");

rows.forEach((row) => {
  if (row.status.tone === "reserved") blockers.push(`${row.litter.name} should be in Previous Litters.`);
  if (!row.puppies) blockers.push(`${row.litter.name} is current but has no public puppy profiles.`);
  if (row.waitlist && !row.litter.availabilitySummary && !row.litter.availabilityNote) {
    blockers.push(`${row.litter.name} has waitlist puppies but no litter availability summary/note.`);
  }
});

const generatedAt = new Date().toLocaleString("en-US", { timeZone: "America/Chicago" });
const report = `# Current Litter Clarity Review

Generated ${generatedAt} Central

**${blockers.length ? "Review needed" : "Checks passed"}**

This review checks the public records and website copy. It does not read private waitlist positions or confirm a payment.

## Buyer Clarity Goals

1. ${reservationRule}
2. We contact waitlist families in deposit order. ${waitlistTerm}
3. When every puppy in a complete current roster is reserved, matched, selected, sold or home, the litter appears in Previous Litters. Upcoming pairings stay visible.

## Current Litter Snapshot

${table(
  rows,
  ["Litter", "Puppies", "Available", "Pending", "Waitlist pending or matching", "Selected, sold or home", "Gallery photos", "Card status"],
  (row) =>
    `| ${row.litter.name} | ${row.puppies} | ${row.available} | ${row.pending} | ${row.waitlist} | ${row.reserved} | ${row.galleryCount} | ${row.status.label} |`,
)}

${completed.length ? completed.map(litter => `- ${litter.name} appears in Previous Litters because every puppy has been selected.`).join("\n") : "No current litter has a complete roster of selected puppies."}

## Template Checks

${blockers.length ? blockers.map((item) => `- ${item}`).join("\n") : "The reservation, waitlist, empty listing and photo messages match the checks above."}

## Next Human Spot Check

- Open Current Litters on a phone and confirm each litter card makes sense without prior Red Ranch context.
- Check a pending litter for deposit order and a link to apply or ask a question.
- Check that a completed litter keeps its photos and links in Previous Litters.
- After the next photo update, confirm the placeholder disappears for litters that now have gallery photos.
`;

fs.writeFileSync(outputPath, report);

console.log(`Current litter clarity review written to ${path.relative(root, outputPath)}`);
console.log(`Status: ${blockers.length ? "FAIL" : "PASS"}`);

if (blockers.length) {
  blockers.forEach((blocker) => console.error(`- ${blocker}`));
  process.exit(1);
}
