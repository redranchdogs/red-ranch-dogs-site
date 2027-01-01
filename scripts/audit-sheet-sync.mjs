import fs from "node:fs";
import path from "node:path";
import { websiteSheets } from "./export-content-sheets.mjs";
import { captureIssue, centralTime, dataState, readSnapshot, retry } from "./offline/hub-snapshot.mjs";
import { createHash } from "node:crypto";

const root = process.cwd();
const outputPath = path.join(root, "docs", "SHEET_SYNC_REVIEW.md");
// Explicitly reviewed legacy omissions, not a general mismatch exemption.
// Repair these mirror cells in a separately approved source update.
let deferredLinks;
let parentRecords;

function isUnchangedDeferredLink(job, mismatch, liveValues) {
  if (job.label !== "Parent Dogs" || mismatch.header !== "healthTestingLinks") return false;
  const baseline = deferredLinks.find((entry) => entry.slug === mismatch.key);
  const record = parentRecords.find((parent) => parent.slug === mismatch.key);
  if (!baseline || !record) return false;
  const row = Number(baseline.cell.slice(1)) - 1;
  return baseline.cell.startsWith("M") && liveValues[0]?.[12] === "healthTestingLinks"
    && String(liveValues[row]?.[12] ?? "") === baseline.actual && liveValues[row]?.[0] === baseline.slug
    && mismatch.expected === baseline.expected && mismatch.actual === baseline.actual && baseline.actual === ""
    && createHash("sha256").update(JSON.stringify(record)).digest("hex") === baseline.sourceRecordSha256;
}

function loadLocalEnv() {
  const envPath = path.join(root, ".env.local");

  if (!fs.existsSync(envPath)) return;

  fs.readFileSync(envPath, "utf8")
    .split(/\r?\n/)
    .forEach((line) => {
      const trimmed = line.trim();

      if (!trimmed || trimmed.startsWith("#") || !trimmed.includes("=")) return;

      const [key, ...valueParts] = trimmed.split("=");

      if (!process.env[key]) {
        process.env[key] = valueParts.join("=").trim();
      }
    });
}

const JOBS = [
  {
    label: "Puppy Tracker",
    spreadsheetId: "1u3E1OeSyQ5ua5CDVz1GMxNVJilma20FGB0lWjfBHc-Q",
    sheetName: "Puppy Tracker",
    generatedFile: "puppy-tracker.tsv",
    keyColumns: ["slug"],
    ignoredColumns: ["matched_family_display", "internal_notes"],
  },
  {
    label: "Litters",
    spreadsheetId: "1oS382V4YJ9hMMYB78ixEDilJz2iETfIxwUuXMIxjK2U",
    sheetName: "Litters",
    generatedFile: "litters.tsv",
    keyColumns: ["slug"],
    ignoredColumns: ["internalNotes"],
  },
  {
    label: "Previous Litters",
    spreadsheetId: "1oS382V4YJ9hMMYB78ixEDilJz2iETfIxwUuXMIxjK2U",
    sheetName: "Previous Litters",
    generatedFile: "previous-litters.tsv",
    keyColumns: ["href"],
    ignoredColumns: ["internalNotes"],
    allowExtraLiveRows: true,
  },
  {
    label: "Parent Dogs",
    spreadsheetId: "1uBmBUkYR-8PZiMsfi9NNJKWkCtQDv_-Zn1NN0OFXU_0",
    sheetName: "Parent Dogs",
    generatedFile: "parent-dogs.tsv",
    keyColumns: ["slug"],
    ignoredColumns: ["internalNotes"],
  },
];

function rowToMap(headers, row) {
  return Object.fromEntries(headers.map((header, index) => [header, String(row[index] ?? "").trim()]));
}

function makeKey(rowMap, keyColumns) {
  return keyColumns.map((column) => String(rowMap[column] || "").trim().toLowerCase()).join("::");
}

function normalizeForCompare(value) {
  const text = String(value || "").trim();
  const monthYear = text.match(
    /^(January|February|March|April|May|June|July|August|September|October|November|December)\s+(\d{4})$/i
  );
  const firstOfMonth = text.match(
    /^(January|February|March|April|May|June|July|August|September|October|November|December)\s+1,\s+(\d{4})$/i
  );

  if (monthYear) {
    return `${monthYear[1].toLowerCase()} ${monthYear[2]}`;
  }

  if (firstOfMonth) {
    return `${firstOfMonth[1].toLowerCase()} ${firstOfMonth[2]}`;
  }

  return text;
}

