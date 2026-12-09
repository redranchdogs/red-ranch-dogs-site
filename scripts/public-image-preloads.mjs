import { existsSync, readFileSync } from "node:fs";
import { URL } from "node:url";
import { resolveImageReferences } from "../src/imageVersions.js";
import { isPublicArchiveRecord, isPublicProfileRecord } from "../src/publicProfileLinks.js";
import { homeHeroImage, litterPairingMedia } from "../src/siteImages.js";

function readProfiles(name) {
  const path = new URL(`../src/data/${name}.json`, import.meta.url);
  return resolveImageReferences(JSON.parse(readFileSync(path, "utf8")));
}

const litters = new Map(readProfiles("litters")
  .filter(isPublicProfileRecord)
  .map((litter) => [`/litters/${litter.slug}`, litter]));
const parents = readProfiles("parents").filter(isPublicProfileRecord);
const archives = Object.fromEntries(readProfiles("previousLitters").filter(isPublicArchiveRecord).map((archive) => [archive.href, archive]));

export function imagePreloadsForRoute(route) {
  if (route === "/") {
    return [
      `<link rel="preload" as="image" href="${homeHeroImage.mobileAvif}" type="image/avif" media="${homeHeroImage.mobileMedia}" fetchpriority="high" />`,
      `<link rel="preload" as="image" href="${homeHeroImage.avif}" type="image/avif" media="${homeHeroImage.desktopMedia}" fetchpriority="high" />`
    ].join("\n    ");
  }

  const litter = litters.get(route);
  if (!litter) return "";
  const { mama, fallback, hasParentPairing } = litterPairingMedia(litter, parents, archives);
  const photo = hasParentPairing ? mama.mainPhoto : fallback;
  if (typeof photo !== "string" || !photo.startsWith("/images/")) return "";
  const imageRoot = new URL("../public/images/", import.meta.url);
  const file = new URL(photo.slice("/images/".length), imageRoot);
  if (!file.href.startsWith(imageRoot.href) || !existsSync(file)) return "";
  return `<link rel="preload" as="image" href="${new URL(photo, "https://example.invalid").pathname.replace(/&/g, "&amp;")}" fetchpriority="high" />`;
}
