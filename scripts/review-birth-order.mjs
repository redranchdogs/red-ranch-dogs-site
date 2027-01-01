import { readFileSync } from "node:fs";
import { reviewBirthOrder } from "./offline/birth-order.mjs";
import { readRecords } from "./offline/inputs.mjs";

const usage = "npm run review:birth-order -- outputs/private/births.json [--links outputs/private/links.csv]";
const websiteData = name => JSON.parse(readFileSync(new URL("../src/data/" + name + ".json", import.meta.url), "utf8"));

try {
  const args = process.argv.slice(2);
  const index = args.indexOf("--links");
  if (index !== -1 && index !== args.length - 2) throw Error();
  const files = index === -1 ? args : args.slice(0, index);
  if (files.some(file => file.startsWith("-")) || (!files.length && index !== -1)) throw Error();
  const { results, unmatched } = reviewBirthOrder(websiteData("puppies"), websiteData("litters"),
    files.map(readRecords), index === -1 ? [] : readRecords(args[index + 1]));
  let count = 0, existing = 0, proposals = 0, review = 0;
  console.log("Dry run only. No records or files changed.");
  for (const group of results) {
    count += group.count;
    existing += group.existing;
    if (group.issues.length) {
      console.log("Review", group.litter, "(" + group.count + " puppies)", group.issues.join(", "));
      review++;
    } else if (group.ordered.length) {
      console.log(group.litter, group.reordered ? "Review a change to saved roster order" : "Recorded order");
      if (group.reordered) review++;
      for (const row of group.ordered) {
        console.log(" ", row.rank, row.slug, row.basis, row.existing ? "(confirmed)" : "(proposal)");
        if (!row.existing) proposals++;
      }
    }
  }
  if (unmatched.length) {
    console.log("Unmatched export rows for review (" + unmatched.length + "), first 20 by file and record number");
    for (const item of unmatched.slice(0, 20)) console.log("  File", item.file, "record", item.row);
  }
  console.log(count + " public puppies, " + existing + " already ranked, " + proposals +
    " proposed, " + (count - existing - proposals) + " still unranked without a proposal.");
  if (!files.length) console.log("Supply a recorded Barn or CRM export. Run " + usage);
  if (review || unmatched.length || !files.length) process.exitCode = 1;
} catch {
  console.error("Birth review stopped. Check the local files, columns and one-to-one puppy and litter identifiers.");
  console.error("Run " + usage);
  process.exitCode = 2;
}
