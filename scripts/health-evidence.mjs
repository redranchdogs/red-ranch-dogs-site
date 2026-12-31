import { lstatSync, readFileSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";

const light = "WEBSITE_HEALTH_LIGHT_REPORT.md";
const headings = {
  [light]: "Website Health Light Report",
  "CONTENT_FRESHNESS_REVIEW.md": "Content Freshness Review",
  "VISUAL_QA_REPORT.md": "Visual QA Report",
  "MOBILE_TEMPLATE_QA.md": "Mobile Template QA"
};
export const reportStamp = (date = new Date(), run = process.env.WEBSITE_HEALTH_RUN) => [
  "Generated: " + date.toLocaleString("en-US", { timeZone: "America/Chicago" }) + " Central",
  "Generated UTC: " + date.toISOString(),
  ...(run ? ["Health run: " + run] : [])
].join("\n");

// The hosted wrapper supplies a new empty directory. Standalone local commands
// keep their existing docs/ destinations, which are never an artifact source.
export const reportFile = name => path.join(process.env.WEBSITE_HEALTH_REPORT_DIR || path.resolve("docs"), name);

function generatedTime(source) {
  const matches = [...source.matchAll(/^Generated UTC: (.+)$/gm)];
  return matches.length === 1 ? Date.parse(matches[0][1]) : NaN;
}

export function dailyStatus(source, now = Date.now()) {
  if (!source) return "MISSING";
  const generated = generatedTime(source);
  if (!Number.isFinite(generated) || generated > now) return "UNVERIFIED";
  if (now - generated > 30 * 60 * 60 * 1000) return "STALE";
  if (!source.startsWith("# " + headings[light] + "\n\n" + reportStamp(new Date(generated), "") + "\n")) return "UNVERIFIED";
  return source.match(/^Status: \*\*(PASS|FAIL)\*\*$/m)?.[1] || "UNVERIFIED";
}

// Never trust checkout timestamps. Bind each report to the lane, commit,
// attempt and generation interval and copy only those exact bytes.
export function collectReports({ lane, run, start, end, source, destination, succeeded }) {
  const expected = lane === "weekly" ? Object.keys(headings) : [light];
  const issues = [];
  const files = [];
  let failed = !succeeded;
  mkdirSync(destination);
  for (const name of expected) {
    const file = path.join(source, name);
    let body;
    try {
      if (lstatSync(file).isFile()) body = readFileSync(file, "utf8");
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }
    const time = generatedTime(body || "");
    const status = body?.match(/^Status: \*\*(PASS|FAIL)\*\*$/m)?.[1];
    if (!body || !status || !Number.isFinite(time) || time < start || time > end ||
        !body.startsWith("# " + headings[name] + "\n\n" + reportStamp(new Date(time), run) + "\n\nStatus: **" + status + "**\n")) {
      issues.push(name + " is missing, stale or invalid.");
      continue;
    }
    if (status === "FAIL") failed = true;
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
