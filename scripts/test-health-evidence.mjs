import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { load } from "js-yaml";
import { collectReports, dailyStatus, reportStamp } from "./health-evidence.mjs";

const workflow = load(readFileSync(new URL("../.github/workflows/website-health.yml", import.meta.url), "utf8"));
const scripts = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).scripts;
const { daily, weekly, "after-change": change } = workflow.jobs;

test("same-ref daily, weekly, push and PR never cancel one another", () => {
  assert.equal(workflow.concurrency, undefined);
  assert.deepEqual(workflow.on.schedule.map(entry => entry.cron), ["15 12 * * *", "45 12 * * 1"]);
  for (const [index, lane] of ["daily", "weekly"].entries()) {
    const job = workflow.jobs[lane];
    assert.equal(job.if, `github.event.schedule == '${workflow.on.schedule[index].cron}' || (github.event_name == 'workflow_dispatch' && inputs.check == '${lane}')`);
    assert.equal(job.concurrency["cancel-in-progress"], false);
  }
  assert.equal(change.if, "github.event_name == 'push' || github.event_name == 'pull_request'");
  assert.equal(change.concurrency["cancel-in-progress"], true);
  const group = (job, event, id = "1", ref = "refs/heads/main") => job.concurrency.group
    .replace("${{ github.event_name }}", event).replace("${{ github.ref }}", ref).replace("${{ github.run_id }}", id);
  const sameRef = [group(daily, "schedule"), group(weekly, "schedule"), group(change, "push"), group(change, "pull_request")];
  assert.equal(new Set(sameRef).size, 4);
  for (const job of [daily, weekly]) assert.notEqual(group(job, "schedule"), group(job, "workflow_dispatch", "2"));
  for (const event of ["push", "pull_request"]) {
    assert.equal(group(change, event), group(change, event, "2"));
    assert.notEqual(group(change, event), group(change, event, "2", "refs/heads/other"));
  }
});

test("only immutable read-only actions and verified report outputs", () => {
  const pins = new Set([
    "actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1",
    "actions/setup-node@8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce",
    "actions/upload-artifact@cf430e030ddbb5b0abf93d22962f4752f3646cd9"
  ]);
  assert.deepEqual(workflow.permissions, { contents: "read" });
  for (const [lane, job] of Object.entries(workflow.jobs)) {
    assert.equal(job.permissions, undefined);
    const actions = job.steps.filter(s => s.uses);
    assert.ok(actions.every(step => pins.has(step.uses)));
    assert.equal(actions[0].with["persist-credentials"], false);
    const uploads = actions.filter(s => s.uses.startsWith("actions/upload-artifact@"));
    if (lane === "after-change") {
      assert.equal(uploads.length, 0);
      continue;
    }
    assert.equal(uploads.length, 1);
    const [upload] = uploads;
    const runner = job.steps.find(s => s.id === "reports");
    assert.equal(runner.run, "node scripts/run-hosted-health.mjs " + lane);
    assert.equal(upload.if, "${{ !cancelled() && steps.reports.outputs.directory != '' }}");
    assert.equal(upload.with.path, "${{ steps.reports.outputs.directory }}");
    assert.equal(upload.with["if-no-files-found"], "error");
    assert.match(upload.with.name, /github.run_id.*github.run_attempt.*outputs.result/);
  }
  assert.match(scripts["health:weekly:ci"], /health:daily && npm run review:freshness:write/);
  assert.match(scripts["health:change:ci"], /npm run check:accuracy/);
});

const headings = {
  "WEBSITE_HEALTH_LIGHT_REPORT.md": "Website Health Light Report",
  "CONTENT_FRESHNESS_REVIEW.md": "Content Freshness Review",
  "VISUAL_QA_REPORT.md": "Visual QA Report",
  "MOBILE_TEMPLATE_QA.md": "Mobile Template QA"
};
const [light, freshness, visual] = Object.keys(headings);
const now = Date.parse("2026-12-31T18:00:00.000Z");
const stamp = "weekly/111/1/" + "a".repeat(40);
function report(name, time = now, run = stamp, status = "PASS") {
  return "# " + headings[name] + "\n\n" + reportStamp(new Date(time), run) + "\n\nStatus: **" + status + "**\n\n## Example\n";
}
function fixture(t) {
  const folder = mkdtempSync(path.join(os.tmpdir(), "health-fixture-"));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  const source = path.join(folder, "reports");
  const destination = path.join(folder, "verified");
  mkdirSync(source);
  const write = (name, body = report(name)) => writeFileSync(path.join(source, name), body);
  const collect = (options = {}) => collectReports({ source, destination, lane: "weekly", run: stamp,
    start: now - 100, end: now + 100, succeeded: true, ...options });
  return { write, collect, destination };
}

test("complete weekly evidence contains only this attempt's four exact reports and a manifest", t => {
  const { write, collect, destination } = fixture(t);
  for (const file of Object.keys(headings)) write(file);
  write("extra.txt", "unrelated content");
  const { files, result } = collect();
  assert.equal(result, "passed");
  assert.deepEqual(files, Object.keys(headings));
  assert.deepEqual(readdirSync(destination).sort(), [...files, "STATUS.md"].sort());
  assert.equal(readFileSync(path.join(destination, freshness), "utf8"), report(freshness));
  assert.throws(() => collect(), { code: "EEXIST" }, "no reuse after a rerun");
});

test("freshly copied old, future, wrong attempt and missing reports never enter a partial artifact", t => {
  for (const bad of ["", "Status: **PASS**", report(light, now - 101), report(light, now + 101),
    report(light, now, stamp.replace("/1/", "/2/")), report(visual), report(light).replace("2026,", "2001,"),
    report(light).replace("**PASS**", "**unknown**"), report(light) + "Generated UTC: bad\n"]) {
    const { write, collect, destination } = fixture(t);
    write(light, bad);
    write(visual);
    const { result, files, summary } = collect();
    assert.equal(result, "incomplete");
    assert.deepEqual(files, [visual]);
    assert.match(summary, /CONTENT_FRESHNESS_REVIEW.md is missing/);
    assert.deepEqual(readdirSync(destination).sort(), ["STATUS.md", visual]);
  }
});

test("empty evidence produces no upload. Fresh failure evidence is kept and marked failed", t => {
  const empty = fixture(t);
  assert.equal(empty.collect().result, "incomplete");
  assert.deepEqual(readdirSync(empty.destination), []);
  for (const { status, succeeded, expected } of [
    { status: "PASS", succeeded: false, expected: "failed" },
    { status: "FAIL", succeeded: true, expected: "failed" },
    { status: "PASS", succeeded: true, expected: "passed" }
  ]) {
    const { write, collect } = fixture(t);
    const run = stamp.replace("weekly", "daily");
    write(light, report(light, now, run, status));
    assert.equal(collect({ lane: "daily", run, succeeded }).result, expected);
  }
});

test("the dashboard cannot promote old, malformed or future PASS text to current health", () => {
  assert.equal(dailyStatus("", now), "MISSING");
  assert.equal(dailyStatus("Generated: yesterday\nStatus: **PASS**", now), "UNVERIFIED");
  assert.equal(dailyStatus(report(light), now), "PASS");
  assert.equal(dailyStatus(report(light, now, stamp, "FAIL"), now), "FAIL");
  assert.equal(dailyStatus(report(light, now + 1), now), "UNVERIFIED");
  assert.equal(dailyStatus(report(light, now - 30 * 3600000 - 1), now), "STALE");
});
