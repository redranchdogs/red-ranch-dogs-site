import fs from "node:fs";

// Display hints are never identity. In particular, a Drive URL in older data
// can name an Edited Photos subfolder several levels below the litter.
const validId = (value) => typeof value === "string" && /^[\w-]{10,100}$/.test(value);
const isPublic = (row) => !["hidden", "private"].includes(String(row.visibility).trim().toLowerCase());
const driveMetadata = new Set(["folderHint", "photoFolderHint", "driveRootId"]);

const isMap = (value) => value && typeof value === "object" && !Array.isArray(value);

// Local reports share one private snapshot. Never include its contents in an
// exception, load it during a build or use a different file on a bad override.
export function readDriveIndex(options = process.argv.slice(2)) {
  const file = options.find((arg) => arg.startsWith("--index="))?.slice(8) ?? "outputs/drive-folder-index.json";
  if (!fs.existsSync(file)) {
    console.warn("No private Drive index found. Verify folder IDs before using these references.");
    return {};
  }
  try {
    const index = JSON.parse(fs.readFileSync(file, "utf8"));
    if (!isMap(index) || ![index.litters, index.parents, index.litterParents].every(group => group === undefined || isMap(group))) {
      throw Error();
    }
    // One verified ID cannot denote two roots, weeks or media types.
    // Aliases belong on one entry, e.g. previousHref for an archive.
    const seen = new Set();
    const checkId = id => {
      if (!validId(id)) return;
      if (seen.has(id)) throw Error();
      seen.add(id);
    };
    [index.litterParents?.current, index.litterParents?.previous].forEach(checkId);
    for (const group of [index.litters, index.parents]) {
      for (const entry of Object.values(group || {})) {
        if (!isMap(entry) || (entry.weeks !== undefined && !isMap(entry.weeks))) throw Error();
        checkId(entry.id);
        for (const week of Object.values(entry.weeks || {})) {
          if (!isMap(week)) throw Error();
          [week.id, week.photosId, week.videosId].forEach(checkId);
        }
      }
    }
    return index;
  } catch {
    throw Error("Invalid private Drive index. Check the JSON structure and duplicate IDs. Disregard old reports.");
  }
}

// Keep working references out of both the development and built catalogs.
export function publicPhotoJson(records) {
  return JSON.stringify(records, (key, value) => driveMetadata.has(key) ? undefined : value);
}

function weekLabel(value) {
  const match = /\bweek\s*(\d+)\b/i.exec(value);
  if (match) return `Week ${Number(match[1])}`;
  return /\bnewborn\b/i.test(value) ? "Newborn Photos" : "";
}

function nextWeek(labels) {
  const numbers = [...labels].map((label) => Number(label.match(/\d+/)?.[0] || 0));
  return `Week ${Math.max(0, ...numbers) + 1}`;
}

export function mediaRootHint(hint) {
  const parts = String(hint || "").split("/").map((part) => part.trim());
  if (parts[0] === "Website Hub") parts.shift();
  if (parts[0] !== "Weekly Media Drops" || !["Current Litters", "Previous Litters"].includes(parts[1]) || !parts[2]) return "";
  return ["Website Hub", ...parts.slice(0, 3)].join(" / ");
}

export function weekPhotoHint(hint, week) {
  const root = mediaRootHint(hint);
  return root && weekLabel(week) ? `${root} / ${weekLabel(week)} / Photos` : "";
}

