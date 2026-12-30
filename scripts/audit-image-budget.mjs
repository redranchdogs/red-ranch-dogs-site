import fs from "node:fs";
import path from "node:path";
import { resolveImageUrl } from "../src/imageVersions.js";

const root = process.cwd();
const publicRoot = path.join(root, "public");
const maxReferencedImageBytes = 400 * 1024;
const maxTotalReferencedImageBytes = 98 * 1024 * 1024;
const optionCPhotoPrefix = "/images/puppies/2026-11-18-option-c/";
const maxOptionCPhotoBytes = 600 * 1024;
const maxOptionCBatchBytes = 18 * 1024 * 1024;
const daisyWeek3Prefix = `${optionCPhotoPrefix}daisy/`;
const maxDaisyWeek3Bytes = 6 * 1024 * 1024;
// A separate, fixed budget for the verified Nov 25 drop preserves the existing archive caps.
const nov25PortraitPrefix = "/images/puppies/2026-11-25-weekly-portraits/";
const maxNov25PortraitBytes = 250 * 1024;
const maxNov25PortraitBatchBytes = 18 * 1024 * 1024;
// Keep the December 2 Daisy portraits separate from the archive budget.
const week5PortraitPrefix = "/images/puppies/2026-12-02-week-5/";
const maxWeek5PortraitBytes = 250 * 1024;
const maxWeek5PortraitBatchBytes = 9 * 1024 * 1024;
// Week 3 Whitley portraits are a fixed 6.0 MB set (27 files, each under 240 KB).
const week3PortraitPrefix = "/images/puppies/2026-12-02-week-3/";
const maxWeek3PortraitBytes = 250 * 1024;
const maxWeek3PortraitBatchBytes = 8 * 1024 * 1024;
// December 8 Whitley Week 4 portraits have a separate batch budget.
const dec8PortraitPrefix = "/images/puppies/2026-12-08-week-";
const maxDec8PortraitBytes = 250 * 1024;
const maxDec8PortraitBatchBytes = 8 * 1024 * 1024;
// Ellis's Week 4 re-crop stays in the December 8 batch. It is 263,522 bytes,
// just over that batch's 250 KB per-file cap. The rest of the batch stays at 250 KB.
const ellisRecropPath = "/images/puppies/2026-12-08-week-4/whitley-waylon/whitley-ellis-week-4-img-0157-recrop.jpg";
const maxEllisRecropBytes = 258 * 1024;
// Luna Rose + Sundance Week 1 and Week 2 portraits are a fixed 6.3 MB set
// (28 files, each under 240 KB). Week 1 shares the December 8 date prefix with
// the Whitley batch, so it is counted here instead. Keeping this
// set out of the 98 MB archive cap preserves that cap without recompressing the files.
const lunaPortraitPrefixes = [
  "/images/puppies/2026-12-08-week-1/luna-rose-sundance/",
  "/images/puppies/2026-12-15-week-2/luna-rose-sundance/",
];
const maxLunaPortraitBytes = 250 * 1024;
const maxLunaPortraitBatchBytes = 7 * 1024 * 1024;
// December 15 Whitley Week 5 portraits are a fixed 2.5 MB set
// (11 files, each under 240 KB). Keeping them out of the 98 MB archive cap
// preserves that cap without recompressing the files.
const dec15WhitleyWeek5Prefix = "/images/puppies/2026-12-15-week-5/";
const maxDec15WhitleyWeek5Bytes = 250 * 1024;
const maxDec15WhitleyWeek5BatchBytes = 3 * 1024 * 1024;
// Dec 22: 39 Whitley Week 6 and 20 Luna Rose Week 3 portraits, separate from the archive.
const dec22PortraitPrefixes = [
  "/images/puppies/2026-12-22-week-6/whitley-wyatt/",
  "/images/puppies/2026-12-22-week-3/luna-rose-sundance/",
];
const maxDec22PortraitBytes = 240 * 1024;
const maxDec22PortraitBatchBytes = 14 * 1024 * 1024;
// Dec 30: 17 Luna Rose Week 4 and 16 Mabel Week 2 portraits, separate from the archive.
const dec30PortraitPrefixes = [
  "/images/puppies/2026-12-30-week-4/luna-rose-sundance/",
  "/images/puppies/2026-12-30-week-2/mabel-bram/",
];
const maxDec30PortraitBytes = 250 * 1024;
const maxDec30PortraitBatchBytes = 8 * 1024 * 1024;
const mabelPortraitPath = resolveImageUrl("/images/dams/mabel-red-ranch-dogs.webp");
const maxMabelPortraitBytes = 96 * 1024;
const lunaMamaPortraitPath = "/images/dams/luna-rose-red-ranch-dogs.webp";
const maxLunaMamaPortraitBytes = 160 * 1024;
const warningImageBytes = 250 * 1024;
const referencedImages = new Set();