function asRowsByKey(values, keyColumns) {
  if (!Array.isArray(values) || !Array.isArray(values[0])) throw Error();
  const [headers] = values;
  if (!headers.length || headers.some(h => typeof h !== "string" || !h.trim() || h.trim() !== h) ||
      new Set(headers).size !== headers.length || !keyColumns.every(h => headers.includes(h))) throw Error();
  const rows = new Map();
  const positions = new Map();
  values.slice(1).forEach((row, i) => {
    if (!Array.isArray(row) || row.length > headers.length ||
        row.some(v => v != null && !["string", "number", "boolean"].includes(typeof v))) throw Error();
    if (row.every(v => !String(v ?? "").trim())) return;
    const rowMap = rowToMap(headers, row);
    const key = makeKey(rowMap, keyColumns);
    if (!key || rows.has(key)) throw Error();
    rows.set(key, rowMap);
    positions.set(key, i + 2);
  });
  return { headers, rows, positions };
}

async function callBridge(payload) {
  const BRIDGE_URL = process.env.RED_RANCH_BRIDGE_URL;
  const BRIDGE_SECRET = process.env.RED_RANCH_BRIDGE_SECRET;
  if (!BRIDGE_URL || !BRIDGE_SECRET) {
    throw new Error("RED_RANCH_BRIDGE_URL and RED_RANCH_BRIDGE_SECRET are required.");
  }

  const response = await fetch(BRIDGE_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ secret: BRIDGE_SECRET, ...payload }),
  });
  if (!response.ok) throw Error();
  return response.json();
}

function compareJob(job, generatedValues, liveValues) {
  const generated = asRowsByKey(generatedValues, job.keyColumns);
  const live = asRowsByKey(liveValues, job.keyColumns);
  const ignoredColumns = new Set(job.ignoredColumns || []);
  const missingRows = [];
  const extraRows = [];
  const mismatches = [];
  const deferred = [];
  const missingHeaders = generated.headers.filter((header) => header && !live.headers.includes(header));

  generated.rows.forEach((generatedRow, key) => {
    const liveRow = live.rows.get(key);

    if (!liveRow) {
      missingRows.push(generated.positions.get(key));
      return;
    }

    generated.headers.forEach((header) => {
      if (!header || ignoredColumns.has(header)) return;

      const expected = generatedRow[header] || "";
      const actual = liveRow[header] || "";

      if (normalizeForCompare(expected) !== normalizeForCompare(actual)) {
        const mismatch = { key, header, expected, actual, row: live.positions.get(key) };
        if (isUnchangedDeferredLink(job, mismatch, liveValues)) deferred.push(mismatch);
        else mismatches.push(mismatch);
      }
    });
  });

  if (!job.allowExtraLiveRows) {
    live.rows.forEach((_, key) => {
      if (!generated.rows.has(key)) {
        extraRows.push(live.positions.get(key));
      }
    });
  }

  return {
    label: job.label,
    generatedRows: generated.rows.size,
    liveRows: live.rows.size,
    missingHeaders,
    missingRows,
    extraRows,
    mismatches,
    deferred,
  };
}

