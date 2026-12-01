import { createHash } from "node:crypto";
import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { breeds } from "../src/data/siteData.js";
import { resolveImageUrl } from "../src/imageVersions.js";

const publicId = "virtual:responsive-images";
const resolvedId = `\0${publicId}`;
const assetPrefix = "assets/ranch-photo-";
const recordFiles = ["src/data/puppies.json", "src/data/parents.json", "src/data/litters.json"];
const homePhotos = [
  ...breeds.map((breed) => breed.image),
  "/images/home/red-ranch-dogs-home-lifestyle-puppies.jpg",
  "/images/home/red-ranch-dogs-mobile-testimony-banner.jpg"
];

async function photoSources(root) {
  const normalize = (value) => String(value || "").trim().toLowerCase();
  const [puppies, parents, litters] = await Promise.all(recordFiles.map(async (file) => {
    const records = JSON.parse(await readFile(path.join(root, file), "utf8"));
    return records.filter((record) => !["hidden", "private"].includes(normalize(record.visibility)));
  }));
  const currentLitters = new Set(litters.filter((litter) => normalize(litter.status).includes("current")).map((litter) => litter.slug));
  const activeParents = new Set(litters.filter((litter) => !normalize(litter.status).includes("previous"))
    .flatMap((litter) => [litter.mamaSlug, litter.studSlug]));
  const puppyPhotos = puppies.filter((puppy) => currentLitters.has(puppy.litterSlug) || normalize(puppy.status) === "available");
  const parentPhotos = parents.filter((parent) => activeParents.has(parent.slug));
  const profilePhotos = [...puppyPhotos, ...parentPhotos].map((record) => record.mainPhoto || record.image);
  return [...new Set([...homePhotos, ...profilePhotos].map(resolveImageUrl))]
    .filter((src) => /^\/images\/.+\.(?:jpe?g|png|webp)$/i.test(src || ""));
}

async function optimizePhoto(root, src, assets) {
  const file = path.join(root, "public", src);
  const image = sharp(file);
  const { autoOrient: { width, height } } = await image.metadata();
  const originalBytes = (await stat(file)).size;
  const widths = [360, 680].filter((candidate) => candidate < width * 0.9);
  widths.push(width);
  const candidates = [];

  for (const candidate of widths) {
    if (candidate === width && src.endsWith(".webp")) {
      candidates.push(`${src} ${width}w`);
      continue;
    }
    const output = await image.clone().autoOrient().resize({ width: candidate })
      .webp({ quality: 84, effort: 3 }).toBuffer();
    if (output.length >= originalBytes) {
      if (candidate === width) candidates.push(`${src} ${width}w`);
      continue;
    }

    const digest = createHash("sha256").update(output).digest("hex").slice(0, 16);
    const asset = `${assetPrefix}${digest}.webp`;
    assets.set(asset, output);
    candidates.push(`/${asset} ${candidate}w`);
  }

  return { width, height, srcSet: candidates.some((item) => item.startsWith(`/${assetPrefix}`)) ? candidates.join(", ") : undefined };
}

async function preparePhotos(root) {
  const sources = await photoSources(root);
  const manifest = {};
  const assets = new Map();
  // Bound parallel image work so the build does not monopolize the machine.
  for (let offset = 0; offset < sources.length; offset += 4) {
    await Promise.all(sources.slice(offset, offset + 4).map(async (src) => {
      manifest[src] = await optimizePhoto(root, src, assets);
    }));
  }
  return { manifest: Object.fromEntries(sources.map((src) => [src, manifest[src]])), assets };
}

export function responsiveImageAssets() {
  let config;
  return {
    name: "responsive-image-assets",
    configResolved(resolved) { config = resolved; },
    resolveId(source) { if (source === publicId) return resolvedId; },
    async load(id) {
      if (id !== resolvedId) return;
      // Local source development serves originals immediately. Built previews
      // and production serve the same generated responsive files.
      if (config.command !== "build") return "export default {};";
      const { manifest, assets } = await preparePhotos(config.root);
      for (const file of [...recordFiles, "src/imageVersions.js", "src/data/siteData.js"]) this.addWatchFile(path.join(config.root, file));
      for (const src of Object.keys(manifest)) this.addWatchFile(path.join(config.root, "public", src));
      for (const [fileName, source] of assets) this.emitFile({ type: "asset", fileName, source });
      return `export default ${JSON.stringify(manifest)};`;
    }
  };
}
