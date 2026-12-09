import { execFileSync } from "node:child_process";

function git(args) {
  return execFileSync("git", args, { encoding: "utf8", maxBuffer: 8 * 1024 * 1024, stdio: ["ignore", "pipe", "ignore"] }).trim();
}

const recordKey = (record) => record.slug || record.href;
const fingerprints = (records) => new Map(records.map((record) => [recordKey(record), JSON.stringify(record)]));
const siteDate = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/Denver", year: "numeric", month: "2-digit", day: "2-digit"
});

export function denverContentDate(timestamp) {
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return undefined;
  const { year, month, day } = Object.fromEntries(siteDate.formatToParts(date).map(({ type, value }) => [type, value]));
  return `${year}-${month}-${day}`;
}

export function verifiedRecordDates(current, snapshots) {
  const dates = new Map();
  const remaining = fingerprints(current);
  let previousDate;

  for (const { records, date } of snapshots) {
    const snapshot = fingerprints(records);
    for (const [key, value] of remaining) {
      if (value === snapshot.get(key)) continue;
      if (previousDate) dates.set(key, previousDate);
      remaining.delete(key);
    }
    if (!remaining.size) break;
    previousDate = date;
  }

  // Only a complete history can prove a record's first appearance.
  if (previousDate) for (const key of remaining.keys()) dates.set(key, previousDate);
  return dates;
}

function* readSnapshotBatch(file, entries) {
  const batch = execFileSync("git", ["cat-file", "--batch"], {
    input: `${entries.map(([commit]) => `${commit}:${file}`).join("\n")}\n`,
    maxBuffer: 32 * 1024 * 1024,
    stdio: ["pipe", "pipe", "ignore"]
  });
  let offset = 0;
  for (const [, timestamp] of entries) {
    const date = denverContentDate(timestamp);
    const headerEnd = batch.indexOf(10, offset);
    const [, type, size] = batch.toString("utf8", offset, headerEnd).split(" ");
    offset = headerEnd + 1;
    if (type === "missing") {
      yield { date, records: [] };
      continue;
    }
    if (type !== "blob" || !/^\d+$/.test(size)) throw new Error(`Could not read content history for ${file}`);
    const end = offset + Number(size);
    yield { date, records: JSON.parse(batch.toString("utf8", offset, end)) };
    offset = end + 1;
  }
}

function* fileHistory(file, history) {
  const entries = history.split("\n").filter(Boolean).map((line) => line.split(" "));
  const batchSize = 32;
  for (let index = 0; index < entries.length; index += batchSize) {
    yield* readSnapshotBatch(file, entries.slice(index, index + batchSize));
  }
}

export function contentDates(sources, committedSitemap) {
  const dates = new Map();
  let completeHistory;
  try {
    completeHistory = git(["rev-parse", "--is-shallow-repository"]) === "false";
  } catch {
    completeHistory = false;
  }

  // Release builds may use a shallow checkout. The committed crawler artifact
  // carries the dates calculated in the full source checkout.
  if (!completeHistory) {
    for (const [, route, date] of committedSitemap.matchAll(/<loc>https:\/\/www\.redranchdogs\.com([^<]+)<\/loc><lastmod>(\d{4}-\d{2}-\d{2})<\/lastmod>/g)) {
      dates.set(route, date);
    }
    return dates;
  }

  for (const { file, records, routesFor } of sources) {
    // Follow one branch timeline. Walking sibling history can mistake a
    // sibling snapshot for the previous version of an unchanged record.
    const history = git(["log", "--first-parent", "--format=%H %cI", "--", file]);
    if (!history) continue;
    const recordDates = verifiedRecordDates(records, fileHistory(file, history));
    for (const record of records) {
      const date = recordDates.get(recordKey(record));
      if (!date) continue;
      for (const route of routesFor(record)) dates.set(route, date);
    }
  }
  return dates;
}
