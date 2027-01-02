import fs from "node:fs";
import { captureIssue, centralTime, dataState, retry } from "./offline/hub-snapshot.mjs";

const reportPath = "docs/SHEET_SYNC_REVIEW.md";
const blockers = [];
let source;

function checkReport(report) {
  const { changed, digest } = dataState();
  const lines = report.split(/\r?\n/);
  function field(label) {
    const matches = lines.filter(line => line.startsWith(label + ": "));
    return matches.length === 1 ? matches[0].slice(label.length + 2) : "";
  }
  if (field("Status") !== "**PASS**") blockers.push("The Hub comparison did not pass.");
  if (report.split("## Items To Fix").length !== 2 ||
      report.split("## Items To Fix")[1].split("## Recommended Fix")[0].trim() !== "- None.") {
    blockers.push("The Hub comparison has unresolved or missing review items.");
  }
  source = field("Source");
  const captured = field("Captured");
  if (!captured || !field("Website data SHA-256")) {
    // Legacy reports have only a human-readable generation date. File
    // timestamps change on checkout and cannot prove when the Hub was read.
    const generated = field("Generated");
    const date = /^\d{1,2}\/\d{1,2}\/\d{4}, [\d:]+ [AP]M Central$/.test(generated) ? " from " + generated : "";
    blockers.push("The comparison" + date + " lacks capture or data evidence for website data dated " +
      centralTime(changed) + ".");
    return;
  }
  if (!["Offline Website Hub snapshot", "Live Website Hub read"].includes(source)) {
    blockers.push("Missing or unrecognized comparison source.");
  }
  const issue = captureIssue(captured, changed);
  if (issue) blockers.push(issue);
  if (field("Website data SHA-256") !== digest) blockers.push("Website data differs from the reviewed version.");
}

if (!fs.existsSync(reportPath)) {
  blockers.push(reportPath + " is missing.");
} else {
  try {
    checkReport(fs.readFileSync(reportPath, "utf8"));
  } catch {
    blockers.push("Unable to verify the comparison time or website data. Check the report and local checkout.");
  }
}

if (blockers.length) {
  console.error("Content publish readiness failed:");
  blockers.forEach(blocker => console.error("- " + blocker));
  console.error("Review differences and place a current Hub snapshot in outputs/private/hub (see docs/OFFLINE_WEBSITE_REVIEW.md).");
  console.error("Run: " + retry);
  process.exitCode = 1;
} else {
  console.log("Content publish readiness passed against " + source + "." +
    (source === "Offline Website Hub snapshot" ? " Live Hub state is unverified." : ""));
}
