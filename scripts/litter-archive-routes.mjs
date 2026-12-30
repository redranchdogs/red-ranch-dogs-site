import { readFileSync } from "node:fs";

// Only explicitly redirected twins are interchangeable. A repeated pairing
// or a matching slug on a hidden record does not authorize a new route.
const { redirects } = JSON.parse(readFileSync(new URL("../vercel.json", import.meta.url), "utf8"));
const twins = new Map(redirects
  .filter(({ source, destination, permanent, has }) => !has && permanent && destination === `/litters${source}`)
  .map(({ source, destination }) => [source, destination]));

export const canonicalArchiveHref = (href) => twins.get(href) || href;
