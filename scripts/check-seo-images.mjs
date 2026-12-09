import assert from "node:assert/strict";
import { readFile, stat } from "node:fs/promises";
import { URL } from "node:url";
import { chromium } from "playwright";
import { preview } from "vite";
import { articleForPath, guidePath } from "../src/data/puppyGuide.js";
import { resolveImageUrl } from "../src/imageVersions.js";
import { homeHeroImage, litterPairingMedia } from "../src/siteImages.js";

const readData = async (name) => JSON.parse(await readFile(`src/data/${name}.json`, "utf8"));
const [litters, parents, puppies] = await Promise.all(["litters", "parents", "puppies"].map(readData));
const sitemap = await readFile("dist/sitemap.xml", "utf8");
const paths = Array.from(sitemap.matchAll(/<loc>([^<]+)<\/loc>/g), ([, url]) => new URL(url).pathname);
const pairedLitters = litters.filter((record) => paths.includes(`/litters/${record.slug}`) && litterPairingMedia(record, parents).hasParentPairing);
const litter = pairedLitters.find((record) => record.status === "Current Litter") || pairedLitters[0];
assert(paths.includes("/"), "The built sitemap includes home.");

const fictionalMama = { slug: "juniper", mainPhoto: "/images/fictional-juniper.jpg" };
const fictionalStud = { slug: "aspen", mainPhoto: "/images/fictional-aspen.jpg" };
const fictionalLitter = { mamaSlug: "juniper", studSlug: "aspen", weeklyUpdateGallery: ["/images/fictional-week-one.jpg"] };
assert.deepEqual(litterPairingMedia(fictionalLitter, [fictionalMama, fictionalStud]), {
  mama: fictionalMama, stud: fictionalStud, gallery: fictionalLitter.weeklyUpdateGallery,
  fallback: fictionalLitter.weeklyUpdateGallery[0], hasParentPairing: true
});
assert.equal(litterPairingMedia(fictionalLitter, [fictionalMama]).hasParentPairing, false);

for (const [optimizedPath, fallbackPath] of [[homeHeroImage.mobileAvif, homeHeroImage.mobileSrc], [homeHeroImage.avif, homeHeroImage.src]]) {
  const [optimized, fallback] = await Promise.all([optimizedPath, fallbackPath].map((path) => stat(`dist${path}`)));
  assert(optimized.size < fallback.size, "The AVIF hero transfers fewer bytes than its JPEG fallback.");
}

const host = "127.0.0.1";
const port = Number(process.env.SEO_IMAGE_PORT || 5482);
const origin = `http://${host}:${port}`;
const server = await preview({ preview: { host, port, strictPort: true, open: false } });

async function openPage(page, path) {
  const response = await page.goto(`${origin}${path}`, { waitUntil: "domcontentloaded" });
  assert(response?.ok(), `Browser can load ${path}.`);
  await page.locator(".premium-header").waitFor();
  const pathname = new URL(path, origin).pathname;
  if (pathname === guidePath || articleForPath(pathname)) await page.locator("#root .puppy-guide").waitFor();
}

async function checkTouchTargets(page, selector) {
  const sizes = await page.locator(selector).evaluateAll((controls) => controls.map((control) => {
    const { width, height } = control.getBoundingClientRect();
    return { width, height };
  }));
  assert(sizes.every(({ width, height }) => width >= 48 && height >= 48), `${selector} has 48px targets on the phone viewport.`);
}

async function checkPriorityPhoto(page, selector, expectedPath, label) {
  const image = page.locator(selector).first();
  const photo = await image.evaluate(async (node) => {
    await node.decode();
    return { source: new URL(node.currentSrc).pathname, priority: node.getAttribute("fetchpriority"),
      width: Number(node.getAttribute("width")), height: Number(node.getAttribute("height")) };
  });
  assert.equal(photo.source, expectedPath, `${label} displays the expected photo.`);
  assert.equal(photo.priority, "high", `${label} prioritizes the main photo.`);
  assert(photo.width > 0 && photo.height > 0, `${label} reserves intrinsic dimensions.`);
  const preload = page.locator(`head link[rel="preload"][as="image"][href="${expectedPath}"]`);
  assert.equal(await preload.getAttribute("fetchpriority"), "high", `${label} preloads the displayed photo.`);
  assert.equal(await preload.evaluate((node) => !node.media || window.matchMedia(node.media).matches), true, `${label} preload matches this viewport.`);
}

