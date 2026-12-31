import { createHash } from "node:crypto";
import { lstatSync, readFileSync, readdirSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";

const light = "WEBSITE_HEALTH_LIGHT_REPORT.md";
const headings = {
  [light]: "Website Health Light Report",
  "CONTENT_FRESHNESS_REVIEW.md": "Content Freshness Review",
  "VISUAL_QA_REPORT.md": "Visual QA Report",
  "MOBILE_TEMPLATE_QA.md": "Mobile Template QA"
};
const footer = "<!-- Website Health report complete -->";
const maximumHours = { daily: 30, weekly: 174 }; // Scheduled interval plus six hours.
const validRun = /^(daily|weekly)\/(schedule|workflow_dispatch)\/[1-9]\d*\/[1-9]\d*\/[a-f0-9]{40}$/;
const digest = body => createHash("sha256").update(body).digest("hex");

// Writer and verifier share a checklist. A table heading or a PASS at the
// top cannot stand in for an omitted route, an absent check or a failed row.
export const dailyRoutes = ["/", "/puppies/available", "/puppies/current-litters", "/apply"];
export function dailyChecks(hosted) {
  return [
    ["Offline website accuracy", "check:accuracy"],
    ["Source-of-truth guardrails", "check:source"],
    ["Route and redirect verification", "verify:routes"],
    [hosted ? "Website QA agent rollup (repository)" : "Website QA agent rollup", "agent:website-qa"],
    ["Buyer-flow guardrails", "check:buyer-flow"],
    ["Form API handler tests", "test:forms"],
    ["Playwright public route smoke", "check:public-routes"]
  ].map(([label, script]) => {
    const advisory = script === "agent:website-qa";
    const args = ["run", script, ...(advisory && hosted ? ["--", "--repository-only"] : [])];
    return { label, args, urgent: !advisory, command: "npm", unavailableExitCode: advisory ? 2 : undefined };
  });
}

function completeDailyTable(body, hosted, status) {
  const rows = body.split("\n").filter(line => line.startsWith("| ")).map(line => line.split(" | "));
  let passed = true;
  for (const route of dailyRoutes) {
    const results = rows.filter(([label]) => label === "| " + route);
    if (results.length !== 1 || !/^(?:PASS [23]\d\d|FAIL .+)$/.test(results[0][1])) return false;
    if (results[0][1].startsWith("FAIL")) passed = false;
  }
  for (const check of dailyChecks(hosted)) {
    const results = rows.filter(([label]) => label === "| " + check.label);
    if (results.length !== 1) return false;
    const [, result, , command] = results[0];
    if (command !== "`npm " + check.args.join(" ") + "` |") return false;
    if (result !== "PASS" && result !== "FAIL" && (check.urgent || result !== "UNAVAILABLE")) return false;
    if (check.urgent && result !== "PASS") passed = false;
  }
  return passed === (status === "PASS");
}

export const reportStamp = (date = new Date(), run = process.env.WEBSITE_HEALTH_RUN) => [
  "Generated: " + date.toLocaleString("en-US", { timeZone: "America/Chicago" }) + " Central",
  "Generated UTC: " + date.toISOString(),
  ...(run ? ["Health run: " + run] : [])
].join("\n");

// The hosted wrapper supplies a new empty directory. Standalone local commands
// keep their existing docs/ destinations, which are never an artifact source.
export const reportFile = name => path.join(process.env.WEBSITE_HEALTH_REPORT_DIR || path.resolve("docs"), name);
export function writeHealthReport(file, body) {
  writeFileSync(file, body.trimEnd() + "\n\n" + footer + "\n");
}

function verifyReport(name, body, run) {
  if (!body?.endsWith("\n\n" + footer + "\n") || body.indexOf(footer) !== body.lastIndexOf(footer)) return;
  const time = Date.parse(body.match(/^Generated UTC: (.+)$/m)?.[1]);
  const status = body.match(/^Status: \*\*(PASS|FAIL)\*\*$/m)?.[1];
  if (!Number.isFinite(time) || !status) return;
  const header = "# " + headings[name] + "\n\n" + reportStamp(new Date(time), run) + "\n\nStatus: **" + status + "**\n\n";
  if (!body.startsWith(header) || /^(?:Generated(?: UTC)?|Health run|Status):/m.test(body.slice(header.length))) return;
  if (name === light) {
    if (!body.includes("\n## Live Page Pings\n") || !body.includes("\n## Local Checks\n") ||
        !body.includes("\n## Notes\n") || !completeDailyTable(body, Boolean(run), status)) return;
  } else if (!body.includes("\n## Blockers\n") || !(name === "CONTENT_FRESHNESS_REVIEW.md"
    ? body.includes("\n## Recommended Use\n") : body.includes("\n## Checked Routes\n"))) return;
  return { status, time };
}

// Only a complete standalone daily report belongs in the local dashboard.
// Hosted files require the entire artifact and the corresponding run result.
export function dailyStatus(source, now = Date.now()) {
  if (!source) return "MISSING";
  const record = verifyReport(light, source, "");
  if (!record || record.time > now) return "UNVERIFIED";
  if (now - record.time > maximumHours.daily * 3600000) return "STALE";
  return record.status;
}

function readReport(folder, name) {
  const file = path.join(folder, name);
  try {
    if (lstatSync(file).isFile()) return readFileSync(file, "utf8");
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
  return "";
}

// Never trust checkout timestamps. Bind each report to the event, lane,
// commit, attempt and generation interval and copy only those exact bytes.
function reviewReports({ lane, run, start, end, source, succeeded }) {
  if (!validRun.test(run) ||
      !run.startsWith(lane + "/") || !Number.isSafeInteger(start) || !Number.isSafeInteger(end) || end < start) {
    throw new Error("Invalid Website Health run or interval.");
  }
  const expected = lane === "weekly" ? Object.keys(headings) : [light];
  const issues = [];
  const reports = new Map();
  let failed = !succeeded;
  for (const name of expected) {
    const body = readReport(source, name);
    const record = verifyReport(name, body, run);
    if (!record || record.time < start || record.time > end) {
      issues.push(name + " is missing, stale or invalid.");
      continue;
    }
    if (record.status === "FAIL") failed = true;
    reports.set(name, body);
  }
  const result = issues.length ? "incomplete" : failed ? "failed" : "passed";
  const summary = [
    "# Website Health " + lane + " | " + result, "", "Health run: " + run,
    "Started UTC: " + new Date(start).toISOString(), "Finished UTC: " + new Date(end).toISOString(),
    "Command: " + (succeeded ? "passed" : "failed"), "",
    ...issues.map(issue => "- " + issue),
    ...Array.from(reports, ([name, body]) => "- " + name + " | SHA-256 " + digest(body)), ""
  ].join("\n");
  return { reports, result, summary };
}

export function collectReports(options) {
  const { destination } = options;
  const { reports, result, summary } = reviewReports(options);
  mkdirSync(destination);
  for (const [name, body] of reports) writeFileSync(path.join(destination, name), body, { flag: "wx" });
  const files = [...reports.keys()];
  if (files.length) writeFileSync(path.join(destination, "STATUS.md"), summary, { flag: "wx" });
  return { files, result, summary };
}

// Compare a downloaded set with a run chosen independently on GitHub. An
// internally consistent folder alone cannot prove that the latest job passed.
export function checkDownloadedReports({ source, lane, runId, attempt, sha, now = Date.now() }) {
  const run = [lane, "schedule", runId, attempt, sha].join("/");
  if (!validRun.test(run) || !Number.isSafeInteger(now)) return "Use the scheduled run ID, attempt and full commit.";
  try {
    if (!lstatSync(source).isDirectory()) return "Use the extracted report folder.";
    const manifest = readReport(source, "STATUS.md");
    if (!manifest.startsWith("# Website Health " + lane + " | passed\n\nHealth run: " + run + "\n")) {
      return "Missing or unsuccessful STATUS.md, or the scheduled run does not match.";
    }
    const start = Date.parse(manifest.match(/^Started UTC: (.+)$/m)?.[1]);
    const end = Date.parse(manifest.match(/^Finished UTC: (.+)$/m)?.[1]);
    if (!Number.isFinite(start) || !Number.isFinite(end) || start > end || end > now) return "Invalid report interval.";
    if (now - start > maximumHours[lane] * 3600000) return "The scheduled report is stale.";
    const { reports, result, summary } = reviewReports({ lane, run, start, end, source, succeeded: true });
    if (result !== "passed" || summary !== manifest) return "Missing, incomplete, modified or mismatched reports.";
    if (readdirSync(source).some(name => !reports.has(name) && name !== "STATUS.md" && name !== ".DS_Store")) {
      return "Unexpected files in the report folder.";
    }
    return "";
  } catch {
    return "Could not verify the extracted folder.";
  }
}
