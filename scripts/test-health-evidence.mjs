import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { load } from "js-yaml";
import { runHostedHealth } from "./run-hosted-health.mjs";
import { runDailyHealth } from "./run-website-health-light.mjs";
import {
  checkDownloadedReports, collectReports, dailyChecks, dailyRoutes, dailyStatus, reportStamp, writeHealthReport
} from "./health-evidence.mjs";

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
    assert.match(upload.with.name, /github.event_name.*github.run_id.*github.run_attempt.*outputs.result/);
  }
  assert.match(scripts["health:weekly:ci"], /health:daily && npm run review:freshness:write/);
  for (const command of ["health:change:ci", "health:change:puppies", "health:change:litters", "publish:check"]) {
    assert.match(scripts[command], /npm run check:accuracy/);
  }
});

const headings = {
  "WEBSITE_HEALTH_LIGHT_REPORT.md": "Website Health Light Report",
  "CONTENT_FRESHNESS_REVIEW.md": "Content Freshness Review",
  "VISUAL_QA_REPORT.md": "Visual QA Report",
  "MOBILE_TEMPLATE_QA.md": "Mobile Template QA"
};
const [light, freshness, visual] = Object.keys(headings);
const now = Date.parse("2026-12-31T18:00:00.000Z");
const stamp = "weekly/schedule/111/1/" + "a".repeat(40);
function report(name, time = now, run = stamp, status = "PASS") {
  const sections = name === light ? [
    "## Live Page Pings", "",
    ...dailyRoutes.map(route => "| " + route + " | PASS 200 | 1s |"),
    "", "## Local Checks", "",
    ...dailyChecks(Boolean(run)).map(item => "| " + item.label + " | " + status + " | 1s | `npm " + item.args.join(" ") + "` |"),
    "", "## Notes"
  ].join("\n") : "## Blockers\n\n" + (name === freshness ? "## Recommended Use" : "## Checked Routes");
  return "# " + headings[name] + "\n\n" + reportStamp(new Date(time), run) + "\n\nStatus: **" + status + "**\n\n" +
    sections + "\n\n<!-- Website Health report complete -->\n";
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
  return { write, collect, destination, source };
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
    report(light).replace("**PASS**", "**unknown**"), report(light) + "Generated UTC: bad\n",
    report(light).split("## Live")[0], report(light).replace("## Notes", "## Other"),
    report(light).replace("| /apply |", "| / |"), report(light).replace("PASS 200", "PASS 500"),
    report(light).replace("PASS 200", "FAIL 503"), report(light).replace("npm run check:accuracy", "npm run lint"),
    report(light).replace("Buyer-flow guardrails", "Missing"), report(light).replace(/^\| \/apply .+$/m, ""),
    report(light).replace("## Notes", "Status: **FAIL**\n## Notes"),
    report(light).replace("## Notes", "Health run: " + stamp + "\n## Notes"),
    report(light).replace("## Notes", "Generated UTC: bad\n## Notes"),
    report(light).replace("schedule", "workflow_dispatch"), report(light).replace("a".repeat(40), "b".repeat(40)),
    report(light).replace("| PASS |", "| FAIL |")]) {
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
  assert.equal(dailyStatus(report(light), now), "UNVERIFIED");
  assert.equal(dailyStatus(report(light, now, stamp.replace("weekly", "daily")), now), "UNVERIFIED");
  assert.equal(dailyStatus(report(light, now, ""), now), "PASS");
  assert.equal(dailyStatus(report(light, now, "").split("##")[0], now), "UNVERIFIED");
  assert.equal(dailyStatus(report(light, now, "", "FAIL"), now), "FAIL");
  assert.equal(dailyStatus(report(light, now + 1, ""), now), "UNVERIFIED");
  assert.equal(dailyStatus(report(light, now - 30 * 3600000 - 1, ""), now), "STALE");
});

function download(t, lane, event = "schedule", succeeded = true) {
  const { write, collect, destination, source } = fixture(t);
  const runId = "111";
  const attempt = "1";
  const sha = "a".repeat(40);
  const run = [lane, event, runId, attempt, sha].join("/");
  for (const name of lane === "daily" ? [light] : Object.keys(headings)) write(name, report(name, now, run));
  collect({ lane, run, succeeded, start: now, end: now + 500 });
  const check = (overrides = {}) => checkDownloadedReports({ source: destination, lane, runId, attempt, sha,
    now: now + 1000, ...overrides });
  const file = name => path.join(destination, name);
  return { check, file, source, destination };
}

