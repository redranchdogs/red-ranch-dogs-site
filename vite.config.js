import { defineConfig } from "vite";
import { fileURLToPath, URL } from "node:url";
import { cpSync, createReadStream, existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { snapshotEnabled } from "./lib/website-snapshot.js";
import sharp from "sharp";
import { buildPhotos } from "./scripts/build-photos.mjs";
import retiredLitterMedia, { retiredLitterMediaPath } from "./api/retired-litter-media.js";
import studAgreementHandler from "./api/stud-agreement.js";
import { resolveImageUrl } from "./src/imageVersions.js";
import { litterCardPhoto } from "./src/litterCardAvailability.js";

// Read photo headers in Vite so the listing pages can reserve each image's actual space.
function listingPhotoSizes() {
  const dataFile = (name) => fileURLToPath(new URL(`./src/data/${name}.json`, import.meta.url));
  const imageRoot = new URL("./public/images/", import.meta.url);
  const sources = new Map([
    [dataFile("puppies"), (record) => record.mainPhoto || record.image],
    [dataFile("litters"), litterCardPhoto],
    [dataFile("parents"), (record) => record.mainPhoto]
  ]);

  return {
    name: "listing-photo-sizes",
    enforce: "pre",
    async transform(code, id) {
      const photoFor = sources.get(id.split("?")[0]);
      if (!photoFor) return;

      const records = await Promise.all(JSON.parse(code).map(async (record) => {
        if (["hidden", "private"].includes(String(record.visibility || "public").trim().toLowerCase())) return record;
        const photo = resolveImageUrl(photoFor(record));
        if (typeof photo !== "string" || !photo.startsWith("/images/")) return record;
        const image = new URL(photo.slice("/images/".length), imageRoot);
        if (!image.href.startsWith(imageRoot.href)) return record;

        const file = fileURLToPath(image);
        this.addWatchFile(file);
        try {
          const { autoOrient: { width, height } } = await sharp(file).metadata();
          return { ...record, listingPhotoSize: { width, height } };
        } catch {
          // The existing image fallback still handles assets with no readable size.
          return record;
        }
      }));
      return { code: JSON.stringify(records), map: null };
    }
  };
}

// Apply the existing publication control before litter records reach the browser.
function publicLitterData() {
  const held = "mabel-bram-december-2026";
  const litterFile = fileURLToPath(new URL("./src/data/litters.json", import.meta.url));
  const puppyFile = fileURLToPath(new URL("./src/data/puppies.json", import.meta.url));
  const versionsFile = fileURLToPath(new URL("./src/imageVersions.js", import.meta.url));
  const parentFile = fileURLToPath(new URL("./src/data/parents.json", import.meta.url));
  const isHidden = (record) => ["hidden", "private"].includes(String(record.visibility || "public").trim().toLowerCase());
  return {
    name: "public-litter-data",
    // A Hub refresh cannot end a waitlist hold. Release the hold explicitly
    // together with the approved litter, profiles and media.
    buildStart() {
      const rows = (file) => JSON.parse(readFileSync(file, "utf8"));
      if (!rows(litterFile).some(row => row.slug === held && isHidden(row)) ||
          rows(puppyFile).some(row => row.litterSlug === held && !isHidden(row))) {
        throw new Error("Waitlist hold requires hidden litter and puppy profiles.");
      }
    },
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        const url = new URL(request.url, "http://localhost");
        if (!url.pathname.includes("/mabel-bram/")) return next();
        response.statusCode = 404;
        response.end();
      });
    },
    writeBundle(options) {
      // Vite otherwise copies even unreferenced galleries to public URLs.
      cpSync("public", options.dir, {
        recursive: true,
        filter: file => path.basename(file) !== "mabel-bram"
      });
    },
    enforce: "pre",
    transform(code, id) {
      const file = id.split("?")[0];
      if (file === versionsFile) {
        return code.split("\n").filter(line => !line.includes("/mabel-bram/")).join("\n");
      }
      if (file !== litterFile && file !== parentFile && file !== puppyFile) return;
      let records = JSON.parse(code);
      if (file === litterFile) records = records.filter((record) => !isHidden(record));
      else {
        this.addWatchFile(litterFile);
        const hiddenSlugs = new Set(JSON.parse(readFileSync(litterFile, "utf8")).filter(isHidden).map((record) => record.slug));
        if (file === puppyFile) return {
          code: JSON.stringify(records.filter(record => !isHidden(record) && record.litterSlug !== held)),
          map: null
        };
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

function readJsonBody(request) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    request.on("data", (chunk) => chunks.push(chunk));
    request.on("end", () => {
      const raw = Buffer.concat(chunks).toString("utf8");
      if (!raw) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(raw));
      } catch (error) {
        reject(error);
      }
    });
    request.on("error", reject);
  });
}