// Never put contents of the supplied files, including names, IDs or notes,
// in a report, an exception or the terminal. Only website column names and
// physical row positions are needed to locate a discrepancy.
function writeReport(results, blockers, { capturedAt, digest, offline }) {
  const status = blockers.length ? "FAIL" : "PASS";
  const deferred = results.flatMap(result => result.deferred.map(item =>
    result.label + " " + deferredLinks.find(entry => entry.slug === item.key).cell));
  const report = [
    "# Sheet Sync Review",
    "Generated: " + centralTime(Date.now()),
    "Status: **" + status + "**",
    "Source: " + (offline ? "Offline Website Hub snapshot" : "Live Website Hub read"),
    "Captured: " + capturedAt,
    "Website data SHA-256: " + digest,
    "",
    offline ? "This compares a supplied copy only. Live Hub state is unverified." :
      "This is a read-only comparison with the Website Hub sheets.",
    "No sheet cells were changed.",
    "",
    "## Sheet Summary",
    "| Sheet | Website rows | Hub rows | Missing columns | Missing rows | Extra rows | Cell mismatches |",
    "| --- | ---: | ---: | ---: | ---: | ---: | ---: |",
    ...results.map(r => "| " + [r.label, r.generatedRows, r.liveRows, r.missingHeaders.length,
      r.missingRows.length, r.extraRows.length, r.mismatches.length].join(" | ") + " |"),
    "",
    "## Reviewed Legacy Mirror Omissions (deferred repair)",
    "Only previously reviewed blank links on unchanged parent records qualify.",
    deferred.length ? deferred.join(", ") : "None.",
    "",
    "## Items To Fix",
    ...(!blockers.length ? ["- None."] : blockers.slice(0, 50).map(item => "- " + item)),
    ...(blockers.length > 50 ? ["- Additional issues omitted. Total " + blockers.length + "."] : []),
    "",
    "## Recommended Fix",
    blockers.length ? "Review flagged rows with the Website owner and compare again. Do not sync from this report." :
      "No differences requiring action were found in this comparison.",
    ""
  ].join("\n");
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  const temp = outputPath + "." + process.pid + ".tmp";
  fs.writeFileSync(temp, report, { flag: "wx" });
  fs.renameSync(temp, outputPath);
  console.log("Sheet comparison written to docs/SHEET_SYNC_REVIEW.md (" + status + ").");
}

async function review() {
  const args = process.argv.slice(2);
  const offline = args[0] === "--offline";
  if (args.length && (!offline || args.length !== 2)) throw Error();
  const before = dataState();
  const snapshot = offline ? readSnapshot(args[1], JOBS) : null;
  if (!offline) loadLocalEnv();
  deferredLinks = JSON.parse(fs.readFileSync("docs/handoff-evidence/deferred-parent-link-mirrors-20261022.json", "utf8")).entries;
  parentRecords = JSON.parse(fs.readFileSync("src/data/parents.json", "utf8"));
  const sheets = websiteSheets();
  const capturedAt = offline ? snapshot.capturedAt : new Date().toISOString();
  const issue = captureIssue(capturedAt, before.changed);
  const results = [];
  for (const job of JOBS) {
    let values;
    if (offline) {
      const tab = snapshot.sheets[job.label];
      values = Array.isArray(tab) ? tab : tab?.values;
    } else {
      const live = await callBridge({
        action: "getSheetValues", spreadsheetId: job.spreadsheetId, sheetName: job.sheetName
      });
      if (!live.ok) throw Error();
      values = live.values;
    }
    const website = sheets.find(sheet => sheet.fileName === job.generatedFile);
    results.push(compareJob(job, website.values, values));
  }
  const blockers = results.flatMap(r => [
    ...r.missingHeaders.map(column => r.label + " is missing website column " + column + "."),
    ...r.missingRows.map(row => r.label + " is missing website row " + row + "."),
    ...r.extraRows.map(row => r.label + " has an extra Hub row " + row + "."),
    ...r.mismatches.map(m => r.label + " differs at Hub row " + m.row + ", column " + m.header + ".")
  ]);
  if (issue) blockers.unshift(issue);
  if (dataState().digest !== before.digest) blockers.unshift("Website data changed during comparison.");
  writeReport(results, blockers, { capturedAt, digest: before.digest, offline });
  if (blockers.length) {
    console.error(blockers.length + " issue(s). " + blockers[0]);
    console.error("After review, supply a current snapshot and run " + retry);
    process.exitCode = 1;
  }
}

try {
  await review();
} catch {
  if (process.argv.length > 2) {
    console.error("Offline comparison stopped. Check the capture time, four tabs, headers and unique row keys.");
    console.error("See docs/OFFLINE_WEBSITE_REVIEW.md. Run " + retry);
  } else {
    console.error("Live Website Hub comparison stopped. Check bridge access and the four tab formats.");
  }
  console.error("No new report was issued. Do not rely on a previous pass for this attempt.");
  process.exitCode = 2;
}
