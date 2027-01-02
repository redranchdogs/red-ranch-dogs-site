import fs from "node:fs";
import { dailyChecks, dailyRoutes, reportFile, reportStamp, writeHealthReport } from "./health-evidence.mjs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { spawnSync } from "node:child_process";

import { commandFailure } from "./health-reasons.mjs";

const root = process.cwd();
const maxOutputLength = 3500;

function truncateOutput(output = "") {
  const cleanOutput = output.trim();

  if (cleanOutput.length <= maxOutputLength) return cleanOutput;

  return `${cleanOutput.slice(0, maxOutputLength)}\n... output truncated ...`;
}

function commandLine(check) {
  return `${check.command} ${check.args.join(" ")}`.trim();
}

function markdownStatus(ok) {
  return ok ? "PASS" : "FAIL";
}

function runCommand(check, execute, hosted) {
  const started = Date.now();
  const result = execute(check.command, check.args, {
    cwd: root,
    encoding: "utf8",
    env: process.env,
  });

  const ok = result.status === 0 && !result.error && !result.signal;
  const reason = ok ? "" : commandFailure(result);
  return {
    ...check,
    durationMs: Date.now() - started,
    ok,
    reason,
    unavailable: result.status === check.unavailableExitCode,
    // Avoid copying arbitrary command output into a public workflow artifact.
    output: hosted ? reason + ". Reproduce with " + commandLine(check) + " in the matching checkout." : truncateOutput(`${result.stdout || ""}${result.stderr || ""}`),
    status: result.status,
  };
}

async function checkLiveRoute(route, baseUrl, request, hosted) {
  const url = `${baseUrl}${route}`;
  const started = Date.now();

  try {
    const response = await request(url, {
      redirect: "follow",
      signal: globalThis.AbortSignal?.timeout?.(15000),
    });

    return {
      durationMs: Date.now() - started,
      ok: response.status >= 200 && response.status < 400,
      route,
      status: response.status,
      statusText: hosted ? "HTTP " + response.status : response.statusText,
      url,
    };
  } catch (error) {
    return {
      durationMs: Date.now() - started,
      error: hosted ? (error?.name === "TimeoutError" ? "Page request timed out." : "Page request failed.") : error.message,
      ok: false,
      route,
      status: 0,
      statusText: "FETCH_FAILED",
      url,
    };
  }
}

function writeReport({ commandResults, completedAt, liveResults, reportPath, hosted, run, baseUrl }) {
  const failedLiveRoutes = liveResults.filter((result) => !result.ok);
  const failedUrgentChecks = commandResults.filter((result) => !result.ok && result.urgent);
  const failedNonUrgentChecks = commandResults.filter((result) => !result.ok && !result.urgent);
  const urgentFailures = [...failedLiveRoutes, ...failedUrgentChecks];
  const overallOk = urgentFailures.length === 0;
  const reportStatus = overallOk ? "PASS" : "FAIL";
  const lines = [
    "# Website Health Light Report",
    "",
    reportStamp(completedAt, run),
    "",
    `Status: **${reportStatus}**`,
    "",
    "Permission level: **read-only check/report**",
    "",
    "This Daily Light Check pings public website pages and runs existing local website QA commands. It does not sync sheets, submit live forms, deploy, change production data, or touch CRM, Breeding Ops, Google Drive, DNS, env vars, ads, or payments.",
    "",
    "## Live Page Pings",
    "",
    `Base URL: \`${baseUrl}\``,
    "",
    "| Route | Status | Duration |",
    "| --- | --- | ---: |",
    ...liveResults.map((result) => {
      const status = result.ok ? `PASS ${result.status}` : `FAIL ${result.status || result.statusText}`;
      return `| ${result.route} | ${status}${result.error ? ` - ${result.error}` : ""} | ${(result.durationMs / 1000).toFixed(1)}s |`;
    }),
    "",
    "## Local Checks",
    "",
    "| Check | Status | Duration | Command |",
    "| --- | --- | ---: | --- |",
    ...commandResults.map((result) => `| ${result.label} | ${result.unavailable ? "UNAVAILABLE" : markdownStatus(result.ok)} | ${(result.durationMs / 1000).toFixed(1)}s | \`${commandLine(result)}\` |`),
    "",
    "## Urgent Issues",
    "",
    urgentFailures.length
      ? urgentFailures.map((item) => `- ${item.label || item.route}: ${item.error || item.output || item.statusText || "Failed."}`).join("\n")
      : "- None flagged.",
    "",
    "## Watch Items",
    "",
    failedNonUrgentChecks.length
      ? failedNonUrgentChecks.map((item) => `- ${item.label}: ${item.output || "Failed."}`).join("\n")
      : "- None flagged.",
    "",
    "## Notes",
    "",
    ...(hosted ? ["- GitHub checks repository files and shared document references. Run `npm run agent:website-qa` locally to verify the private documents."] : []),
    "- Daily Light Check is intentionally small and urgent-issue focused.",
    "- Use `npm run health:weekly` for the deeper full check.",
    "- Use the targeted `health:change:*` commands after major website changes.",
    "",
  ];

  fs.mkdirSync(path.dirname(reportPath), { recursive: true });
  writeHealthReport(reportPath, lines.join("\n"));

  return overallOk;
}

// Tests provide both operations and an isolated path. Importing this module
// cannot start a page request, a subprocess or a report write.
export async function runDailyHealth({ request, execute, reportPath, hosted, run, baseUrl, log = console.error }) {
  const liveResults = [];
  for (const route of dailyRoutes) liveResults.push(await checkLiveRoute(route, baseUrl, request, hosted));
  const commandResults = dailyChecks(hosted).map(check => runCommand(check, execute, hosted));
  for (const result of liveResults) {
    if (!result.ok) log("FAIL public page " + result.route + " | " + (result.status ? "HTTP " + result.status :
      result.error === "Page request timed out." ? "request timed out" : "request failed"));
  }
  for (const result of commandResults) {
    if (!result.ok) log((result.urgent ? "FAIL " : "WATCH ") + result.label + " | " + result.reason + " | " + commandLine(result));
  }
  return writeReport({ commandResults, completedAt: new Date(), liveResults, reportPath, hosted, run, baseUrl });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const startedAt = Date.now();
  const reportPath = reportFile("WEBSITE_HEALTH_LIGHT_REPORT.md");
  const ok = await runDailyHealth({
    request: fetch, execute: spawnSync, reportPath,
    hosted: process.env.GITHUB_ACTIONS === "true",
    run: process.env.WEBSITE_HEALTH_RUN || "",
    baseUrl: (process.env.WEBSITE_HEALTH_LIGHT_BASE_URL || "https://www.redranchdogs.com").replace(/\/+$/, "")
  });
  console.log("Website health light report written to " + path.relative(root, reportPath));
  console.log("Status: " + markdownStatus(ok));
  console.log("Runtime: " + ((Date.now() - startedAt) / 1000).toFixed(1) + "s");
  if (!ok) process.exitCode = 1;
}
