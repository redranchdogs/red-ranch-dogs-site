import { checkDownloadedReports } from "./health-evidence.mjs";

const args = process.argv.slice(2);
if (args.length !== 5) {
  console.error("Usage: npm run check:health-report -- <folder> <daily|weekly> <run-id> <attempt> <full-commit>");
  process.exitCode = 2;
} else {
  const [source, lane, runId, attempt, sha] = args;
  const problem = checkDownloadedReports({ source, lane, runId, attempt, sha });
  if (problem) {
    console.error("UNVERIFIED. " + problem);
    process.exitCode = 1;
  } else {
    console.log("PASS. The local " + lane + " reports match the supplied scheduled run. Confirm the latest run succeeded on GitHub.");
  }
}
