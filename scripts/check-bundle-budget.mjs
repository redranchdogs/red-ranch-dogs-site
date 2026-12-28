import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const assetsDir = path.join(root, "dist", "assets");
const maxJsAssetBytes = Number(process.env.BUNDLE_MAX_JS_ASSET_BYTES || 540 * 1024);
const maxCssAssetBytes = Number(process.env.BUNDLE_MAX_CSS_ASSET_BYTES || 220 * 1024);

function formatKb(bytes) {
  return `${(bytes / 1024).toFixed(1)} KB`;
}

if (!fs.existsSync(assetsDir)) {
  console.error("Bundle budget check requires dist/assets. Run npm run build first.");
  process.exit(1);
}

const assets = fs.readdirSync(assetsDir)
  .filter((fileName) => /\.(js|css)$/.test(fileName))
  .map((fileName) => {
    const filePath = path.join(assetsDir, fileName);
    return {
      bytes: fs.statSync(filePath).size,
      fileName
    };
  })
  .sort((first, second) => second.bytes - first.bytes);

const oversized = assets.filter((asset) => {
  if (asset.fileName.endsWith(".js")) return asset.bytes > maxJsAssetBytes;
  if (asset.fileName.endsWith(".css")) return asset.bytes > maxCssAssetBytes;
  return false;
});

console.log("Bundle budget:");
assets.forEach((asset) => {
  console.log(`- ${asset.fileName}: ${formatKb(asset.bytes)}`);
});

// Count the entry, its modulepreloads and styles together so route splits
// keep deferred work off the initial page.
const html = fs.readFileSync(path.join(root, "dist/index.html"), "utf8");
const initial = new Set([...html.matchAll(/(?:href|src)="\/assets\/([^"]+\.(?:js|css))"/g)].map(match => match[1]));
for (const [type, limit] of [["js", 720 * 1024], ["css", 175 * 1024]]) {
  const names = [...initial].filter(name => name.endsWith(`.${type}`));
  if (!names.length) throw new Error(`No initial ${type} assets found`);
  const size = names.reduce((sum, name) => sum + fs.statSync(path.join(assetsDir, name)).size, 0);
  console.log(`Initial ${type}: ${formatKb(size)} (limit ${formatKb(limit)})`);
  if (size > limit) {
    console.error(`Initial ${type} exceeds the page budget by ${formatKb(size - limit)}.`);
    process.exitCode = 1;
  }
}

if (oversized.length) {
  console.error("\nBundle budget failed:");
  oversized.forEach((asset) => {
    const limit = asset.fileName.endsWith(".js") ? maxJsAssetBytes : maxCssAssetBytes;
    console.error(`- ${asset.fileName} is ${formatKb(asset.bytes)}, over ${formatKb(limit)}.`);
  });
  process.exit(1);
}

if (!process.exitCode) console.log("Bundle budget passed.");
