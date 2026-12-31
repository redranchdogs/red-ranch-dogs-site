import { lstatSync, readFileSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";

const light = "WEBSITE_HEALTH_LIGHT_REPORT.md";
const headings = {
  [light]: "Website Health Light Report",
  "CONTENT_FRESHNESS_REVIEW.md": "Content Freshness Review",
  "VISUAL_QA_REPORT.md": "Visual QA Report",
  "MOBILE_TEMPLATE_QA.md": "Mobile Template QA"
};
const footer = "<!-- Website Health report complete -->";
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
        !body.includes("\n## Notes\n") || !body.includes("\n| Offline website accuracy | ")) return;
    if (status === "PASS" && !body.includes("\n| Offline website accuracy | PASS |")) return;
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
  if (now - record.time > 30 * 60 * 60 * 1000) return "STALE";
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
export function collectReports({ lane, run, start, end, source, destination, succeeded }) {
  if (!/^(daily|weekly)\/(schedule|workflow_dispatch)\/[1-9]\d*\/[1-9]\d*\/[a-f0-9]{40}$/.test(run) ||
      !run.startsWith(lane + "/") || !Number.isSafeInteger(start) || !Number.isSafeInteger(end) || end < start) {
    throw new Error("Invalid Website Health run or interval.");
  }
  const expected = lane === "weekly" ? Object.keys(headings) : [light];
  const issues = [];
  const files = [];
  let failed = !succeeded;
  mkdirSync(destination);
  for (const name of expected) {
    const body = readReport(source, name);
    const record = verifyReport(name, body, run);
    if (!record || record.time < start || record.time > end) {
      issues.push(name + " is missing, stale or invalid.");
      continue;
    }
    if (record.status === "FAIL") failed = true;
    writeFileSync(path.join(destination, name), body, { flag: "wx" });
    files.push(name);
  }
  const result = issues.length ? "incomplete" : failed ? "failed" : "passed";
  const summary = [
    "# Website Health " + lane + " | " + result, "", "Health run: " + run,
    "Started UTC: " + new Date(start).toISOString(), "Finished UTC: " + new Date(end).toISOString(),
    "Command: " + (succeeded ? "passed" : "failed"), "",
    ...issues.map(issue => "- " + issue), ...files.map(name => "- Collected " + name), ""
  ].join("\n");
  if (files.length) writeFileSync(path.join(destination, "STATUS.md"), summary, { flag: "wx" });
  return { files, result, summary };
}