// Let local Vite serve the same stud agreement API used on Vercel.
function studAgreementApiRoute() {
  const configure = (server) => {
    server.middlewares.use(async (request, response, next) => {
      if (new URL(request.url, "http://localhost").pathname !== "/api/stud-agreement") return next();
      try {
        request.body = request.method === "POST" ? await readJsonBody(request) : {};
      } catch {
        response.statusCode = 400;
        response.setHeader("Content-Type", "application/json; charset=utf-8");
        response.end(JSON.stringify({ message: "Invalid agreement payload." }));
        return;
      }
      const apiResponse = {
        setHeader(key, value) {
          response.setHeader(key, value);
        },
        status(code) {
          response.statusCode = code;
          return this;
        },
        json(body) {
          response.setHeader("Content-Type", "application/json; charset=utf-8");
          response.end(JSON.stringify(body));
        }
      };
      await studAgreementHandler(request, apiResponse);
    });
  };
  return { name: "stud-agreement-api", configureServer: configure, configurePreviewServer: configure };
}

// Serve a real HTTP 404 for unknown preview routes instead of the SPA index fallback.
function previewNotFoundPages() {
  const distRoot = fileURLToPath(new URL("./dist", import.meta.url));
  const vercelConfig = JSON.parse(readFileSync(fileURLToPath(new URL("./vercel.json", import.meta.url)), "utf8"));
  const previewRedirects = new Map(
    (vercelConfig.redirects || [])
      .filter((redirect) => !(redirect.has || []).some((condition) => condition.type === "host"))
      .map((redirect) => [redirect.source, redirect])
  );
  const sendNotFound = (response) => {
    const notFoundPage = path.join(distRoot, "404.html");
    if (!existsSync(notFoundPage)) return false;
    response.statusCode = 404;
    response.setHeader("Content-Type", "text/html; charset=utf-8");
    createReadStream(notFoundPage).pipe(response);
    return true;
  };
  const existingFile = (pathname) => {
    const relative = pathname.replace(/^\/+/, "");
    const candidates = [
      path.join(distRoot, relative),
      path.join(distRoot, relative, "index.html"),
      path.extname(relative) ? null : path.join(distRoot, `${relative}.html`)
    ].filter(Boolean);
    return candidates.find((file) => {
      const resolved = path.resolve(file);
      return (resolved === distRoot || resolved.startsWith(`${distRoot}${path.sep}`)) && existsSync(resolved) && statSync(resolved).isFile();
    });
  };

  return {
    name: "preview-not-found-pages",
    configurePreviewServer(server) {
      server.middlewares.use((request, response, next) => {
        if (request.method !== "GET" && request.method !== "HEAD") return next();
        const url = new URL(request.url, "http://preview.local");
        const pathname = decodeURIComponent(url.pathname);
        if (pathname.startsWith("/api/")) return next();
        const redirect = previewRedirects.get(pathname);
        if (redirect) {
          response.statusCode = redirect.permanent ? 308 : 307;
          response.setHeader("Location", redirect.destination + url.search);
          response.end();
          return;
        }
        const file = existingFile(pathname);
        if (file) {
          // Vite's SPA fallback otherwise serves the homepage for clean paths.
          if (path.basename(file) === "index.html") {
            request.url = `/${path.relative(distRoot, file).split(path.sep).join("/")}${url.search}`;
          }
          return next();
        }
        if (sendNotFound(response)) return;
        response.statusCode = 404;
        response.end();
      });
    }
  };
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
  define: { "import.meta.env.CRM_SNAPSHOT": JSON.stringify(snapshotEnabled()) },
  plugins: [publicLitterData(), listingPhotoSizes(), buildPhotos(), retiredMediaRoute(), studAgreementApiRoute(), previewNotFoundPages(), galleryChunkUrl()],
  build: {
    copyPublicDir: false,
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
