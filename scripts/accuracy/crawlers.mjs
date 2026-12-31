import { checkStatusCopy, litterPath, puppyPath, same } from "./catalog.mjs";
import { policyFindings } from "./copy.mjs";

export function inspectCrawlers(model, summaries, report) {
  for (const [file, source] of Object.entries(summaries)) {
    policyFindings(source, ["stud", "waitlist", "travel"]).forEach(reason => report(file, reason));
  }
  const expected = {
    "Current Litters": model.litters.filter(l => l.stage === "current"),
    "Available Puppies": model.available,
    "Upcoming Litters": model.litters.filter(l => l.stage === "upcoming"),
    "Previous Litters": model.litters.filter(l => l.stage === "previous")
  };
  const compact = summaries["llms.txt"].split("\n");
  for (const [label, title] of [["Available puppy records", "Available Puppies"], ["Current litters", "Current Litters"],
    ["Upcoming or planned litters", "Upcoming Litters"]]) {
    const prefix = "- " + label + ": ";
    if (!same(compact.filter(line => line.startsWith(prefix)), [prefix + expected[title].length])) {
      report("llms.txt", label + " count is stale or missing.");
    }
  }

  const sections = summaries["llms-full.txt"].split(/^## /m);
  for (const [title, records] of Object.entries(expected)) {
    const parts = sections.filter(section => section.startsWith(title + "\n"));
    const lines = (parts[0] || "").trim().split("\n").slice(1).filter(Boolean);
    const isPuppy = title === "Available Puppies";
    const paths = records.map(isPuppy ? puppyPath : litterPath);
    const listed = lines.map(line => line.match(/https:\/\/www\.redranchdogs\.com(\/(?:puppies|litters)\/[a-z0-9-]+)\./)?.[1]);
    if (parts.length !== 1 || !(paths.length ? same(listed, paths) : same(lines, ["- None currently listed."]))) {
      report("llms-full.txt", title + " membership or birth order is stale.");
      continue;
    }
    records.forEach((record, i) => {
      const issue = reason => report("llms-full.txt " + title + " row " + (i + 1), reason);
      const line = lines[i];
      const facts = isPuppy ? ["Litter: " + model.bySlug.get(record.litterSlug)?.name] :
        record.stage === "previous" ? ["Born: " + record.birthDate] :
          ["Status: " + record.status, record.stage === "current" ? "Birth: " + record.birthDate :
            "Timing: " + (record.expectedTiming || record.birthDate)];
      if (!line.startsWith("- " + record.name + ": ") || facts.some(fact => !line.includes(". " + fact + "."))) {
        issue("Name, litter, status or timing differs from the public record.");
      }
      if (/\$\s*\d/.test(line)) issue("Unexpected dollar amount in the listing summary.");
      if (isPuppy || record.roster.length || record.stage === "previous") {
        checkStatusCopy(line, isPuppy ? [record] : record.roster, issue);
      }
    });
  }
}

// The sitemap is an index, not a listing. Check presence and uniqueness here.
// Chronological order is checked in actual lists and their search summaries.
export function sitemapRoutes(source, model, report) {
  const locations = [...source.matchAll(/<loc>(.*?)<\/loc>/g)].map(m => m[1]);
  const routes = locations.filter(url => /^https:\/\/www\.redranchdogs\.com\/[a-z0-9/-]*$/.test(url))
    .map(url => new URL(url).pathname);
  const indexed = new Set(routes);
  const required = new Set([...model.puppies.map(puppyPath), ...model.litters.map(litterPath), ...model.archive.map(a => a.href)]);
  if (!locations.length || locations.length !== indexed.size) report("sitemap.xml", "Missing, duplicate or invalid public route.");
  for (const path of required) {
    if (!indexed.has(path)) report(path, "Public profile or archive is missing from sitemap.xml.");
  }
  return routes;
}
