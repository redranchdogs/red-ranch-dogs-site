import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  buildDrivePlan, indexedRootHint, indexedWeekPhotoHint, mediaRootHint,
  publicPhotoJson, readDriveIndex, weekPhotoHint
} from "./drive-folders.mjs";

const rootId = "sample_root_id";
const current = "Website Hub / Weekly Media Drops / Current Litters / Fern 1 + Oak";
const previous = current.replace("Current Litters", "Previous Litters");
const oldHint = current.replace("Fern 1", "Fern");
const week = { id: "sample_week_id", photosId: "sample_photos_id", videosId: "sample_videos_id" };
const litter = { slug: "fern-oak", name: "Fern + Oak", photoFolderHint: oldHint, status: "Previous Litter" };
const puppy = { litterSlug: litter.slug, weeklyPhotos: [{ week: "Week 1", folderHint: oldHint + " / Week 1 / Photos" }] };

function data() {
  return globalThis.structuredClone({
    litters: [litter], puppies: [puppy], previousLitters: [], parents: [],
    index: { litters: { [litter.slug]: { id: rootId, path: current, weeks: { "Week 1": week } } } }
  });
}

test("a renamed litter keeps the same four targets regardless of stale names or repeated puppy hints", () => {
  const input = data();
  input.puppies.push({ ...puppy, weeklyPhotos: [{ week: "Week 1", folderHint: current + " / Week 1 / Photos / Edited Photos" }] });
  const plan = buildDrivePlan(input);
  assert.deepEqual(plan.map(row => row.id), [rootId, week.id, week.photosId, week.videosId]);
  assert.ok(plan.every(row => row.path.startsWith(current) && row.rootId === rootId));
  assert.equal(plan[2].path, current + " / Week 1 / Photos");
  assert.equal(plan[3].path, current + " / Week 1 / Videos");
});

test("a move to Previous merges archive and current references by ID and stops next-week forecasts", () => {
  const input = data();
  input.litters = [{ ...litter, status: "Current Litter" }];
  input.index.litters[litter.slug].path = previous;
  input.previousLitters.push({ href: "/fern-oak", name: "Fern + Oak 2026", milestones: ["Week 1 Photos"], photoFolderHint: current });
  const rows = buildDrivePlan(input);
  assert.equal(rows.length, 4);
  assert.ok(rows.every(row => row.path.startsWith(previous) && row.sources.size === 2));
  assert.equal(rows.filter(row => row.id === rootId).length, 1);
});

test("verified name and parent ID override a stale Current path, with no fallback to unknown parents", () => {
  const input = data();
  input.litters[0].status = "Current Litter";
  const parents = { current: "sample_current", previous: "sample_previous" };
  const index = { ...input.index, litterParents: parents };
  const root = { ...index.litters[litter.slug], path: oldHint, name: "Fern 1 + Oak", parentId: parents.previous };
  index.litters[litter.slug] = root;
  const rows = buildDrivePlan({ ...input, index });
  assert.equal(rows.length, 4);
  assert.ok(rows.every(row => row.path.startsWith(previous) && row.rootId === rootId));
  assert.equal(indexedRootHint(index, litter), previous);
  root.parentId = "other_parent_id";
  assert.deepEqual(buildDrivePlan({ ...input, index }).map(row => row.status), ["review: unknown litter parent ID"]);
  assert.equal(indexedWeekPhotoHint(index, litter, "Week 1"), "");
});

test("distinct litters with the same display name never merge by name or path", () => {
  const input = data();
  input.litters.push({ ...litter, slug: "fern-oak-older" });
  const older = { id: "other_litter_id", path: previous, weeks: {} };
  const rows = buildDrivePlan({ ...input, index: { litters: { ...input.index.litters, "fern-oak-older": older } } });
  assert.deepEqual(new Set(rows.filter(row => row.category === "litter").map(row => row.id)), new Set([rootId, "other_litter_id"]));
});

test("a verified archive alias can differ from the website slug", () => {
  const input = data();
  input.litters = [];
  input.index.litters[litter.slug].previousHref = "/older-link";
  input.previousLitters = [{ name: "Fern", href: "/older-link", milestones: ["Week 1 Photos"] }];
  assert.deepEqual(buildDrivePlan(input).map(row => row.id), [rootId, week.id, week.photosId, week.videosId]);
  assert.equal(indexedRootHint(input.index, input.previousLitters[0]), current);
});

test("an explicit ID still resolves the same week after the website slug and folder name change", () => {
  const input = data();
  const renamed = { ...litter, slug: "fern-oak-after-rename", driveRootId: rootId };
  input.litters = [renamed];
  input.puppies = [{ ...puppy, litterSlug: renamed.slug }];
  assert.deepEqual(buildDrivePlan(input).map(row => row.id), [rootId, week.id, week.photosId, week.videosId]);
  assert.equal(indexedWeekPhotoHint(input.index, renamed, "Week 1"), current + " / Week 1 / Photos");
});

