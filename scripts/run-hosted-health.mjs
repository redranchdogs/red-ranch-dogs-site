import { spawnSync } from "node:child_process";
import { appendFileSync, mkdirSync, mkdtempSync } from "node:fs";
import path from "node:path";
import { collectReports } from "./health-evidence.mjs";

const lane = process.argv[2];
const { GITHUB_ACTIONS, GITHUB_RUN_ID, GITHUB_RUN_ATTEMPT, GITHUB_SHA, RUNNER_TEMP, GITHUB_OUTPUT } = process.env;
if (GITHUB_ACTIONS !== "true" || !["daily", "weekly"].includes(lane) ||
    !/^\d+$/.test(GITHUB_RUN_ID) || !/^\d+$/.test(GITHUB_RUN_ATTEMPT) || !/^[a-f0-9]{40}$/.test(GITHUB_SHA) ||
    !RUNNER_TEMP || !GITHUB_OUTPUT) throw new Error("Hosted Website Health requires a GitHub run and attempt.");

const run = [lane, GITHUB_RUN_ID, GITHUB_RUN_ATTEMPT, GITHUB_SHA].join("/");
const folder = mkdtempSync(path.join(RUNNER_TEMP, "website-health-"));
const source = path.join(folder, "reports");
const destination = path.join(folder, "verified");
mkdirSync(source);
const start = Date.now();
const command = lane === "daily" ? "health:daily" : "health:weekly:ci";
const child = spawnSync("npm", ["run", command], {
  stdio: "inherit",
  env: { ...process.env, WEBSITE_HEALTH_REPORT_DIR: source, WEBSITE_HEALTH_RUN: run }
});
const { files, result, summary } = collectReports({
  lane, run, source, destination, start, end: Date.now(), succeeded: child.status === 0
});
console.log(summary);
if (files.length) appendFileSync(GITHUB_OUTPUT, `directory=${destination}\nresult=${result}\n`);
if (result !== "passed") process.exitCode = 1;
