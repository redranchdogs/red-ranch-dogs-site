import { compareUpcomingLitters, upcomingBirthTime } from "../../src/upcomingLitterOrder.js";
import { calendarDate, centralTime, recordedInstant } from "./recorded-time.mjs";

const publicRow = p => ["", "public"].includes(String(p.visibility ?? "").trim().toLowerCase());
const slug = value => typeof value === "string" && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(value);
const object = row => row !== null && typeof row === "object" && !Array.isArray(row);
const order = value => Number.isSafeInteger(value) && value > 0;
const present = value => value != null && value !== "";

// Accept exact recorded identifiers only. A name, a collar, a sheet position
// and a computed display rank are never identity or chronology evidence.
function field(row, ...keys) {
  const values = keys.map(key => row[key]).filter(present);
  if (values.some(v => typeof v !== "string" && !Number.isSafeInteger(v))) throw Error();
  const clean = values.map(String);
  if (clean.some(value => !value.trim() || value !== value.trim() || value !== clean[0])) throw Error();
  return clean[0];
}

function identity(row, parent = {}) {
  const puppy = field(row, "puppySlug", "puppy_slug", "sourceSlug", "source_slug", "slug");
  const litter = field(row, "litterSlug", "litter_slug", "litterSourceSlug", "litter_source_slug");
  const parentSlug = field(parent, "litterSlug", "litter_slug", "sourceSlug", "source_slug", "slug");
  const id = field(row, "ops_puppy_id", "opsPuppyId", "sourcePuppyId", "source_puppy_id") ||
    field(row, "puppyId", "puppy_id", "id");
  const group = field(row, "ops_litter_id", "opsLitterId") || field(row, "litterId", "litter_id");
  const parentId = field(parent, "ops_litter_id", "opsLitterId") || field(parent, "litterId", "litter_id", "id");
  if ((litter && parentSlug && litter !== parentSlug) || (group && parentId && group !== parentId)) throw Error();
  return { puppy, litter: litter || parentSlug, id, group: group || parentId };
}

function exportRows(input) {
  const source = input?.tables ?? input?.payload ?? input;
  if (Array.isArray(source)) return source.map(row => ({ row }));
  if (Array.isArray(source?.puppies)) return source.puppies.map(row => ({ row }));
  if (!Array.isArray(source?.litters)) throw Error();
  return source.litters.flatMap(parent => {
    if (!Array.isArray(parent?.puppies)) throw Error();
    return parent.puppies.map(row => ({ row, parent }));
  });
}

// Evaluate each birth independently. A clock without an individual birth
// date cannot establish which side of midnight a puppy was born on.
function evidence(row, expectedDay) {
  const rank = field(row, "birth_order", "birthOrder");
  if (rank && (!/^[1-9]\d*$/.test(rank) || !order(Number(rank)))) throw Error();
  const date = field(row, "birth_date", "birthDate", "originalBirthDate", "original_birth_date", "ownerBirthDate");
  const time = field(row, "birth_time", "birthTime", "originalBirthTime", "original_birth_time");
  const at = field(row, "birth_at", "birthAt", "bornAt", "born_at", "originalBirthAt", "original_birth_at");
  const precision = field(row, "birth_precision", "birthPrecision");
  if (precision && precision !== "exact" && (time || at)) throw Error();
  const instant = at ? recordedInstant(at) : undefined;
  const day = date || instant?.date;
  if ((day && (!calendarDate(day) || day !== expectedDay)) || (instant && instant.date !== day)) throw Error();
  const clock = time ? centralTime(day, time, instant) : undefined;
  const interval = clock && instant ? {
    start: Math.max(clock.start, instant.start), end: Math.min(clock.end, instant.end)
  } : instant || clock;
  return { rank: rank ? Number(rank) : null, time: interval };
}

function compareRoster(group, expected, records, issues) {
  if (!expected || expected.length !== group.length || new Set(expected).size !== group.length ||
      group.some(p => !expected.includes(p.slug))) issues.add("website roster mismatch");
  const rows = group.map(p => {
    const sources = records.get(p.slug) || [];
    const ranks = new Set();
    const times = [];
    if (p.birthOrder != null && !order(p.birthOrder)) issues.add("invalid website rank");
    if (!sources.length) issues.add("missing export rows");
    for (const source of sources) {
      try {
        const birth = evidence(source, new Date(upcomingBirthTime(p)).toISOString().slice(0, 10));
        if (birth.rank) ranks.add(birth.rank);
        if (birth.time) times.push(birth.time);
      } catch {
        issues.add("invalid or conflicting date, time or rank");
      }
    }
    if (ranks.size > 1) issues.add("conflicting recorded ranks");
    const start = Math.max(...times.map(t => t.start));
    const end = Math.min(...times.map(t => t.end));
    if (times.length && start >= end) issues.add("conflicting birth times");
    return { puppy: p, rank: [...ranks][0], start, end, timed: times.length > 0 };
  });

  const timed = rows.filter(row => row.timed).sort((a, b) => a.start - b.start);
  if (timed.some((row, i) => i && row.start < timed[i - 1].end)) issues.add("tied or overlapping birth times");
  const allTimes = timed.length === rows.length;
  const ordered = rows.map(row => {
    const position = allTimes ? timed.indexOf(row) + 1 : null;
    if (row.rank && position && row.rank !== position) issues.add("rank disagrees with birth times");
    const rank = row.rank || position;
    if (!rank) issues.add("incomplete recorded order and times");
    if (rank && row.puppy.birthOrder != null && row.puppy.birthOrder !== rank) issues.add("website rank conflict");
    return { slug: row.puppy.slug, rank, basis: row.rank ? "recorded rank" : "recorded time",
      existing: row.puppy.birthOrder != null };
  }).sort((a, b) => a.rank - b.rank);
  if (ordered.every(row => row.rank) && ordered.some((row, i) => row.rank !== i + 1)) issues.add("duplicate or skipped rank");
  const rankedTimes = timed.filter(row => row.rank);
  if (rankedTimes.some((row, i) => i && row.rank <= rankedTimes[i - 1].rank)) issues.add("rank disagrees with birth times");
  return issues.size ? [] : ordered;
}

