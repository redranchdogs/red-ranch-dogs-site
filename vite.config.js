import { defineConfig } from "vite";
import { createHash } from "node:crypto";
import { fileURLToPath, URL } from "node:url";
import { readFileSync, statSync } from "node:fs";
import sharp from "sharp";
import retiredLitterMedia, { retiredLitterMediaPath } from "./api/retired-litter-media.js";
import { resolveImageUrl } from "./src/imageVersions.js";
import { litterCardPhoto } from "./src/litterCardAvailability.js";
import { isPublicArchiveRecord, isPublicProfileRecord } from "./src/publicProfileLinks.js";
import { previewRouting } from "./scripts/preview-routing.mjs";

async function availabilityWebpVariants(file, width) {
  const maxWidth = Math.min(width, 1024);
  const widths = maxWidth > 512 ? [512, maxWidth] : [maxWidth];
  const originalBytes = statSync(file).size;
  const variants = await Promise.all(widths.map(async (targetWidth) => ({
    width: targetWidth,
    source: await sharp(file).autoOrient().resize(targetWidth).webp({ quality: 80 }).toBuffer()
  })));
  return variants.filter(({ source }) => source.length < originalBytes);
}

// Read photo headers in Vite so the listing pages can reserve each image's actual space.
function listingPhotoSizes() {
  const dataFile = (name) => fileURLToPath(new URL(`./src/data/${name}.json`, import.meta.url));
  const puppyFile = dataFile("puppies");
  const imageRoot = new URL("./public/images/", import.meta.url);
  const sources = new Map([
    [puppyFile, (record) => record.mainPhoto || record.image],
    [dataFile("litters"), litterCardPhoto],
    [dataFile("parents"), (record) => record.mainPhoto]
  ]);
  let building = false;
  const emitted = new Set();

  return {
    name: "listing-photo-sizes",
    enforce: "pre",
    configResolved(config) { building = config.command === "build"; },
    buildStart() { emitted.clear(); },
    async transform(code, id) {
      const dataPath = id.split("?")[0];
      const photoFor = sources.get(dataPath);
      if (!photoFor) return;

      const records = await Promise.all(JSON.parse(code).map(async (record) => {
        if (["hidden", "private"].includes(String(record.visibility || "public").trim().toLowerCase())) return record;
        const photo = resolveImageUrl(photoFor(record));
        if (typeof photo !== "string" || !photo.startsWith("/images/")) return record;
        const image = new URL(photo.slice("/images/".length), imageRoot);
        if (!image.href.startsWith(imageRoot.href)) return record;

        const file = fileURLToPath(image);
        this.addWatchFile(file);
        const metadata = await sharp(file).metadata().catch(() => null);
        // The existing image fallback handles assets with no readable size.
        if (!metadata?.autoOrient) return record;
        const { format, pages, autoOrient: { width, height } } = metadata;
        const sizedRecord = { ...record, listingPhotoSize: { width, height } };
        if (!building || dataPath !== puppyFile || String(record.status).trim().toLowerCase() !== "available"
          || !["jpeg", "png"].includes(format) || pages > 1) return sizedRecord;

        const variants = await availabilityWebpVariants(file, width).catch(() => []);
        if (!variants.length) return sizedRecord;
        const listingPhotoWebp = variants.map(({ source, width }) => {
          const hash = createHash("sha256").update(source).digest("hex").slice(0, 16);
          const fileName = `assets/availability-${hash}.webp`;
          if (!emitted.has(fileName)) {
            this.emitFile({ type: "asset", fileName, source });
            emitted.add(fileName);
          }
          return `/${fileName} ${width}w`;
        }).join(", ");
        return { ...sizedRecord, listingPhotoWebp };
      }));
      return { code: JSON.stringify(records), map: null };
    }
  };
}

// Project the owner records before Vite sends the JSON modules to a browser.
function publicProfileData() {
  const profilePath = (name) => fileURLToPath(new URL(`./src/data/${name}.json`, import.meta.url));
  const litterFile = profilePath("litters");
  const parentFile = profilePath("parents");
  const archiveFile = profilePath("previousLitters");
  const sourceFiles = new Set([litterFile, parentFile, archiveFile, profilePath("puppies")]);
  const internalFields = new Set(["matchedfamilydisplay", "sourcepuppyid", "photofolderhint", "folderhint"]);
  const contactField = /^(?:(?:matched)?family|customer|owner)?(?:email(?:address)?|phone(?:number)?|streetaddress)$/;
  return {
    name: "public-profile-data",
    enforce: "pre",
    transform(code, id) {
      const file = id.split("?")[0];
      if (!sourceFiles.has(file)) return;
      const isPublic = file === archiveFile ? isPublicArchiveRecord : isPublicProfileRecord;
      let records = JSON.parse(code).filter(isPublic);
      if (file === parentFile) {
        this.addWatchFile(litterFile);
        const hiddenSlugs = new Set(JSON.parse(readFileSync(litterFile, "utf8"))
          .filter((record) => !isPublicProfileRecord(record)).map((record) => record.slug));
        records = records.map((record) => Array.isArray(record.relatedLitters)
          ? { ...record, relatedLitters: record.relatedLitters.filter((slug) => !hiddenSlugs.has(slug)) }
          : record);
      }
      const publicCode = JSON.stringify(records, (key, value) => {
        const field = key.replace(/[_-]/g, "").toLowerCase();
        return internalFields.has(field) || contactField.test(field) ? undefined : value;
      });
      return { code: publicCode, map: null };
    }
  };
}

// Match the exact production retirement response in local dev/preview QA.
function retiredMediaRoute() {
  const configure = (server) => {
    server.middlewares.use((request, response, next) => {
      if (new URL(request.url, "http://localhost").pathname === retiredLitterMediaPath) return retiredLitterMedia(request, response);
      next();
    });
  };
  return { name: "retired-litter-media", configureServer: configure, configurePreviewServer: configure };
}

// Expose the built viewer URL so retries can bypass a browser-cached import failure.
function galleryChunkUrl() {
  const publicId = "virtual:gallery-chunk-url";
  const id = `\0${publicId}`;
  let building = false;
  return {
    name: "gallery-chunk-url",
    configResolved(config) { building = config.command === "build"; },
    resolveId(source) { if (source === publicId) return id; },
    load(source) {
      if (source !== id) return;
      if (!building) return 'export default "/src/PhotoLightbox.jsx";';
      const reference = this.emitFile({ type: "chunk", id: "./src/PhotoLightbox.jsx", name: "PhotoLightbox", preserveSignature: "strict" });
      return `export default import.meta.ROLLUP_FILE_URL_${reference};`;
    }
  };
}

export default defineConfig({
  plugins: [publicProfileData(), listingPhotoSizes(), retiredMediaRoute(), galleryChunkUrl(), previewRouting()],
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          minSize: 20 * 1024,
          groups: [
            {
              name: "content-data",
              test: /src[\\/]data[\\/].*\.json$/,
              minSize: 0,
              priority: 5
            },
            {
              name: "react-vendor",
              test: /node_modules[\\/](react|react-dom)[\\/]/,
              priority: 30
            },
            {
              name: "icons-vendor",
              minSize: 0,
              test: /node_modules[\\/](lucide-react|lucide)[\\/]/,
              priority: 20
            },
            {
              name: "analytics-vendor",
              test: /node_modules[\\/]@vercel[\\/]analytics[\\/]/,
              priority: 10
            }
          ]
        }
      }
    }
  }
});