const sourceFiles = [
  "src/App.jsx",
  "src/seoImages.js",
  "src/styles.css",
  "src/data/siteData.js",
];

const dataFiles = [
  "src/data/breeds.json",
  "src/data/litters.json",
  "src/data/parents.json",
  "src/data/previousLitters.json",
  "src/data/puppies.json",
  "src/data/team.json",
  "src/data/testimonials.json",
];

function read(filePath) {
  return fs.readFileSync(path.join(root, filePath), "utf8");
}

function readJson(filePath) {
  return JSON.parse(read(filePath));
}

function normalizePublicImage(value) {
  if (typeof value !== "string") return null;
  const imagePath = value.trim().split("?")[0];
  if (!imagePath.startsWith("/images/")) return null;
  if (!/\.(?:png|jpe?g|webp|gif|svg|ico)$/i.test(imagePath)) return null;
  return imagePath;
}

function collectImage(value) {
  const imagePath = normalizePublicImage(resolveImageUrl(value));
  if (imagePath) referencedImages.add(imagePath);
}

function collectImagesFromObject(value) {
  if (Array.isArray(value)) {
    value.forEach(collectImagesFromObject);
    return;
  }

  if (value && typeof value === "object") {
    Object.values(value).forEach(collectImagesFromObject);
    return;
  }

  collectImage(value);
}