test("downloaded reports require the chosen successful schedule and expire by start time, ignoring file dates", t => {
  for (const [lane, hours] of [["daily", 30], ["weekly", 174]]) {
    const { check, file } = download(t, lane);
    const limit = now + Number(hours) * 3600000;
    assert.equal(check(), "");
    assert.equal(check({ now: limit }), "");
    writeFileSync(file(light), readFileSync(file(light)));
    assert.match(check({ now: limit + 1 }), /stale/);
    assert.match(check({ now: now + 499 }), /interval/);
    for (const wrong of [
      { attempt: "2" }, { runId: "110" }, { sha: "b".repeat(40) }, { sha: "a".repeat(8) },
      { lane: lane === "daily" ? "weekly" : "daily" }, { now: NaN }
    ]) assert.ok(check(wrong));
    assert.ok(download(t, lane, "workflow_dispatch").check());
    assert.ok(download(t, lane, "schedule", false).check());
  }
});

test("a copied, edited, linked or incomplete download cannot pass as a clean scheduled set", t => {
  const { check, file, source, destination } = download(t, "weekly");
  const snapshot = () => readdirSync(destination).sort().map(name => readFileSync(file(name), "utf8"));
  const before = snapshot();
  assert.equal(check(), "");
  assert.deepEqual(snapshot(), before, "verification must not rewrite a report");
  writeFileSync(file("OLD.md"), report(light));
  assert.match(check(), /Unexpected/);
  rmSync(file("OLD.md"));
  const manifest = readFileSync(file("STATUS.md"), "utf8");
  assert.match(manifest, /SHA-256 [a-f0-9]{64}/);
  for (const changed of [manifest.replace("Command: passed", "Command: failed"), manifest + "\n", ""]) {
    writeFileSync(file("STATUS.md"), changed);
    assert.ok(check());
  }
  writeFileSync(file("STATUS.md"), manifest);
  for (const body of [report(light).replace("1s", "9s"), report(light, now, stamp.replace("111", "112")),
    report(light, now - 10), report(light, now, stamp, "FAIL")]) {
    writeFileSync(file(light), body);
    assert.ok(check());
  }
  rmSync(file(light));
  assert.ok(check());
  symlinkSync(path.join(source, light), file(light));
  assert.ok(check());
});

test("writer uses a completion marker and invalid or mismatched run metadata cannot pass", t => {
  const { source, collect } = fixture(t);
  writeHealthReport(path.join(source, light), report(light).split("<!--")[0]);
  assert.equal(readFileSync(path.join(source, light), "utf8"), report(light));
  for (const options of [
    { lane: "daily" }, { run: stamp.replace("schedule", "push") }, { run: "" },
    { run: stamp.replace("/1/", "/0/") }, { start: NaN }, { end: now - 1000 }
  ]) assert.throws(() => collect(options), /Invalid Website Health/);
  assert.deepEqual(collect().files, [light]);
});

test("the hosted wrapper only exposes a fresh directory from this attempt, never a canceled one", t => {
  const { source } = fixture(t);
  const env = {
    GITHUB_ACTIONS: "true", GITHUB_EVENT_NAME: "schedule", GITHUB_RUN_ID: "111",
    GITHUB_RUN_ATTEMPT: "1", GITHUB_SHA: "a".repeat(40), RUNNER_TEMP: source,
    GITHUB_OUTPUT: path.join(source, "outputs.txt")
  };
  const output = () => readFileSync(env.GITHUB_OUTPUT, "utf8");
  writeFileSync(env.GITHUB_OUTPUT, "");
  writeFileSync(path.join(source, light), report(light));
  assert.throws(() => runHostedHealth("daily", { ...env, GITHUB_EVENT_NAME: "push" }, assert.fail), /requires/);
  const finish = (lane, result, write = true) => runHostedHealth(lane, env, (exe, args, options) => {
    assert.equal(exe, "npm");
    assert.deepEqual(args, ["run", lane === "weekly" ? "health:weekly:ci" : "health:daily"]);
    const { WEBSITE_HEALTH_RUN: run, WEBSITE_HEALTH_REPORT_DIR: folder } = options.env;
    assert.equal(run, stamp.replace("weekly", lane));
    assert.deepEqual(readdirSync(folder), []);
    if (write) writeFileSync(path.join(folder, light), report(light, Date.now(), run));
    return result;
  }).result;
  assert.equal(finish("daily", { status: 0 }, false), "incomplete");
  assert.equal(finish("daily", { status: null, signal: "SIGTERM" }), "failed");
  assert.equal(output(), "");
  for (const [lane, result] of [["daily", "passed"], ["weekly", "incomplete"]]) {
    writeFileSync(env.GITHUB_OUTPUT, "");
    assert.equal(finish(lane, { status: 0 }), result);
    const [directory, outcome] = output().trim().split("\n");
    assert.ok(directory.startsWith("directory="));
    assert.deepEqual(readdirSync(directory.slice(10)).sort(), ["STATUS.md", light]);
    assert.equal(outcome, "result=" + result);
  }
});