async function checkAvailabilityPhotos(page) {
  const puppyByPath = new Map(puppies.map((puppy) => [`/puppies/${puppy.slug}`, puppy]));
  await openPage(page, "/puppies/available");
  const tabs = await page.locator('.available-puppy-browser [role="tab"]').all();
  let sizesChecked = 0;
  for (const tab of tabs) {
    if (await tab.getAttribute("aria-selected") !== "true") await tab.click();
    const photos = await page.locator(".available-puppy-card img").evaluateAll(async (images) => Promise.all(images.map(async (image) => {
      const loading = image.loading;
      const before = image.getBoundingClientRect().height;
      image.loading = "eager";
      await image.decode();
      const card = image.closest("article");
      const firstGroup = document.querySelector(".available-litter-group");
      const secondInFirstGroup = card === firstGroup?.querySelector(".available-puppy-card:nth-child(2)");
      return { href: card.querySelector("h3 a").getAttribute("href"), secondInFirstGroup,
        fallback: image.getAttribute("src"), selected: new URL(image.currentSrc).pathname,
        width: Number(image.getAttribute("width")), height: Number(image.getAttribute("height")),
        loading, shift: Math.abs(image.getBoundingClientRect().height - before) };
    })));
    for (const [index, photo] of photos.entries()) {
      const puppy = puppyByPath.get(photo.href);
      assert.equal(photo.fallback, resolveImageUrl(puppy.mainPhoto || puppy.image), `Availability keeps the original fallback for ${photo.href}.`);
      assert(photo.width > 0 && photo.height > 0 && photo.shift <= 0.5, `Availability reserves ${photo.href} without image layout shift.`);
      const aboveFold = index === 0 || (page.viewportSize().width > 760 && photo.secondInFirstGroup);
      assert.equal(photo.loading, aboveFold ? "eager" : "lazy", "Availability loads the first row before lower photos.");
      if (photo.selected !== photo.fallback) {
        const [selected, fallback] = await Promise.all([photo.selected, photo.fallback].map((asset) => stat(`dist${decodeURIComponent(asset)}`)));
        assert(photo.selected.endsWith(".webp") && selected.size < fallback.size, `Responsive availability image saves transfer bytes for ${photo.href}.`);
        sizesChecked += 1;
      }
    }
  }
  return sizesChecked;
}

let browser;
try {
  browser = await chromium.launch();
  let sizesChecked = 0;
  for (const viewport of [{ width: 390, height: 844 }, { width: 1440, height: 900 }]) {
    const page = await browser.newPage({ viewport, deviceScaleFactor: viewport.width === 390 ? 2 : 1, reducedMotion: "reduce" });
    await page.route("**/*", (route) => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
    await openPage(page, "/");
    const homePhoto = viewport.width === 390 ? homeHeroImage.mobileAvif : homeHeroImage.avif;
    await checkPriorityPhoto(page, ".hero-image-frame img", homePhoto, "Home");
    assert.equal(await page.locator('head link[href*="/assets/PuppyGuide-"]').count(), 0, "Home leaves guide resources off its critical path.");
    assert.equal(await page.locator('head link[rel="preload"][as="font"][href^="/fonts/"]').count(), 2, "Home preloads local display and body fonts.");
    assert(await page.evaluate(async () => {
      await document.fonts.ready;
      return [...document.fonts].some((font) => font.family === "Bebas Neue" && font.status === "loaded") &&
        [...document.fonts].some((font) => font.family === "Libre Franklin" && font.status === "loaded");
    }), "The two above-fold font families load with third-party requests blocked.");
    if (litter) {
      if (viewport.width === 390) await checkTouchTargets(page, ".premium-menu-button, .premium-icon-link, .home-upcoming-link, .premium-footer .footer-link-row a, .footer-alert input[type=email], .footer-alert .button");
      const litterPath = `/litters/${litter.slug}`;
      await openPage(page, litterPath);
      await checkPriorityPhoto(page, ".litter-parent-portrait img", resolveImageUrl(litterPairingMedia(litter, parents).mama.mainPhoto), "Litter");
      assert.equal(await page.locator('head link[rel="preload"][as="image"]').count(), 1, "The litter preloads only its priority portrait.");
      const portraitFrames = await page.locator(".litter-parent-portrait > img").evaluateAll((portraits) => portraits.map((portrait) => {
        const { width, height } = portrait.getBoundingClientRect();
        return Math.abs(height - width * 1.5);
      }));
      assert(portraitFrames.every((difference) => difference <= 1), "Intrinsic dimensions preserve the 2:3 litter portrait frame.");
      if (viewport.width === 390) await checkTouchTargets(page, ".litter-detail-back, .litter-question-link, .litter-puppy-actions .puppy-video-link");
    }
    sizesChecked += await checkAvailabilityPhotos(page);
    await page.close();
  }

  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce" });
  await page.route("**/*", (route) => ["image", "font"].includes(route.request().resourceType()) || new URL(route.request().url()).origin !== origin
    ? route.abort() : route.continue());
  const imageRoutes = ["/", "/puppies/available", "/puppies/current-litters", "/puppies/previous-litters", "/parents",
    "/stud-services/our-studs", "/about/our-family", "/about/meet-the-team", "/about/reviews", guidePath,
    paths.find((path) => /^\/parents\/[\w-]+$/.test(path) && parents.some((parent) => path === `/parents/${parent.slug}`)),
    paths.find((path) => puppies.some((puppy) => path === `/puppies/${puppy.slug}`)),
    litter && `/litters/${litter.slug}`].filter((path) => paths.includes(path));
  for (const path of imageRoutes) {
    await openPage(page, path);
    const missingAlt = await page.locator("img").evaluateAll((images) => images.filter((image) => !(image.getAttribute("alt") || "").trim()).length);
    assert.equal(missingAlt, 0, `${path} gives every HTML image alternative text.`);
  }
  const guideArticlePath = paths.find(articleForPath);
  if (guideArticlePath) {
    const target = articleForPath(guideArticlePath).sections[0].id;
    await openPage(page, `${guideArticlePath}#${target}`);
    assert.equal(await page.locator('head link[rel="stylesheet"][href*="/assets/PuppyGuide-"]').count(), 1, "Guide articles load their separate stylesheet.");
    await page.waitForFunction((id) => {
      const section = document.getElementById(id);
      return section && section.getBoundingClientRect().top < window.innerHeight;
    }, target);
  }
  console.log(`SEO images passed on ${imageRoutes.length} representative routes with ${sizesChecked} responsive transfers verified.`);
} finally {
  await browser?.close();
  await new Promise((resolve) => server.httpServer.close(resolve));
}