function resolveRoot(index, record, group = "litters") {
  const { href, driveRootId: recordId } = record;
  const key = record.slug || href?.replace(/^\//, "");
  const pairs = Object.entries(index?.[group] || {});
  const matches = pairs.filter(([slug, entry]) =>
    slug === key || (href && entry?.previousHref === href));
  if (matches.length > 1) return { issue: "ambiguous root" };
  const mapped = matches[0]?.[1];
  const id = recordId ?? mapped?.id;
  if (!validId(id)) return { issue: id ? "invalid root ID" : "missing root ID" };
  if (mapped && id !== mapped.id) return { issue: "conflicting root IDs" };
  const byId = pairs.filter(([, entry]) => entry?.id === id);
  // An explicit ID can survive a slug change, but a different kind of folder
  // (including a week's Photos folder) is never a root for this record.
  if (!byId.length) return { issue: "unindexed root ID" };
  if (byId.length > 1) return { issue: "ambiguous root" };
  const root = byId[0][1];
  let path = typeof root.path === "string" ? root.path.trim() : "";
  if (group === "litters") {
    // A fresh Drive name and parent ID supersede even the snapshot's old path.
    if (index.litterParents || root.parentId) {
      const parent = root.parentId;
      if (!validId(parent)) return { issue: "missing or invalid litter parent ID" };
      const location = parent === index.litterParents?.current ? "Current Litters"
        : parent === index.litterParents?.previous ? "Previous Litters" : "";
      if (!location) return { issue: "unknown litter parent ID" };
      const name = typeof root.name === "string" ? root.name.trim() : "";
      path = name && !name.includes("/") ? `Website Hub / Weekly Media Drops / ${location} / ${name}` : "";
    } else {
      path = mediaRootHint(path);
    }
  }
  if (!path) return { issue: "missing or invalid root path" };
  return { id, path, weeks: root.weeks || {} };
}

export function indexedRootHint(index, record, group = "litters") {
  return resolveRoot(index, record, group).path || "";
}

export function indexedWeekPhotoHint(index, litter, week) {
  const root = resolveRoot(index, litter);
  const folder = root.weeks?.[weekLabel(week)];
  if (!validId(folder?.id) || !validId(folder.photosId)) return "";
  return weekPhotoHint(root.path, week);
}

export function buildDrivePlan({ litters, previousLitters, puppies, parents, index, mediaOnly = false }) {
  const targets = new Map();
  const roots = index?.litters || {};

  // The same target can appear on many puppies and in both litter files.
  // Missing IDs are review items, never proposed folders under a guessed path.
  function add({ category, label, source, id, rootId, path, hint, issue = "" }) {
    const key = issue ? `review:${rootId || source}:${category}:${label}` : id;
    const existing = targets.get(key);
    if (existing) {
      existing.sources.add(source);
      return;
    }
    targets.set(key, {
      category, label, sources: new Set([source]), rootId: rootId || "",
      id: issue ? "" : id, path: issue ? "" : path, hint: issue ? hint || "" : "",
      status: issue ? `review: ${issue}` : "indexed"
    });
  }

  function planRoot(record, key, category, file, weekLabels, forecast) {
    const parent = category === "parent";
    const root = resolveRoot(index, record, parent ? "parents" : "litters");
    const source = `src/data/${file}.json:${record.href || key}`;
    const label = record.name;
    const hint = record.photoFolderHint;
    if (!hint && !record.driveRootId && root.issue === "missing root ID" && !forecast && !weekLabels.size) return;
    const base = { source, rootId: root.id, hint };
    add({ ...base, category, label, id: root.id, path: root.path, issue: root.issue });
    if (!root.id || parent) return;

    const statusWeek = weekLabel(record.weeklyUpdateStatus);
    const next = forecast && root.path.includes("/ Current Litters /")
      ? nextWeek([...weekLabels, statusWeek]) : "";
    if (next) weekLabels.add(next);
    for (const week of weekLabels) {
      const type = week === next ? "litter-next-week" : `${category}-week`;
      const weekPath = root.path ? `${root.path} / ${week}` : "";
      const folder = root.weeks[week];
      const weekSource = category === "litter" && week !== next ? `src/data/puppies.json:${key}` : source;
      const weekInfo = { ...base, source: weekSource, label: `${label} ${week}`, category: type };
      if (!validId(folder?.id)) {
        add({ ...weekInfo, id: "", path: "", issue: "missing or invalid week ID" });
        continue;
      }
      add({ ...weekInfo, id: folder.id, path: weekPath });
      for (const child of ["Photos", "Videos"]) {
        const id = folder[child === "Photos" ? "photosId" : "videosId"];
        add({
          ...weekInfo, id, category: `${type}-${child.toLowerCase()}`, label: `${label} ${week} ${child}`,
          path: weekPath ? `${weekPath} / ${child}` : "",
          issue: validId(id) ? "" : `missing or invalid ${child} ID`
        });
      }
    }
  }

  for (const litter of litters.filter(isPublic)) {
    const weeks = puppies.filter((puppy) => puppy.litterSlug === litter.slug)
      .flatMap((puppy) => puppy.weeklyPhotos || []).map((week) => weekLabel(week.week)).filter(Boolean);
    planRoot(litter, litter.slug, "litter", "litters", new Set(weeks), /\bcurrent\b/i.test(litter.status));
  }
  for (const litter of previousLitters.filter(isPublic)) {
    const key = litter.href.replace(/^\//, "");
    const weeks = (litter.milestones || []).map(weekLabel).filter(Boolean);
    if (litter.photoFolderHint || roots[key] || litter.driveRootId || Object.values(roots).some((root) => root?.previousHref === litter.href)) {
      planRoot(litter, key, "previous-litter", "previousLitters", new Set(weeks), false);
    }
  }
  if (!mediaOnly) {
    for (const parent of parents.filter(isPublic)) {
      planRoot(parent, parent.slug, "parent", "parents", new Set(), false);
    }
  }
  return [...targets.values()].sort((a, b) => a.category.localeCompare(b.category) || a.label.localeCompare(b.label));
}