test("real daily writer collects all four simulated pings and seven checks, and keeps raw failures out of hosted reports", async t => {
  for (const failure of ["none", "check:accuracy", "test:forms", "ping", "network", "agent:website-qa"]) {
    const { source, collect } = fixture(t);
    const reportPath = path.join(source, light);
    const run = stamp.replace("weekly", "daily");
    const start = Date.now();
    const urls = [];
    const commands = [];
    const ok = await runDailyHealth({
      hosted: true, baseUrl: "https://example.invalid", reportPath, run,
      request: async url => {
        urls.push(url);
        if (failure === "network") throw new Error("fictional-raw-detail");
        return { status: failure === "ping" && url.endsWith("/apply") ? 503 : 200 };
      },
      execute: (exe, args) => {
        commands.push([exe, ...args].join(" "));
        return { status: failure === args[1] ? 2 : 0, stderr: "fictional-raw-detail\nStatus: **PASS**" };
      }
    });
    assert.deepEqual(urls, ["/", "/puppies/available", "/puppies/current-litters", "/apply"].map(s => "https://example.invalid" + s));
    assert.deepEqual(commands, [
      "check:accuracy", "check:source", "verify:routes", "agent:website-qa -- --repository-only",
      "check:buyer-flow", "test:forms", "check:public-routes"
    ].map(s => "npm run " + s));
    const body = readFileSync(reportPath, "utf8");
    assert.doesNotMatch(body, /fictional-raw-detail/);
    assert.equal(ok, failure === "none" || failure === "agent:website-qa");
    if (failure === "agent:website-qa") assert.match(body, /UNAVAILABLE/);
    const result = collect({ lane: "daily", run, start, end: Date.now(), succeeded: ok });
    assert.equal(result.result, ok ? "passed" : "failed");
    assert.deepEqual(result.files, [light]);
  }
});

test("a local daily report is readable by the dashboard and cannot substitute for a hosted schedule", async t => {
  const { source, collect } = fixture(t);
  const reportPath = path.join(source, light);
  await runDailyHealth({
    hosted: false, baseUrl: "https://example.invalid", reportPath, run: "",
    execute: () => ({ status: 0 }), request: async () => ({ status: 200 })
  });
  const body = readFileSync(reportPath, "utf8");
  assert.equal(dailyStatus(body), "PASS");
  assert.equal(dailyStatus(body.replace("check:accuracy", "unknown")), "UNVERIFIED");
  assert.deepEqual(collect({ start: 0, end: Date.now() }).files, []);
});

test("failed routes and checks log only approved public paths and fixed reasons", async t => {
  const { source } = fixture(t);
  const logs = [];
  const reportPath = path.join(source, light);
  const secret = "private@example.invalid";
  const ok = await runDailyHealth({
    hosted: true, reportPath, run: stamp.replace("weekly", "daily"), baseUrl: "https://example.invalid",
    request: async url => ({ status: url.endsWith("/apply") ? 503 : 200, statusText: secret }),
    execute: (_, args) => args[1] === "check:public-routes" ? {
      status: 1, stdout: "- desktop /apply: Missing text: puppies are available " + secret,
      stderr: "- mobile /apply: Missing text: " + secret + "\n- desktop /" + secret + ": Unexpected text: " + secret
    } : { status: 0 },
    log: line => logs.push(line)
  });
  assert.equal(ok, false);
  assert.match(logs.join("\n"), /FAIL public page \/apply .*HTTP 503/);
  assert.match(logs.join("\n"), /Playwright public route smoke .*mobile \/apply required text missing.*desktop unexpected text displayed/);
  assert.match(logs.join("\n"), /desktop \/apply missing availability wording/);
  assert.ok(!(logs.join("") + readFileSync(reportPath, "utf8")).includes(secret));
});
