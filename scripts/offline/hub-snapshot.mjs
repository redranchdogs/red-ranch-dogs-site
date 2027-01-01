import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { readLocal, readTable } from "./inputs.mjs";
import { recordedInstant } from "./recorded-time.mjs";

export const retry = "npm run review:sheets:offline -- outputs/private/hub && npm run check:publish-ready";
export const centralTime = value => new Date(value).toLocaleString("en-US", { timeZone: "America/Chicago" }) + " Central";

// A checkout can set a December report's mtime to today. Use the recorded
// commit time for a clean tree and include local edits in the cutoff.
export function dataState() {
  const dir = "src/data";
  const files = fs.readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter(f => f.isFile() && f.name.endsWith(".json"))
    .map(f => path.join(f.parentPath, f.name)).sort();
  if (!files.length) throw Error();
  const hash = createHash("sha256");
  const latest = Math.max(...files.map(file => fs.statSync(file).mtimeMs));
  for (const file of files) {
    hash.update(file).update("\0").update(fs.readFileSync(file)).update("\0");
  }
  let changed = latest;
  if (fs.existsSync(".git")) {
    const git = (...args) => execFileSync("git", ["--no-optional-locks", ...args, "--", dir],
      { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
    const committed = Number(git("log", "-1", "--format=%ct")) * 1000;
    if (!committed) throw Error();
    changed = git("status", "--porcelain", "--untracked-files=all") ? Math.max(committed, latest) : committed;
  }
  return { digest: hash.digest("hex"), changed };
}

export function captureIssue(capturedAt, changed, now = Date.now()) {
  const { start } = recordedInstant(capturedAt);
  if (start > now) return "The Hub capture time is in the future.";
  if (start < changed) return "The Hub comparison from " + centralTime(start) +
    " predates website data from " + centralTime(changed) + ".";
  return "";
}

export function readSnapshot(input, jobs) {
  if (fs.lstatSync(input).isDirectory()) {
    if (fs.realpathSync(input) === path.resolve("outputs/content-sheet-exports")) throw Error();
    const capturedAt = readLocal(path.join(input, "captured-at.txt")).trim();
    const sheets = {};
    for (const job of jobs) {
      const tsv = path.join(input, job.generatedFile);
      const csv = tsv.replace(/\.tsv$/, ".csv");
      if (fs.existsSync(tsv) === fs.existsSync(csv)) throw Error();
      sheets[job.label] = fs.existsSync(tsv) ? readTable(readLocal(tsv), "\t") : readTable(readLocal(csv), ",");
    }
    return { capturedAt, sheets };
  }
  const snapshot = JSON.parse(readLocal(input));
  if (!snapshot?.sheets || typeof snapshot.capturedAt !== "string") throw Error();
  return snapshot;
}
