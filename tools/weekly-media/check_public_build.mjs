// Run after the website build. Never open a private review or print a suspect filename.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const privateMedia = /weekly[-_ ](?:puppy[-_ ])?media|private-clips|drive-folder-index\.json|needs-a-person\.json|youtube-drafts\.json|0[123]-(?:youtube|drive|cards)\.json|choices\.json|approval\.json|review\/manifest\.json|\/outputs\/private\/|Approve selections|Prepare local files/i;
const text = /\.(?:[cm]?js|html?|css|map|json|webmanifest|txt|svg|xml)$/i;
// Existing litter data uses this public label. Still scan the rest of the
// hint, every other field and all filenames for private review markers.
const publicHintPrefix = /"photoFolderHint":"Website Hub \/ Weekly Media Drops \/ (?:Current|Previous) Litters \/ /g;
const files = fs.readdirSync("dist", { recursive: true, withFileTypes: true });
assert(fs.existsSync("dist/index.html") && fs.existsSync("dist/sitemap.xml"), "Build the site first");
let pages = 0;
for (const entry of files) {
  const file = path.join(entry.parentPath, entry.name);
  assert(!entry.isSymbolicLink(), "Unexpected link in public build");
  assert(!privateMedia.test(file), "Private media path in public build");
  if (!entry.isFile() || !text.test(file)) continue;
  if (file.endsWith(".html")) pages++;
  const contents = fs.readFileSync(file, "utf8").replace(publicHintPrefix, "");
  assert(!privateMedia.test(contents), "Private media reference in public build");
}
assert(pages > 1, "Run the full site build first");
console.log(`No weekly review paths or references in ${pages} built pages and their public assets.`);
