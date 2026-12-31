import { spawnSync } from "node:child_process";
import { appendFileSync, mkdirSync, mkdtempSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { collectReports } from "./health-evidence.mjs";

// The CLI supplies the real child process. Tests inject an in-memory result
// and write only synthetic reports to their own temporary folder.
export function runHostedHealth(lane, env, execute) {
  const { GITHUB_ACTIONS, GITHUB_EVENT_NAME, GITHUB_RUN_ID, GITHUB_RUN_ATTEMPT, GITHUB_SHA, RUNNER_TEMP, GITHUB_OUTPUT } = env;
  if (GITHUB_ACTIONS !== "true" || !["schedule", "workflow_dispatch"].includes(GITHUB_EVENT_NAME) ||
      !["daily", "weekly"].includes(lane) ||
      !/^[1-9]\d*$/.test(GITHUB_RUN_ID) || !/^[1-9]\d*$/.test(GITHUB_RUN_ATTEMPT) || !/^[a-f0-9]{40}$/.test(GITHUB_SHA) ||
      !RUNNER_TEMP || !GITHUB_OUTPUT) throw new Error("Hosted Website Health requires a GitHub run and attempt.");

  const run = [lane, GITHUB_EVENT_NAME, GITHUB_RUN_ID, GITHUB_RUN_ATTEMPT, GITHUB_SHA].join("/");
  const folder = mkdtempSync(path.join(RUNNER_TEMP, "website-health-"));
  const source = path.join(folder, "reports");
  const destination = path.join(folder, "verified");
  mkdirSync(source);
  const start = Date.now();
  const command = lane === "daily" ? "health:daily" : "health:weekly:ci";
  const child = execute("npm", ["run", command], {
    stdio: "inherit",
    env: { ...env, WEBSITE_HEALTH_REPORT_DIR: source, WEBSITE_HEALTH_RUN: run }
  });
  const { files, result, summary } = collectReports({
    lane, run, source, destination, start, end: Date.now(), succeeded: child.status === 0 && !child.signal && !child.error
  });
  if (files.length && !child.signal) appendFileSync(GITHUB_OUTPUT, `directory=${destination}\nresult=${result}\n`);
  return { summary, result };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { result, summary } = runHostedHealth(process.argv[2], process.env, spawnSync);
  console.log(summary);
  if (result !== "passed") process.exitCode = 1;
}