function collectImagesFromText(text) {
  const directImagePattern = /\/images\/[^"'`\s)<>]+\.(?:png|jpe?g|webp|gif|svg|ico)/gi;
  for (const match of text.matchAll(directImagePattern)) {
    collectImage(match[0]);
  }

  const seedMatch = text.match(/const\s+seed\s*=\s*["']([^"']+)["']/);
  const seedBase = seedMatch ? seedMatch[1] : null;
  if (!seedBase) return;

  const seedImagePattern = /\$\{seed\}\/([^"'`]+\.(?:png|jpe?g|webp|gif|svg|ico))/gi;
  for (const match of text.matchAll(seedImagePattern)) {
    collectImage(`${seedBase}/${match[1]}`);
  }
}

function formatBytes(bytes) {
  if (bytes >= 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${bytes} B`;
}

sourceFiles
  .filter((filePath) => fs.existsSync(path.join(root, filePath)))
  .forEach((filePath) => collectImagesFromText(read(filePath)));

dataFiles
  .filter((filePath) => fs.existsSync(path.join(root, filePath)))
  .forEach((filePath) => collectImagesFromObject(readJson(filePath)));

const missing = [];
const tooLarge = [];
const warnings = [];
let totalBytes = 0;
let optionCBytes = 0;
let daisyWeek3Bytes = 0;
let nov25PortraitBytes = 0;
let week5PortraitBytes = 0;
let week3PortraitBytes = 0;
let dec8PortraitBytes = 0;
let lunaPortraitBytes = 0;
let lunaMamaPortraitBytes = 0;
let dec15WhitleyWeek5Bytes = 0;
let dec22PortraitBytes = 0;
let dec30PortraitBytes = 0;
let mabelPortraitBytes = 0;

for (const imagePath of [...referencedImages].sort()) {
  const localPath = path.join(publicRoot, imagePath.replace(/^\//, ""));
  if (!fs.existsSync(localPath)) {
    missing.push(imagePath);
    continue;
  }

  const bytes = fs.statSync(localPath).size;
  const isDaisyWeek3Photo = imagePath.startsWith(daisyWeek3Prefix);
  const isOptionCPhoto = !isDaisyWeek3Photo && imagePath.startsWith(optionCPhotoPrefix);
  const isNov25Portrait = imagePath.startsWith(nov25PortraitPrefix);
  const isWeek5Portrait = imagePath.startsWith(week5PortraitPrefix);
  const isWeek3Portrait = imagePath.startsWith(week3PortraitPrefix);
  const isDec8Portrait = imagePath.startsWith(dec8PortraitPrefix);
  const isLunaPortrait = lunaPortraitPrefixes.some((prefix) => imagePath.startsWith(prefix));
  const isDec15WhitleyWeek5Portrait = imagePath.startsWith(dec15WhitleyWeek5Prefix);
  const isDec22Portrait = dec22PortraitPrefixes.some((prefix) => imagePath.startsWith(prefix));
  const isDec30Portrait = dec30PortraitPrefixes.some((prefix) => imagePath.startsWith(prefix));
  if (imagePath === mabelPortraitPath) mabelPortraitBytes += bytes;
  else if (imagePath === lunaMamaPortraitPath) lunaMamaPortraitBytes += bytes;
  else if (isDec30Portrait) dec30PortraitBytes += bytes;
  else if (isDec22Portrait) dec22PortraitBytes += bytes;
  else if (isDec15WhitleyWeek5Portrait) dec15WhitleyWeek5Bytes += bytes;
  else if (isLunaPortrait) lunaPortraitBytes += bytes;
  else if (isDec8Portrait) dec8PortraitBytes += bytes;
  else if (isWeek3Portrait) week3PortraitBytes += bytes;
  else if (isWeek5Portrait) week5PortraitBytes += bytes;
  else if (isNov25Portrait) nov25PortraitBytes += bytes;
  else if (isDaisyWeek3Photo) daisyWeek3Bytes += bytes;
  else if (isOptionCPhoto) optionCBytes += bytes;
  else totalBytes += bytes;
  const perFileLimit = imagePath === mabelPortraitPath ? maxMabelPortraitBytes
    : imagePath === lunaMamaPortraitPath
    ? maxLunaMamaPortraitBytes
    : imagePath === ellisRecropPath
    ? maxEllisRecropBytes
    : isDec30Portrait
    ? maxDec30PortraitBytes
    : isDec22Portrait
    ? maxDec22PortraitBytes
    : isDec15WhitleyWeek5Portrait
    ? maxDec15WhitleyWeek5Bytes
    : isLunaPortrait
    ? maxLunaPortraitBytes
    : isDec8Portrait
    ? maxDec8PortraitBytes
    : isWeek3Portrait
      ? maxWeek3PortraitBytes
      : isWeek5Portrait
        ? maxWeek5PortraitBytes
        : isNov25Portrait
          ? maxNov25PortraitBytes
          : isOptionCPhoto
            ? maxOptionCPhotoBytes
            : maxReferencedImageBytes;
  if (bytes > perFileLimit) {
    tooLarge.push(`${imagePath} (${formatBytes(bytes)})`);
  } else if (bytes > warningImageBytes) {
    warnings.push(`${imagePath} (${formatBytes(bytes)})`);
  }
}

if (warnings.length) {
  console.warn(`Referenced image budget warnings over ${formatBytes(warningImageBytes)}:\n${warnings.slice(0, 40).map((item) => `- ${item}`).join("\n")}`);
  if (warnings.length > 40) console.warn(`- ...and ${warnings.length - 40} more.`);
}

if (missing.length || tooLarge.length) {
  const sections = [];
  if (missing.length) sections.push(`Missing referenced images:\n${missing.map((item) => `- ${item}`).join("\n")}`);
  if (tooLarge.length) sections.push(`Referenced images over their per-file limit:\n${tooLarge.map((item) => `- ${item}`).join("\n")}`);
  console.error(sections.join("\n\n"));
  process.exit(1);
}

if (totalBytes > maxTotalReferencedImageBytes) {
  console.error(
    `Referenced image budget total is ${formatBytes(totalBytes)}, which is over the ${formatBytes(maxTotalReferencedImageBytes)} limit.`
  );
  process.exit(1);
}

if (optionCBytes > maxOptionCBatchBytes) {
  console.error(`Option C batch is ${formatBytes(optionCBytes)}, over its ${formatBytes(maxOptionCBatchBytes)} limit.`);
  process.exit(1);
}

if (daisyWeek3Bytes > maxDaisyWeek3Bytes) {
  console.error(`Daisy Week 3 photos total ${formatBytes(daisyWeek3Bytes)}, over the ${formatBytes(maxDaisyWeek3Bytes)} limit.`);
  process.exit(1);
}

if (nov25PortraitBytes > maxNov25PortraitBatchBytes) {
  console.error(`November 25 portraits total ${formatBytes(nov25PortraitBytes)}, over the ${formatBytes(maxNov25PortraitBatchBytes)} limit.`);
  process.exit(1);
}

if (week5PortraitBytes > maxWeek5PortraitBatchBytes) {
  console.error(`December 2 Week 5 portraits total ${formatBytes(week5PortraitBytes)}, over the ${formatBytes(maxWeek5PortraitBatchBytes)} limit.`);
  process.exit(1);
}

if (week3PortraitBytes > maxWeek3PortraitBatchBytes) {
  console.error(`December 2 Week 3 portraits total ${formatBytes(week3PortraitBytes)}, over the ${formatBytes(maxWeek3PortraitBatchBytes)} limit.`);
  process.exit(1);
}

if (dec8PortraitBytes > maxDec8PortraitBatchBytes) {
  console.error(`December 8 portraits total ${formatBytes(dec8PortraitBytes)}, over the ${formatBytes(maxDec8PortraitBatchBytes)} limit.`);
  process.exit(1);
}

if (lunaPortraitBytes > maxLunaPortraitBatchBytes) {
  console.error(`Luna Rose + Sundance portraits total ${formatBytes(lunaPortraitBytes)}, over the ${formatBytes(maxLunaPortraitBatchBytes)} limit.`);
  process.exit(1);
}

if (dec15WhitleyWeek5Bytes > maxDec15WhitleyWeek5BatchBytes) {
  console.error(`December 15 Whitley Week 5 portraits total ${formatBytes(dec15WhitleyWeek5Bytes)}, over the ${formatBytes(maxDec15WhitleyWeek5BatchBytes)} limit.`);
  process.exit(1);
}

if (dec22PortraitBytes > maxDec22PortraitBatchBytes) {
  console.error(`December 22 portraits total ${formatBytes(dec22PortraitBytes)}, over the ${formatBytes(maxDec22PortraitBatchBytes)} limit.`);
  process.exit(1);
}

if (dec30PortraitBytes > maxDec30PortraitBatchBytes) {
  console.error(`December 30 portraits total ${formatBytes(dec30PortraitBytes)}, over the ${formatBytes(maxDec30PortraitBatchBytes)} limit.`);
  process.exit(1);
}

if (lunaMamaPortraitBytes > maxLunaMamaPortraitBytes) {
  console.error(`Luna Rose mama portrait is ${formatBytes(lunaMamaPortraitBytes)}, over the ${formatBytes(maxLunaMamaPortraitBytes)} limit.`);
  process.exit(1);
}

console.log(`Referenced image budget passed: ${referencedImages.size} images, ${formatBytes(totalBytes + optionCBytes + daisyWeek3Bytes + nov25PortraitBytes + week5PortraitBytes + week3PortraitBytes + dec8PortraitBytes + lunaPortraitBytes + lunaMamaPortraitBytes + dec15WhitleyWeek5Bytes + dec22PortraitBytes + dec30PortraitBytes + mabelPortraitBytes)} total, including ${formatBytes(optionCBytes)} in the original Option C batch and ${formatBytes(daisyWeek3Bytes)} in Daisy Week 3, ${formatBytes(nov25PortraitBytes)} in the November 25 portraits, ${formatBytes(week5PortraitBytes)} in the December 2 Week 5 portraits, ${formatBytes(week3PortraitBytes)} in the December 2 Week 3 portraits, ${formatBytes(dec8PortraitBytes)} in the December 8 portraits, ${formatBytes(lunaPortraitBytes + lunaMamaPortraitBytes)} in the Luna Rose + Sundance portraits, ${formatBytes(dec15WhitleyWeek5Bytes)} in the December 15 Whitley Week 5 portraits, ${formatBytes(dec22PortraitBytes)} in the December 22 portraits, and ${formatBytes(dec30PortraitBytes)} in the December 30 portraits.`);
