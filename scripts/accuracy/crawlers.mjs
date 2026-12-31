import { litterPath, puppyPath, same } from "./catalog.mjs";
import { policyFindings } from "./copy.mjs";

export function inspectCrawlers(model, summaries, report) {
  for (const [file, source] of Object.entries(summaries)) {
    policyFindings(source, ["stud", "waitlist", "travel"]).forEach(reason => report(file, reason));
  }
  const sections = summaries["llms-full.txt"].split(/^## /m);
  const expected = {
    "Current Litters": model.litters.filter(l => l.stage === "current").map(litterPath),
    "Available Puppies": model.available.map(puppyPath),
    "Upcoming Litters": model.litters.filter(l => l.stage === "upcoming").map(litterPath),
    "Previous Litters": model.litters.filter(l => l.stage === "previous").map(litterPath)
  };
  for (const [title, paths] of Object.entries(expected)) {
    const parts = sections.filter(section => section.startsWith(title + "\n"));
    const listed = [...(parts[0] || "").matchAll(/https:\/\/www\.redranchdogs\.com(\/(?:puppies|litters)\/[a-z0-9-]+)/g)].map(match => match[1]);
    if (parts.length !== 1 || !same(listed, paths)) report("llms-full.txt", title + " membership or birth order is stale.");
  }
}
