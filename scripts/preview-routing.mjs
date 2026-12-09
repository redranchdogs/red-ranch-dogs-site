import { readFileSync, statSync } from "node:fs";
import { resolve, sep } from "node:path";
import { URL } from "node:url";
import { canonicalRoutes, routeDocument } from "./prerender-page-data.mjs";

// Match cleanUrls, trailingSlash and the site's 404 locally. Vite otherwise
// returns the homepage document for a route with no matching file.
export function previewRouting() {
  return {
    name: "red-ranch-preview-routing",
    configurePreviewServer(server) {
      const config = JSON.parse(readFileSync(resolve(server.config.root, "vercel.json"), "utf8"));
      const dist = resolve(server.config.root, server.config.build.outDir);
      const redirects = new Map(config.redirects.filter((route) => !route.has).map((route) => [route.source, route]));
      const pages = new Map(canonicalRoutes.map((route) => [route, routeDocument(route)]));
      const documents = new Map([...pages].map(([route, document]) => [document, route]));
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
        const redirectTo = redirect?.destination || documents.get(pathname) || (
          pathname !== "/" && pathname.endsWith("/") ? pathname.replace(/\/+$/, "") : ""
        );
        if (redirectTo) {
          response.writeHead(redirect?.permanent === false ? 307 : 308, { Location: `${redirectTo}${search}` });
          response.end();
          return;
        }

        const document = pages.get(pathname);
        if (document && isStaticFile(document)) {
          request.url = `${document}${search}`;
          return next();
        }
        if (pathname !== "/404.html" && isStaticFile(pathname)) return next();

        response.writeHead(404, {
          "Content-Type": "text/html; charset=utf-8",
          "Content-Length": notFound.length
        });
        response.end(request.method === "HEAD" ? undefined : notFound);
      });
    }
  };
}
