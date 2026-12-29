import fs from "node:fs";
import path from "node:path";
import { buildDrivePlan, readDriveIndex } from "./drive-folders.mjs";

const options = process.argv.slice(2);
const output = path.join("outputs", "drive-folder-plan.tsv");
const readJson = (file) => JSON.parse(fs.readFileSync(file, "utf8"));
const readData = (name) => readJson(path.join("src", "data", name + ".json"));

function cell(value) {
  const plain = String(value ?? "").replace(/[\t\r\n]/g, " ");
  return /^\s*[=+@-]/.test(plain) ? "'" + plain : plain;
}

function main() {
  const index = readDriveIndex(options);
  const plan = buildDrivePlan({
    litters: readData("litters"), previousLitters: readData("previousLitters"),
    puppies: readData("puppies"), parents: readData("parents"), index,
    mediaOnly: options.includes("--media-only")
  });
  const rows = [["category", "label", "folder_path_inside_website_hub", "source", "status",
    "folder_id", "root_id", "index_date", "unverified_hint"]];
  for (const row of plan) {
    rows.push([row.category, row.label, row.path.replace(/^Website Hub \/ /, ""), [...row.sources].join(", "),
      row.status, row.id, row.rootId, index.verifiedOn || "", row.hint]);
  }

  fs.mkdirSync(path.dirname(output), { recursive: true });
  fs.writeFileSync(output, rows.map((row) => row.map(cell).join("\t")).join("\n") + "\n", { mode: 0o600 });
  fs.chmodSync(output, 0o600);
  const indexed = plan.filter((row) => row.id).length;
  console.log(`${output}: ${indexed} indexed folders, ${plan.length - indexed} for review. No Drive changes.`);
  if (options.includes("--write")) {
    // The legacy bridge's ensurePath creates by name. It cannot distinguish
    // a missing folder from one that moved, even under a known litter ID.
    console.error("Drive writes refused. The local report is available for review.");
    process.exitCode = 1;
  }
}

try {
  main();
} catch {
  console.error("Unable to generate a Drive plan. Check the local index and website JSON. Disregard any old report.");
  process.exitCode = 1;
}
