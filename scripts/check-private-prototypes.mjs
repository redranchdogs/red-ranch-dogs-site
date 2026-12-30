// Run after the public build. Keep the actual review files outside the checkout.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const privateMarker = /waitlist[-_]prototype|rrd-local-review-only/i;
const textAsset = /\.(?:html?|css|[cm]?js|json|map|xml|txt|svg|webmanifest)$/i;

function checkFile(file) {
  assert(!privateMarker.test(file), "Private review filename found in public output");
  if (textAsset.test(file)) {
    assert(!privateMarker.test(fs.readFileSync(file, "utf8")), `Private review reference in ${file}`);
  }
}

for (const file of ["src/data/navigation.js", "vercel.json", "public/sitemap.xml"]) checkFile(file);
const files = fs.readdirSync("dist", { recursive: true, withFileTypes: true });
const pages = files.filter(file => file.isFile() && file.name.endsWith(".html"));
assert(pages.length > 1 && fs.existsSync("dist/sitemap.xml"), "Run the full website build first");
for (const file of files) {
  if (file.isFile()) checkFile(path.join(file.parentPath, file.name));
}
console.log(`Private review check passed across ${pages.length} HTML files, public assets, navigation and sitemap.`);