test("an ID on an unmapped record must be an indexed root of the correct kind", () => {
  const input = data();
  const parentId = "sample_parent_id";
  input.index.parents = { fern: { id: parentId, path: "Website Hub / Website Photos / Parents / Mamas / Fern" } };
  for (const driveRootId of ["unknown_root_id", week.id, week.photosId, week.videosId, parentId]) {
    const record = { ...litter, slug: "unmapped", driveRootId };
    const rows = buildDrivePlan({ ...input, litters: [record], puppies: [] });
    assert.equal(rows.length, 1);
    assert.equal(rows[0].status, "review: unindexed root ID");
    assert.equal(rows[0].id, "");
    assert.equal(rows[0].path, "");
    assert.equal(indexedRootHint(input.index, record), "");
  }
  const parent = { slug: "other", name: "Other", driveRootId: rootId };
  const [row] = buildDrivePlan({ ...input, litters: [], parents: [parent] });
  assert.equal(row.status, "review: unindexed root ID");
});

test("a root with no usable location cannot advertise indexed weeks", () => {
  const input = data();
  const root = input.index.litters[litter.slug];
  root.path = "";
  for (const name of ["", "Fern / Week 1"]) {
    root.name = name;
    root.parentId = "sample_current";
    const index = { ...input.index, litterParents: { current: root.parentId } };
    const rows = buildDrivePlan({ ...input, index });
    assert.deepEqual(rows.map(row => row.status), ["review: missing or invalid root path"]);
    assert.equal(indexedWeekPhotoHint(index, litter, "Week 1"), "");
  }
});

test("the intake checklist never invents a missing week or follows an unverified hint", () => {
  const { index } = data();
  index.litters[litter.slug].path = previous;
  assert.equal(indexedWeekPhotoHint(index, litter, "Week 1"), previous + " / Week 1 / Photos");
  assert.equal(indexedWeekPhotoHint(index, litter, "Week 2"), "");
  for (const field of ["id", "photosId"]) {
    index.litters[litter.slug].weeks["Week 1"] = { ...week, [field]: "" };
    assert.equal(indexedWeekPhotoHint(index, litter, "Week 1"), "");
  }
  assert.equal(indexedRootHint({}, litter), "");
  assert.equal(indexedWeekPhotoHint({}, litter, "Week 1"), "");
  assert.equal(indexedRootHint(index, { ...litter, driveRootId: "unrelated_root" }), "");
  assert.equal(indexedRootHint(index, litter, "parents"), "");
});

test("missing, invalid or contradictory roots yield review only, including Drive URLs for edited photos", () => {
  for (const id of [undefined, "", "../unrelated", "wrong id here", "https://drive.google.com/drive/folders/sample_leaf_id"]) {
    const input = data();
    const hint = "https://drive.google.com/drive/folders/sample_leaf_id";
    input.litters = [{ ...litter, photoFolderHint: hint, status: "Current Litter" }];
    input.index.litters[litter.slug].id = id;
    const rows = buildDrivePlan(input);
    assert.equal(rows.length, 1);
    assert.match(rows[0].status, /^review:/);
    assert.equal(rows[0].hint, hint);
    assert.equal(rows[0].path, "");
    assert.equal(rows[0].id, "");
  }
  const input = data();
  input.litters = [{ ...litter, driveRootId: "contradictory_id" }];
  assert.deepEqual(buildDrivePlan(input).map(row => row.status), ["review: conflicting root IDs"]);
});

test("a missing week or child ID never becomes a proposed path, even for the next week", () => {
  const input = data();
  input.litters = [{ ...litter, status: "Current Litter", weeklyUpdateStatus: "Week 1 photos" }];
  input.index.litters[litter.slug].weeks["Week 1"] = { ...week, videosId: "" };
  const rows = buildDrivePlan(input);
  const review = rows.filter(row => !row.id);
  assert.equal(review.length, 2);
  assert.ok(review.every(row => !row.path && row.rootId === rootId && row.status.startsWith("review:")));
  assert.ok(review.some(row => row.label.endsWith("Week 2")));
  assert.ok(review.some(row => row.label.endsWith("Week 1 Videos")));
});

test("the next week follows the latest recorded week and can be resolved without a hint", () => {
  const input = data();
  input.litters = [{ ...litter, photoFolderHint: "", status: "Current Litter", weeklyUpdateStatus: "Week 3" }];
  input.index.litters[litter.slug].weeks["Week 4"] = { id: "otherweek_id", photosId: "morephotos_id", videosId: "morevideos_id" };
  const rows = buildDrivePlan(input);
  assert.equal(rows.length, 7);
  assert.equal(rows.find(row => row.id === "morephotos_id").path, current + " / Week 4 / Photos");
});

test("media-only selection is independent of hints and visibility still applies", () => {
  const input = data();
  input.litters[0] = { ...litter, photoFolderHint: "https://drive.google.com/drive/folders/sample_leaf_id" };
  input.litters.push({ ...litter, slug: "secret-litter", visibility: "hidden" });
  input.parents = [{ slug: "fern", name: "Fern", photoFolderHint: "Photos / Parents / Fern" },
    { slug: "oak", name: "Oak", visibility: "private", photoFolderHint: "Photos / Parents / Oak" }];
  assert.equal(buildDrivePlan(input).length, 5);
  assert.equal(buildDrivePlan({ ...input, mediaOnly: true }).length, 4);
});

