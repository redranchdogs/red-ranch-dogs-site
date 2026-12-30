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

async function variantsFor(sources, emit) {
  await mkdir(cache, { recursive: true });
  const variants = {};
  const queue = [...sources];
  // Bound decoded images in memory on smaller build workers.
  async function worker() {
    while (queue.length) {
      const [src, widths] = queue.shift();
      variants[src] = await generate(src, widths, emit);
    }
  }
  await Promise.all(Array.from({ length: 4 }, worker));
  return Object.fromEntries([...sources.keys()].map(src => [src, variants[src]]));
}

const records = async (name) => JSON.parse(await readFile(`src/data/${name}.json`, "utf8")).filter(publicRecord);

// The listing and litter pages only need week labels and enough information
// to caption the litter gallery. Keep the history in one asset per profile.
async function splitPuppyPhotos(profiles, emit) {
  const litters = resolveImageReferences(await records("litters"));
  const litterPhotos = new Set(litters.flatMap(litter => litter.weeklyUpdateGallery || []));
  const coverPhotos = new Set(profiles.map(puppy => puppy.mainPhoto || puppy.image));
  const thumbnails = new Map();
  const galleries = profiles.map(({ weeklyPhotos = [], photos = [] }) => {
    const weeks = weeklyPhotos.map(({ week, photos = [] }) => ({ week, photos }));
    const weekly = new Set(weeks.flatMap(group => group.photos));
    const extras = photos.filter(photo => photo && !weekly.has(photo));
    const sources = [...weekly, ...extras];
    for (const src of sources) {
      if (src.startsWith("/images/") && !coverPhotos.has(src)) thumbnails.set(src, [560]);
    }
    return { weeks, extras, sources };
  });
  const variants = await variantsFor(thumbnails, emit);
  return profiles.map((profile, i) => {
    const { weeks, extras, sources } = galleries[i];
    if (!weeks.length && !extras.length) return profile;
    const photos = Object.fromEntries(sources.filter(src => variants[src]).map(src => [src, variants[src]]));
    const source = JSON.stringify({ slug: profile.slug, weeks, extras, photos });
    const digest = createHash("sha256").update(source).digest("hex").slice(0, 16);
    const fileName = `assets/galleries/${digest}.json`;
    emit({ type: "asset", fileName, source });
    return {
      ...profile,
      weeklyPhotos: weeks.map(({ week }) => ({ week })),
      photos: sources.filter(src => litterPhotos.has(src)),
      galleryUrl: "/" + fileName
    };
  });
}

export function buildPhotos() {
  const variantsId = "virtual:photo-variants";
  const puppyFile = path.resolve("src/data/puppies.json");
  const photoFiles = new Set(["puppies", "litters", "parents", "previousLitters"]
    .map(name => path.resolve("src/data", name + ".json")));
  let building = false;
  return {
    name: "website-photos",
    enforce: "pre",
    async transform(code, id) {
      const file = id.split("?")[0];
      if (!photoFiles.has(file)) return;
      // Resolve aliases once here instead of cloning the entire catalog on
      // the main thread at the start of every visit. Dev keeps full galleries.
      const records = resolveImageReferences(JSON.parse(code));
      const data = building && file === puppyFile
        ? await splitPuppyPhotos(records.filter(publicRecord), asset => this.emitFile(asset))
        : records;
      return { code: JSON.stringify(data), map: null };
    },
    configResolved(config) { building = config.command === "build"; },
    resolveId(id) { if (id === variantsId) return "\0" + id; },
    async load(id) {
      if (id !== "\0" + variantsId) return;
      if (!building) return "export default {};";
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
      // Two device pixels per CSS pixel at the directory's 132px portrait cap.
      for (const parent of parents) add(parent.mainPhoto, parent.role === "stud"
        ? [200, 264, 400, 520, 800] : [200, 400, 520, 800]);
      for (const puppy of puppies) add(puppy.mainPhoto || puppy.image, [400, 600, 800]);

      const manifest = await variantsFor(sources, asset => this.emitFile(asset));
      const breedImages = Object.fromEntries(breeds.map(breed => [breed.route, breed.image]));
      this.emitFile({ type: "asset", fileName: ".vite/photos.json", source: JSON.stringify({ manifest, breedImages }) });
      return `export default ${JSON.stringify(manifest)};`;
    }
  };
}
