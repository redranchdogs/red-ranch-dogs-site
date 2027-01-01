import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { readTable } from "./offline/inputs.mjs";
import { retry } from "./offline/hub-snapshot.mjs";

const tabs = {
  "Puppy Tracker": "puppy-tracker.tsv", Litters: "litters.tsv",
  "Previous Litters": "previous-litters.tsv", "Parent Dogs": "parent-dogs.tsv"
};
const review = "audit-sheet-sync";
const ready = "check-content-publish-ready";
const report = "docs/SHEET_SYNC_REVIEW.md";
const snapshot = "outputs/private/hub";
const json = snapshot + "/snapshot.json";
const canary = "private-cell-canary";

function fixture(t) {
  const cwd = mkdtempSync(path.join(tmpdir(), "hub-review-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const file = name => path.join(cwd, name);
  const read = name => readFileSync(file(name), "utf8");
  const write = (name, value) => writeFileSync(file(name), typeof value === "string" ? value : JSON.stringify(value));
  for (const dir of ["src/data", "docs/handoff-evidence", snapshot]) mkdirSync(file(dir), { recursive: true });
  write("docs/handoff-evidence/deferred-parent-link-mirrors-20261022.json", { entries: [] });
  const data = {
    puppies: [{ slug: "apple", litterSlug: "grove", name: "Apple", status: "Available", visibility: "public" }],
    litters: [{ slug: "grove", name: "Grove, summer", status: "Current Litter", featuredAvailable: true }],
    previousLitters: [{ href: "/peach" }],
    parents: [{ slug: "tree" }]
  };
  for (const [name, records] of Object.entries(data)) {
    const source = "src/data/" + name + ".json";
    write(source, records);
    utimesSync(file(source), 1, 1);
  }
  function run(script, status, ...args) {
    const result = spawnSync(process.execPath, [path.resolve("scripts/" + script + ".mjs"), ...args],
      { cwd, env: {}, encoding: "utf8" });
    const output = result.stdout + result.stderr;
    assert.doesNotMatch(output, new RegExp(canary));
    if (existsSync(file(report))) assert.doesNotMatch(read(report), new RegExp(canary));
    assert.equal(result.status, status, output);
    if (script === ready && status) assert.ok(output.includes(retry));
    return output;
  }
  run("export-content-sheets", 0);
  const sheets = {};
  for (const [label, name] of Object.entries(tabs)) {
    sheets[label] = readTable(read("outputs/content-sheet-exports/" + name), "\t");
  }
  rmSync(file("outputs/content-sheet-exports"), { recursive: true });
  const input = { capturedAt: "2026-01-02T09:00:00-06:00", sheets };
  return { input, file, run, read, write, compare(status) {
    write(json, input);
    run(review, status, "--offline", json);
    assert.equal(read(json), JSON.stringify(input));
    assert.ok(!existsSync(file("outputs/content-sheet-exports")));
  } };
}

test("four local CSV/TSV tabs use the same columns as the exporter and need no bridge", t => {
  const { run, input, write, read } = fixture(t);
  write(snapshot + "/captured-at.txt", input.capturedAt + "\n");
  for (const [label, name] of Object.entries(tabs)) {
    const csv = label === "Litters";
    write(snapshot + "/" + (csv ? "litters.csv" : name), input.sheets[label].map(row =>
      row.map(value => '"' + value.replaceAll('"', '""') + '"').join(csv ? "," : "\t")).join("\r\n"));
  }
  run(review, 0, "--offline", snapshot);
  assert.match(read(report), /Captured: 2026-01-02T09:00:00-06:00/);
  assert.match(run(ready, 0), /Live Hub state is unverified/);
  write(snapshot + "/litters.tsv", canary);
  run(review, 2, "--offline", snapshot);
});

test("redact mismatches and row keys, preserve ignored notes and block publication on differences", t => {
  const { input, compare, read, run } = fixture(t);
  const [headers, row] = input.sheets["Puppy Tracker"];
  row[headers.indexOf("internal_notes")] = canary;
  input.sheets["Previous Litters"].push(["/" + canary]);
  compare(0);
  run(ready, 0);
  row[headers.indexOf("price")] = canary;
  input.sheets["Parent Dogs"][1][0] = canary;
  compare(1);
  assert.match(read(report), /Puppy Tracker differs at Hub row 2, column price/);
  assert.match(read(report), /Parent Dogs has an extra Hub row 2/);
  run(ready, 1);
});

test("legacy, stale, changed and future evidence cannot pass by touching a report", t => {
  const { run, compare, input, write, read, file } = fixture(t);
  run(ready, 1);
  write(report, "Generated: 12/24/2026, 1:26:33 PM Central\nStatus: **PASS**\n## Items To Fix\n- None.");
  assert.match(run(ready, 1), /12\/24\/2026/);
  compare(0);
  const pass = read(report);
  write(report, pass.replace("- None.", "- Review required"));
  run(ready, 1);
  write(report, pass);
  write("src/data/parents.json", [{ slug: "tree", name: "Different" }]);
  utimesSync(file("src/data/parents.json"), 1, 1);
  assert.match(run(ready, 1), /differs from the reviewed version/);
  write("src/data/parents.json", [{ slug: "tree" }]);
  const later = new Date("2026-01-03T15:00:00Z");
  utimesSync(file("src/data/parents.json"), later, later);
  assert.match(run(ready, 1), /predates/);
  compare(1);
  assert.match(read(report), /predates/);
  input.capturedAt = "2099-01-01T12:00:00Z";
  compare(1);
  assert.match(read(report), /future/);
});

test("reject missing tabs, duplicate keys and malformed timestamps without exposing input", t => {
  const { run, input, compare, file } = fixture(t);
  run(review, 2, "--offline");
  const tab = input.sheets.Litters;
  delete input.sheets.Litters;
  compare(2);
  input.sheets.Litters = [...tab, tab[1]];
  compare(2);
  input.sheets.Litters = tab;
  input.capturedAt = canary;
  compare(2);
  assert.ok(!existsSync(file(report)));
});