test("human hints strip old weeks and edited subfolders without ever splitting a URL", () => {
  for (const suffix of ["", " / Week 1", " / Newborn Photos / Photos", " / Week 3 / Photos / Edited Photos"]) {
    assert.equal(mediaRootHint(current + suffix), current);
    assert.equal(weekPhotoHint(current + suffix, "Week 4"), current + " / Week 4 / Photos");
  }
  assert.equal(weekPhotoHint("https://drive.google.com/drive/folders/sample_leaf_id", "Week 1"), "");
  assert.equal(weekPhotoHint(previous, "Newborn Photos"), previous + " / Newborn Photos / Photos");
});

test("browser data keeps photo paths and copy but omits working folder metadata", () => {
  const row = { ...litter, driveRootId: rootId, ...puppy, mainPhoto: "/images/example.jpg" };
  assert.deepEqual(JSON.parse(publicPhotoJson([row])), [{
    slug: litter.slug, name: litter.name, status: litter.status, litterSlug: litter.slug,
    weeklyPhotos: [{ week: "Week 1" }], mainPhoto: row.mainPhoto
  }]);
});

function fixture(t) {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), "drive-plan-"));
  t.after(() => fs.rmSync(cwd, { recursive: true, force: true }));
  fs.mkdirSync(path.join(cwd, "docs"));
  const folder = path.join(cwd, "src/data");
  fs.mkdirSync(folder, { recursive: true });
  const { index, ...records } = data();
  for (const [name, rows] of Object.entries(records)) fs.writeFileSync(path.join(folder, name + ".json"), JSON.stringify(rows));
  const inventory = path.join(cwd, "verified.json");
  fs.writeFileSync(inventory, JSON.stringify(index));
  return { cwd, inventory, index, folder };
}

test("corrupt or reused IDs cannot make the private index point Photos at Videos", t => {
  const { inventory, index } = fixture(t);
  const options = ["--index=" + inventory];
  assert.deepEqual(readDriveIndex(options), index);
  index.litters[litter.slug].weeks["Week 1"].photosId = week.videosId;
  for (const raw of ["not-json", "[]", '{"litters":[]}', JSON.stringify(index)]) {
    fs.writeFileSync(inventory, raw);
    assert.throws(() => readDriveIndex(options), /^Error: Invalid private Drive index\./);
  }
});

test("both photo reports show the verified next week or request a check without fabricating a path", t => {
  const { cwd, inventory, folder } = fixture(t);
  fs.writeFileSync(path.join(folder, "litters.json"), JSON.stringify([{ ...litter, status: "Current Litter" }]));
  fs.writeFileSync(path.join(folder, "puppies.json"), JSON.stringify([{ ...puppy, name: "Daisy", weeklyPhotos: [] }]));
  for (const args of [["--index=" + inventory], []]) {
    for (const name of ["photo-day-rehearsal", "photo-workflow-packet"]) {
      const script = fileURLToPath(new URL(`generate-${name}.mjs`, import.meta.url));
      const result = spawnSync(process.execPath, [script, ...args], { cwd, encoding: "utf8", env: {} });
      assert.equal(result.status, 0, result.stderr);
    }
    for (const name of ["docs/PHOTO_DAY_REHEARSAL.md", "outputs/photo-intake-checklist.tsv"]) {
      const report = fs.readFileSync(path.join(cwd, name), "utf8");
      assert.ok(!report.includes(oldHint));
      if (args.length) assert.ok(report.includes(current + " / Week 1 / Photos"));
      else {
        assert.match(report, /Verify Week 1 Photos by ID/);
        assert.ok(!report.includes(current));
      }
    }
  }
});

test("the CLI writes only the local report, even with legacy write flags and absent IDs", t => {
  const { cwd, inventory } = fixture(t);
  const cli = fileURLToPath(new URL("plan-drive-folders.mjs", import.meta.url));
  const block = "globalThis.fetch = () => { throw Error('unexpected network access') }";
  for (const args of [[], ["--media-only"], ["--write"], ["--media-only", "--write", "--index=" + inventory]]) {
    const result = spawnSync(process.execPath, ["--import", "data:text/javascript," + encodeURIComponent(block), cli, ...args],
      { cwd, encoding: "utf8", env: {} });
    assert.equal(result.status, args.includes("--write") ? 1 : 0);
    if (args.includes("--write")) assert.match(result.stderr, /writes refused/);
    const report = fs.readFileSync(path.join(cwd, "outputs/drive-folder-plan.tsv"), "utf8");
    assert.match(report, args.some(arg => arg.startsWith("--index=")) ? /sample_photos_id/ : /review: missing root ID/);
    assert.doesNotMatch(report, /planned|ensured/);
  }
});
