// Use the same React routes as check-rendered-public-links. Server rendering
// does not run effects, analytics, fetch the waitlist or submit any forms.
import { createServer } from "vite";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

export async function renderOffline(inspect, plugins = []) {
  const server = await createServer({
    plugins,
    appType: "custom", mode: "production", envFile: false, logLevel: "silent",
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
    optimizeDeps: { noDiscovery: true },
    define: { "import.meta.env.CRM_SNAPSHOT": "false" }
  });
  const savedWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
  const savedError = console.error;
  try {
    const { default: App } = await server.ssrLoadModule("/src/App.jsx");
    const { faqs } = await server.ssrLoadModule("/src/data/siteData.js");
    // React 18 warns for every useLayoutEffect during a static render.
    console.error = (...args) => {
      if (!String(args[0]).includes("useLayoutEffect does nothing")) savedError(...args);
    };
    function render(route) {
      const browser = {
        location: new URL(route, "https://offline.invalid"), URL, URLSearchParams,
        history: { state: {} }, innerWidth: 1440, matchMedia: () => ({ matches: false })
      };
      Object.defineProperty(globalThis, "window", { configurable: true, value: browser });
      return renderToStaticMarkup(createElement(App));
    }
    return await inspect(render, faqs);
  } finally {
    if (savedWindow === undefined) delete globalThis.window;
    else Object.defineProperty(globalThis, "window", savedWindow);
    console.error = savedError;
    await server.close();
  }
}
