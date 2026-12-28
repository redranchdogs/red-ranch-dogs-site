import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { brand } from "../src/data/brand.js";
import { breeds } from "../src/data/siteData.js";
import { homeHeroImage } from "../src/seoImages.js";
import { resolveImageReferences, resolveImageUrl } from "../src/imageVersions.js";
import { litterCardPhoto } from "../src/litterCardAvailability.js";

const publicRecord = (item) => !["hidden", "private"].includes(String(item.visibility).trim().toLowerCase());
const cache = path.resolve("node_modules/.cache/website-photos");
const root = path.resolve("public/images");

// No crops or changes to the originals. Key cached conversions on both the
// resolved source bytes and the encoder settings, including the libvips build.
async function generate(src, widths, emit) {
  const file = path.resolve("public", "." + src);
  if (!file.startsWith(root + path.sep)) throw new Error("Expected a local public image");
  const input = await readFile(file);
  const { autoOrient: { width, height } } = await sharp(input).metadata();
  const generated = [];
  const isHero = src === homeHeroImage.src || src === homeHeroImage.mobileSrc;
  const format = isHero ? "avif" : "webp";
  const options = isHero ? { quality: 59, effort: 5 } : { quality: 84, effort: 3 };
  const key = createHash("sha256").update(input).update(JSON.stringify([format, options, sharp.versions])).digest("hex").slice(0, 16);
  for (const pixels of widths) {
    if (pixels > width) continue;
    const name = `${key}-${pixels}.${format}`;
    const cached = path.join(cache, name);
    let bytes;
    try {
      bytes = await readFile(cached);
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
      bytes = await sharp(input).autoOrient().resize(pixels)[format](options).toBuffer();
      await writeFile(cached, bytes);
    }
    if (bytes.length >= input.length && !isHero) continue;
    const fileName = "assets/photos/" + name;
    emit({ type: "asset", fileName, source: bytes });
    generated.push(pixels);
  }
  return { width, height, key, widths: generated, ...(isHero ? { format } : {}) };
}

export function buildPhotos() {
  const variantsId = "virtual:photo-variants";
  let building = false;
  return {
    name: "website-photos",
    configResolved(config) { building = config.command === "build"; },
    resolveId(id) { if (id === variantsId) return "\0" + id; },
    async load(id) {
      if (id !== "\0" + variantsId) return;
      if (!building) return "export default {};";
      const records = async (name) => JSON.parse(await readFile(`src/data/${name}.json`, "utf8")).filter(publicRecord);
      const puppies = resolveImageReferences(await records("puppies"));
      const parents = await records("parents");
      const litters = await records("litters");
      const sources = new Map();
      function add(src, widths) {
        if (src?.startsWith("/images/")) sources.set(resolveImageUrl(src), widths);
      }
      add(brand.logo, [180, 360, 540]);
      add(homeHeroImage.src, [600, 1080, 1365]);
      add(homeHeroImage.mobileSrc, [480, 760, 900]);
      add("/images/home/red-ranch-dogs-home-lifestyle-puppies.jpg", [480, 800]);
      for (const breed of breeds) add(breed.image, [400, 600, 800, 1080]);
      for (const litter of litters) add(litterCardPhoto(litter), [480, 800]);
      for (const parent of parents) add(parent.mainPhoto, [200, 400, 520, 800]);
      for (const puppy of puppies) add(puppy.mainPhoto || puppy.image, [400, 600, 800]);

      await mkdir(cache, { recursive: true });
      const variants = {};
      const queue = [...sources];
      // Bound decoded images in memory on smaller build workers.
      async function worker() {
        while (queue.length) {
          const [src, widths] = queue.shift();
          variants[src] = await generate(src, widths, asset => this.emitFile(asset));
        }
      }
      await Promise.all(Array.from({ length: 4 }, () => worker.call(this)));
      const manifest = Object.fromEntries([...sources.keys()].map(src => [src, variants[src]]));
      const breedImages = Object.fromEntries(breeds.map(breed => [breed.route, breed.image]));
      this.emitFile({ type: "asset", fileName: ".vite/photos.json", source: JSON.stringify({ manifest, breedImages }) });
      return `export default ${JSON.stringify(manifest)};`;
    }
  };
}
