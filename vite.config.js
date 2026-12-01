import { defineConfig } from "vite";
import { fileURLToPath, URL } from "node:url";
import { readFileSync } from "node:fs";
import retiredLitterMedia, { retiredLitterMediaPath } from "./api/retired-litter-media.js";
import { responsiveImageAssets } from "./scripts/responsive-image-assets.mjs";
import { previewRouting } from "./scripts/preview-routing.mjs";
import { isPublicWebsiteRecord, readBuildAvailabilityPublication } from "./scripts/barn-availability-publication.mjs";
import { applyAvailabilityPublication, publicPuppyRecord } from "./src/availabilityPublication.js";

// Apply the existing publication control before litter records reach the browser.
function publicSiteData() {
  const litterFile = fileURLToPath(new URL("./src/data/litters.json", import.meta.url));
  const parentFile = fileURLToPath(new URL("./src/data/parents.json", import.meta.url));
  const puppyFile = fileURLToPath(new URL("./src/data/puppies.json", import.meta.url));
  const isHidden = (record) => !isPublicWebsiteRecord(record);
  const publication = readBuildAvailabilityPublication();
  const read = (file) => JSON.parse(readFileSync(file, "utf8")).filter(isPublicWebsiteRecord);
  const projected = publication && applyAvailabilityPublication(read(litterFile), read(puppyFile), publication);
  return {
    name: "public-site-data",
    enforce: "pre",
    config() {
      return { define: { "import.meta.env.PUBLIC_AVAILABILITY_EXPIRES_AT": JSON.stringify(publication?.expiresAt || 0) } };
    },
    transform(code, id) {
      const file = id.split("?")[0];
      if (![litterFile, parentFile, puppyFile].includes(file)) return;
      let records = JSON.parse(code);
      if (file === puppyFile) records = projected?.puppies || records.filter(isPublicWebsiteRecord).map(publicPuppyRecord);
      else if (file === litterFile) records = projected?.litters || records.filter(isPublicWebsiteRecord);
      else {
        this.addWatchFile(litterFile);
        const hiddenSlugs = new Set(JSON.parse(readFileSync(litterFile, "utf8")).filter(isHidden).map((record) => record.slug));
        records = records.map((record) => Array.isArray(record.relatedLitters)
          ? { ...record, relatedLitters: record.relatedLitters.filter((slug) => !hiddenSlugs.has(slug)) }
          : record);
      }
      return { code: JSON.stringify(records), map: null };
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
  plugins: [publicSiteData(), retiredMediaRoute(), galleryChunkUrl(), responsiveImageAssets(), previewRouting()],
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