export function reviewBirthOrder(puppies, litters, exports, links = []) {
  const profiles = puppies.filter(publicRow).sort(compareUpcomingLitters);
  const bySlug = new Map(profiles.map(p => [p.slug, p]));
  const byId = new Map();
  const groups = new Map();
  const linkById = new Map();
  const litterKeys = new Map();
  const records = new Map();
  const issues = new Map();
  const unmatched = [];
  const unmatchedGroups = new Set();
  if (!profiles.length || profiles.length !== bySlug.size || !Array.isArray(links)) throw Error();
  for (const p of profiles) {
    if (!slug(p.slug) || !slug(p.litterSlug)) throw Error();
    if (!groups.has(p.litterSlug)) {
      groups.set(p.litterSlug, []);
      issues.set(p.litterSlug, new Set());
    }
    groups.get(p.litterSlug).push(p);
    if (present(p.sourcePuppyId)) {
      const key = String(p.sourcePuppyId);
      if (byId.has(key)) throw Error();
      byId.set(key, p);
    }
  }
  function bind(map, key, value) {
    if (map.has(key) && map.get(key) !== value) throw Error();
    map.set(key, value);
  }
  for (const link of links) {
    const { puppy, litter, id, group } = identity(link);
    const profile = bySlug.get(puppy);
    if (!id || !group || !profile || profile.litterSlug !== litter || linkById.has(id) ||
        (profile.sourcePuppyId && String(profile.sourcePuppyId) !== id)) throw Error();
    bind(byId, id, profile);
    bind(litterKeys, group, litter);
    linkById.set(id, group);
  }
  if (new Set([...linkById.keys()].map(key => byId.get(key))).size !== linkById.size) throw Error();

  const recordedGroups = new Map(linkById);
  exports.forEach((input, file) => {
    const rows = exportRows(input);
    if (!rows.length) throw Error();
    const seen = new Set();
    const seenGroups = new Map();
    const identified = rows.map(({ row, parent }) => {
      if (!object(row)) throw Error();
      const { puppy, litter, id, group } = identity(row, parent);
      const known = byId.get(id);
      const profile = puppy && litter ? bySlug.get(puppy) : known;
      if ((known && known !== profile) || (profile && puppy && puppy !== profile.slug) ||
          (profile && litter && litter !== profile.litterSlug) ||
          (id && profile?.sourcePuppyId && String(profile.sourcePuppyId) !== id) ||
          (linkById.has(id) && linkById.get(id) !== group)) throw Error();
      if (profile && id) {
        bind(byId, id, profile);
        if (group) bind(recordedGroups, id, group);
      }
      if (profile && group) {
        bind(litterKeys, group, profile.litterSlug);
        bind(seenGroups, profile.litterSlug, group);
      }
      return { profile, row, group, litter };
    });
    identified.forEach(({ profile, row, group, litter }, i) => {
      if (!profile) {
        unmatched.push({ file: file + 1, row: i + 1 });
        issues.get(litter)?.add("unmatched litter member");
        if (group) unmatchedGroups.add(group);
        if (!litter && !group) issues.forEach(set => set.add("unidentified export row"));
        return;
      }
      if (seen.has(profile.slug)) issues.get(profile.litterSlug).add("duplicate export rows");
      seen.add(profile.slug);
      if (!records.has(profile.slug)) records.set(profile.slug, []);
      records.get(profile.slug).push(row);
    });
  });

  // Another file may be the first to identify an extra sibling's litter.
  // Resolve every such group before proposing any positions.
  for (const group of unmatchedGroups) {
    issues.get(litterKeys.get(group))?.add("unmatched litter member");
  }

  const results = [];
  for (const [litter, group] of groups) {
    const problems = issues.get(litter);
    const matches = litters.filter(l => l.slug === litter);
    const expected = matches.length === 1 ? matches[0].puppySlugs : undefined;
    const existing = group.filter(p => order(p.birthOrder)).length;
    if (!group.some(p => records.has(p.slug)) && existing === group.length && !problems.size) {
      results.push({ litter, existing, count: group.length, issues: [], ordered: [], reordered: false });
      continue;
    }
    const ordered = compareRoster(group, expected, records, problems);
    const reordered = ordered.some((r, i) => r.slug !== group[i].slug || r.slug !== expected[i]);
    results.push({ litter, existing, count: group.length, issues: [...problems], ordered, reordered });
  }
  return { results, unmatched };
}
