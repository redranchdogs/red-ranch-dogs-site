import { readFileSync, statSync } from "node:fs";
import { resolve, sep } from "node:path";
import { URL } from "node:url";

// Vite's default SPA fallback returns the home document for missing routes.
// In build preview, exercise the same explicit route documents and 404 behavior as Vercel.
export function previewRouting() {
  return {
    name: "red-ranch-preview-routing",
    configurePreviewServer(server) {
      const config = JSON.parse(readFileSync(resolve(server.config.root, "vercel.json"), "utf8"));
      const dist = resolve(server.config.root, server.config.build.outDir);
      const redirects = new Map(config.redirects.filter((route) => !route.has).map((route) => [route.source, route]));
      const pageRewrites = new Map(config.rewrites
        .filter((route) => route.destination.endsWith(".html"))
        .map((route) => [route.source, route]));
      const notFound = readFileSync(resolve(dist, "404.html"));

      function isStaticFile(pathname) {
        try {
          const file = resolve(dist, `.${decodeURIComponent(pathname)}`);
          return file.startsWith(`${dist}${sep}`) && statSync(file, { throwIfNoEntry: false })?.isFile();
        } catch {
          return false;
        }
      }

      server.middlewares.use((request, response, next) => {
        if (!["GET", "HEAD"].includes(request.method)) return next();
        const { pathname, search } = new URL(request.url, "http://localhost");
        const redirect = redirects.get(pathname);
        const redirectTo = redirect?.destination || (config.trailingSlash === false && pathname !== "/" && pathname.endsWith("/")
          ? pathname.replace(/\/+$/, "")
          : "");
        if (redirectTo) {
          response.writeHead(redirect?.permanent === false ? 307 : 308, { Location: `${redirectTo}${search}` });
          response.end();
          return;
        }

        if (pathname === "/" || isStaticFile(pathname)) return next();
        const rewrite = pageRewrites.get(pathname);
        if (rewrite && !rewrite.statusCode && isStaticFile(rewrite.destination)) {
          request.url = `${rewrite.destination}${search}`;
          return next();
        }

        response.writeHead(404, {
          "Content-Type": "text/html; charset=utf-8",
          "Content-Length": notFound.length
        });
        response.end(request.method === "HEAD" ? undefined : notFound);
      });
    }
  };
}
