import { StudContent, StudDirectoryLink, studGroups, services, directory, coordination, timing } from "../src/studServices.js";
import { breedSeo, buyerPageSeo, litterSeo, parentSeo, puppySeo } from "../src/buyerSeo.js";
import { snapshotEnabled } from "../lib/website-snapshot.js";
import { withoutStaticAvailability } from "../src/snapshotCopy.js";
import { guidePath, guideMeta, guideArticles, articlePath, articleForPath } from "../src/data/puppyGuide.js";
import { homeHeroImage, shareImageFor } from "../src/seoImages.js";
import { imageAttributes } from "../src/photoSizes.js";
import { resolveImageUrl } from "../src/imageVersions.js";
import { litterCardPhoto } from "../src/litterCardAvailability.js";
import { goldendoodleHub } from "../src/pastGoldendoodles.js";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { BernedoodleGuide, BernedoodleLink, BernedoodleLitters } from "../src/bernedoodleHub.js";
import { GoldendoodleGuide, GoldendoodleLink, GoldendoodleLitters } from "../src/goldendoodleHub.js";
import { getPageContent } from "./prerender-page-data.mjs";
import fs from "node:fs";
import path from "node:path";
import { URL } from "node:url";

const root = process.cwd();
const distRoot = path.join(root, "dist");
const siteOrigin = "https://www.redranchdogs.com";

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(path.join(root, filePath), "utf8"));
}

function isPublic(record = {}) {
  const visibility = String(record.visibility || "public").trim().toLowerCase();
  return visibility !== "hidden" && visibility !== "private";
}

function normalizeRoute(route) {
  if (!route || route === "/") return "/";
  return `/${String(route).replace(/^\/+|\/+$/g, "")}`;
}

function escapeAttribute(value) {
  return String(value || "")
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function escapeText(value) {
  return String(value || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function concise(value, fallback) {
  return String(value || fallback || "")
    .replace(/\s+/g, " ")
    .trim();
}

function routeUrl(route) {
  return `${siteOrigin}${route === "/" ? "/" : route}`;
}

const breeds = readJson("src/data/breeds.json").filter(isPublic);
const puppies = readJson("src/data/puppies.json").filter(isPublic);
const liveAvailability = snapshotEnabled();
const litters = readJson("src/data/litters.json").filter(isPublic).map(litter => liveAvailability ? withoutStaticAvailability(litter) : litter);
const parents = readJson("src/data/parents.json").filter(isPublic);
const previousLitters = readJson("src/data/previousLitters.json").filter(isPublic);

const staticMeta = new Map([
  [guidePath, [guideMeta.title, guideMeta.description]],
  ...guideArticles.map((article) => [articlePath(article), [`${article.title} | Red Ranch Dogs`, article.description]])
]);

function recordMeta(route) {
  const breed = breeds.find((item) => item.route === route);
  if (breed) return breedSeo(breed);
  const puppy = puppies.find((item) => `/puppies/${item.slug}` === route);
  if (puppy) return puppySeo(liveAvailability ? { ...puppy, status: "" } : puppy);
  const litter = litters.find((item) => `/litters/${item.slug}` === route);
  if (litter) return litterSeo(litter);
  const parent = parents.find((item) => `/parents/${item.slug}` === route);
  return parent ? parentSeo(parent) : null;
}

function archiveMeta(route) {
  const previousLitter = previousLitters.find((item) => normalizeRoute(item.href) === route);
  if (previousLitter) {
    return [
      `${previousLitter.name} | Previous Litter | Red Ranch Dogs`,
      `Archive details for the ${previousLitter.name} ${previousLitter.breed} litter from Red Ranch Dogs.`
    ];
  }

  return null;
}

function metaFor(route) {
  if (route === "/stud-agreement") {
    return {
      title: "Stud Agreement | Red Ranch Dogs",
      description: "Review and sign the Red Ranch Dogs stud agreement for an approved breeding program."
    };
  }
  const shared = buyerPageSeo[route] || recordMeta(route);
  if (shared) return shared;
  const meta = archiveMeta(route) || staticMeta.get(route);
  if (meta) {
    return {
      title: concise(meta[0], "Red Ranch Dogs"),
      description: concise(meta[1], "Country-raised Goldendoodle, Cavapoo, and Bernedoodle puppies from Red Ranch Dogs in Salado, Texas.")
    };
  }

  return {
    title: "Red Ranch Dogs",
    description: "Country-raised Goldendoodle, Cavapoo, and Bernedoodle puppies from Red Ranch Dogs in Salado, Texas."
  };
}

function upsertTag(html, selectorRegex, replacement, insertBefore = "</head>") {
  if (selectorRegex.test(html)) return html.replace(selectorRegex, () => replacement);
  return html.replace(insertBefore, () => `    ${replacement}\n  ${insertBefore}`);
}

// Start just the LCP photo before React runs. The preload must use the
// exact same source set and sizes as the image, including version aliases.
const { manifest, breedImages } = readJson("dist/.vite/photos.json");
function heroPreload(route) {
  function hint(src, slot, media) {
    const photo = manifest[resolveImageUrl(src)];
    if (!photo?.widths.length) return "";
    const { srcSet, sizes } = imageAttributes(resolveImageUrl(src), photo, slot);
    const condition = media ? ` type="image/avif" media="${escapeAttribute(media)}"` : "";
    return `<link rel="preload" as="image"${condition} imagesrcset="${escapeAttribute(srcSet)}" imagesizes="${escapeAttribute(sizes)}" fetchpriority="high" />`;
  }
  if (route === "/") {
    const { mobileSrc, mobileMedia, src } = homeHeroImage;
    return [hint(mobileSrc, "mobileHero", mobileMedia), hint(src, "hero", `not all and ${mobileMedia}`)].join("\n    ");
  }
  if (breedImages[route]) return hint(breedImages[route], "breed");
  const puppy = puppies.find(item => route === `/puppies/${item.slug}`);
  if (puppy) return hint(puppy.mainPhoto || puppy.image, "puppy");
  const litter = litters.find(item => route === `/litters/${item.slug}`);
  if (!litter) return "";
  const mama = parents.find(item => item.slug === litter.mamaSlug);
  const stud = parents.find(item => item.slug === litter.studSlug);
  return mama?.mainPhoto && stud?.mainPhoto
    ? hint(mama.mainPhoto, "parent")
    : hint(litterCardPhoto(litter), "pairing");
}

function applyMeta(html, route) {
  const { title, name, description, bodyDescription, jsonLd, links, questions, breedGuide, history, gallery } = getPageContent(route, metaFor(route));
  const canonical = routeUrl(route);
  const escapedTitle = escapeAttribute(title);
  const escapedDescription = escapeAttribute(description);
  const escapedCanonical = escapeAttribute(canonical);
  const article = articleForPath(route);
  const { image, imageAlt } = shareImageFor(route);
  const escapedImage = escapeAttribute(image);

  const preload = heroPreload(route);
  let output = preload ? html.replace("</head>", () => `  ${preload}\n  </head>`) : html;
  output = output.replace(/<title>[\s\S]*?<\/title>/, () => `<title>${escapeText(title)}</title>`);
  output = upsertTag(output, /<meta\s+name="description"\s+content="[^"]*"\s*\/?>/i, `<meta name="description" content="${escapedDescription}" />`);
  output = upsertTag(output, /<link\s+rel="canonical"\s+href="[^"]*"\s*\/?>/i, `<link rel="canonical" href="${escapedCanonical}" />`);
  output = upsertTag(output, /<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/i, `<meta property="og:title" content="${escapedTitle}" />`);
  output = upsertTag(output, /<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/i, `<meta property="og:description" content="${escapedDescription}" />`);
  output = upsertTag(output, /<meta\s+property="og:url"\s+content="[^"]*"\s*\/?>/i, `<meta property="og:url" content="${escapedCanonical}" />`);
  output = upsertTag(output, /<meta\s+property="og:type"\s+content="[^"]*"\s*\/?>/i, `<meta property="og:type" content="${article ? "article" : "website"}" />`);
  output = upsertTag(output, /<meta\s+property="og:image"\s+content="[^"]*"\s*\/?>/i, `<meta property="og:image" content="${escapedImage}" />`);
  output = upsertTag(output, /<meta\s+property="og:image:secure_url"\s+content="[^"]*"\s*\/?>/i, `<meta property="og:image:secure_url" content="${escapedImage}" />`);
  output = upsertTag(output, /<meta\s+property="og:image:alt"\s+content="[^"]*"\s*\/?>/i, `<meta property="og:image:alt" content="${escapeAttribute(imageAlt)}" />`);
  output = upsertTag(output, /<meta\s+name="twitter:card"\s+content="[^"]*"\s*\/?>/i, `<meta name="twitter:card" content="summary_large_image" />`);
  output = upsertTag(output, /<meta\s+name="twitter:title"\s+content="[^"]*"\s*\/?>/i, `<meta name="twitter:title" content="${escapedTitle}" />`);
  output = upsertTag(output, /<meta\s+name="twitter:description"\s+content="[^"]*"\s*\/?>/i, `<meta name="twitter:description" content="${escapedDescription}" />`);
  output = upsertTag(output, /<meta\s+name="twitter:image"\s+content="[^"]*"\s*\/?>/i, `<meta name="twitter:image" content="${escapedImage}" />`);
  output = upsertTag(output, /<meta\s+name="twitter:image:alt"\s+content="[^"]*"\s*\/?>/i, `<meta name="twitter:image:alt" content="${escapeAttribute(imageAlt)}" />`);
  if (route === "/stud-agreement") {
    output = upsertTag(output, /<meta\s+name="robots"\s+content="[^"]*"\s*\/?>/i, `<meta name="robots" content="noindex, nofollow" />`);
  }
  const schema = JSON.stringify(jsonLd).replace(/</g, "\\u003c");
  const schemaTag = `<script type="application/ld+json" data-schema="red-ranch-dogs-schema" data-canonical="${escapedCanonical}">${schema}</script>`;
  output = output.replace("</head>", () => `  ${schemaTag}\n  </head>`);

  const faq = questions.map(({ name, acceptedAnswer }) =>
    `<details><summary>${escapeText(name)}</summary><p>${escapeText(acceptedAnswer.text)}</p></details>`
  ).join("");
  let body;
  if (route === guidePath || article) {
    body = renderGuide(article);
  } else if (history || gallery) {
    const detail = history ? renderHistory(history, links) : renderPastGallery(gallery, links);
    body = `<main class="history-page"><h1>${escapeText(name)}</h1><p>${escapeText(bodyDescription)}</p>${detail}</main>`;
  } else if (route === "/puppies/goldendoodle-puppies") {
    body = renderBreedHub(name, bodyDescription, breedGuide, faq, GoldendoodleLitters, GoldendoodleGuide);
  } else if (route === "/puppies/bernedoodle-puppies") {
    body = renderBreedHub(name, bodyDescription, breedGuide, faq, BernedoodleLitters, BernedoodleGuide);
  } else if ([services, directory, coordination, timing].includes(route)) {
    // Keep fees in the interactive site, in line with the price-free HTML check.
    const content = renderToStaticMarkup(createElement(StudContent, {
      route, groups: studGroups(parents), photoProps: (src, slot) => imageAttributes(src, manifest[src], slot)
    }));
    body = `<main>${content}</main>`;
  } else {
    const props = { route, litters, parent: parents.find(parent => route === `/parents/${parent.slug}`) };
    const context = (route === "/parents/studs" ? [StudDirectoryLink] : [GoldendoodleLink, BernedoodleLink]).map(Link => renderToStaticMarkup(createElement(Link, props))).join("");
    body = `<main><h1>${escapeText(name)}</h1><p>${escapeText(bodyDescription)}</p>${context}${renderBreedGuide(breedGuide)}${faq}${renderLinks(links)}</main>`;
  }
  return output.replace('<div id="root"></div>', () => `<div id="root">${body}</div>`);
}

function historyImage(url, alt) {
  const src = new URL(url).pathname;
  const { sizes, srcSet, width, height } = imageAttributes(src, manifest[src], "card");
  const responsive = srcSet ? ` sizes="${escapeAttribute(sizes)}" srcset="${escapeAttribute(srcSet)}"` : "";
  const dimensions = width && height ? ` width="${width}" height="${height}"` : "";
  return `<img loading="lazy"${responsive}${dimensions} src="${escapeAttribute(src)}" alt="${escapeAttribute(alt)}" />`;
}

function renderHistory(history, links) {
  const { parents, note, date, roster, pairing, pair } = history;
  const parentList = parents.map(({ name, details, href }) =>
    href ? `${renderLink({ href, label: name })} (${escapeText(details)})` : escapeText(name)
  ).join(" and ");
  const puppies = roster.map(({ name, href, image, alt, gender }) => {
    const label = href ? renderLink({ href, label: name }) : escapeText(name);
    return `<li>${image ? historyImage(image, alt) : ""}${label}${gender ? ` · ${escapeText(gender)}` : ""}</li>`;
  }).join("");
  const used = new Set([...parents, ...roster].map((item) => item.href));
  return [
    `<h2>Parents and coats</h2><p>${parentList}</p>`,
    pairing ? historyImage(pairing, `${pair}, parents of this Goldendoodle litter`) : "",
    `<p>${escapeText(note)}</p><p>${renderLink(goldendoodleHub)}</p>`,
    `<h2 id="puppies">Puppies from ${escapeText(date)}</h2><ol class="history-roster">${puppies}</ol>`,
    renderLinks(links.filter((item) => !used.has(item.href)))
  ].join("");
}

function renderPastGallery(gallery, links) {
  const photos = gallery.images.map((src, index) =>
    historyImage(src, `Goldendoodle from ${gallery.pair}’s earlier litter, photo ${index + 1}`));
  return `<h2>${escapeText(gallery.pair)} Goldendoodles</h2>${photos.join("")}<p>${escapeText(gallery.disclaimer)}</p>${renderLinks([...links, goldendoodleHub])}`;
}

function renderBreedHub(name, intro, guide, faq, Pairings, Guide) {
  const tillyRedford = previousLitters.find(item => item.visibility === "public" && item.href === "/tilly-redford");
  const props = { tillyRedford, guide, litters, parents, puppies, photoProps: (src, slot) => imageAttributes(src, manifest[src], slot) };
  return [
    `<main class="golden-fallback"><h1>${escapeText(name)}</h1><p>${escapeText(intro)}</p>`,
    renderToStaticMarkup(createElement(Pairings, props)),
    '<section class="golden-section"><h2>How big will they get?</h2>',
    renderBreedGuide(guide, true),
    "</section>",
    renderToStaticMarkup(createElement(Guide, props)),
    faq, "</main>"
  ].join("");
}

function renderBreedGuide(guide, hasParentSection = false) {
  if (!guide) return "";
  const rows = guide.sizes.map(({ label, range }) =>
    `<tr><th scope="row">${escapeText(label)}</th><td>${escapeText(range)}</td></tr>`
  ).join("");
  return [
    `<table${hasParentSection ? ' class="breed-size-table"' : ""}><caption>${escapeText(guide.caption)}</caption>`,
    `<thead><tr><th scope="col">Size</th><th scope="col">Adult weight</th></tr></thead><tbody>${rows}</tbody></table>`,
    guide.example ? `<p>${escapeText(guide.example.text)} ${renderLink(guide.example)}</p>` : "",
    hasParentSection ? "<p>Adult weight varies by pairing and puppy. Check each litter for its own estimate.</p>" : `<h2>Health testing</h2><p>${escapeText(guide.health)}</p>`
  ].join("");
}

function renderLink(item) {
  return `<a href="${escapeAttribute(item.href)}">${escapeText(item.label)}</a>`;
}

function renderLinks(items) {
  return items.length ? `<ul>${items.map((item) => `<li>${renderLink(item)}</li>`).join("")}</ul>` : "";
}

function guideText(value) {
  // Keep the article's existing reading experience while excluding its price copy from the fallback.
  return escapeText(value
    .replace("Ancestry offers context", "Ancestry provides context")
    .replace(", price and go-home", " and go-home")
    .replace(/^\$[\d,.]+ and /, ""));
}

function renderGuideParagraph(paragraph) {
  if (typeof paragraph === "string") return guideText(paragraph);
  return paragraph.map((part) => {
    if (typeof part === "string") return guideText(part);
    if (part.strong) return `<strong>${guideText(part.strong)}</strong>`;
    return renderLink(part);
  }).join("");
}

function renderGuideSection(section) {
  const paragraphs = (section.paragraphs || []).map((paragraph) => `<p>${renderGuideParagraph(paragraph)}</p>`).join("");
  const items = section.items ? `<ul>${section.items.map((text) => `<li>${guideText(text)}</li>`).join("")}</ul>` : "";
  const links = (section.links || []).map(renderLink).join(" · ");
  return `<section id="${escapeAttribute(section.id)}"><h2>${guideText(section.title)}</h2>${paragraphs}${items}${links}</section>`;
}

function renderGuide(article) {
  const body = article ? [
    `<nav>${renderLink({ href: guidePath, label: "Puppy Guide" })}</nav><article>`,
    `<h1>${guideText(article.title)}</h1><p>${guideText(article.subtitle)}</p><p>${guideText(article.intro)}</p>`,
    ...article.sections.map(renderGuideSection),
    article.takeaway ? `<p>${guideText(article.takeaway)}</p>` : "",
    `<h2>Sources &amp; further reading</h2>${renderLinks(article.sources)}`,
    article.showHealthNote !== false ? "<p>General education, not individualized veterinary advice. Ask your veterinarian about your puppy’s health, nutrition and care.</p>" : "",
    "</article>"
  ] : [
    `<h1>Puppy Guide</h1><p>${guideText(guideMeta.description)}</p>`,
    "<h2>Choosing Your Puppy</h2><h2>Bringing Puppy Home</h2><h2>Care &amp; Training</h2>",
    ...guideArticles.map((item) => `<article><h2>${renderLink({ href: articlePath(item), label: item.title })}</h2><p>${guideText(item.description)}</p></article>`)
  ];
  return `<main class="puppy-guide guide-article-header">${body.join("")}</main>`;
}

const baseHtmlPath = path.join(distRoot, "index.html");
if (!fs.existsSync(baseHtmlPath)) {
  throw new Error("dist/index.html is missing. Run this script after vite build.");
}

const baseHtml = fs.readFileSync(baseHtmlPath, "utf8");
if (!baseHtml.includes('<div id="root"></div>')) {
  throw new Error("Could not find the empty React root in dist/index.html.");
}

const sitemap = fs.readFileSync(path.join(distRoot, "sitemap.xml"), "utf8");
const routes = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(([, location]) => {
  const url = new URL(location);
  if (url.origin !== siteOrigin) throw new Error(`Unexpected sitemap origin: ${url.origin}`);
  return normalizeRoute(url.pathname);
});
const unlistedRoutes = ["/stud-agreement"];

for (const route of [...routes, ...unlistedRoutes]) {
  const html = applyMeta(baseHtml, route);
  if (route === "/") {
    fs.writeFileSync(baseHtmlPath, html);
    continue;
  }

  const routeDir = path.join(distRoot, route.replace(/^\//, ""));
  fs.mkdirSync(routeDir, { recursive: true });
  fs.writeFileSync(path.join(routeDir, "index.html"), html);
}

const notFoundHtml = baseHtml
  .replace(/<meta\s+name="robots"\s+content="[^"]*"\s*\/?>/i, '<meta name="robots" content="noindex, follow" />')
  .replace(/<meta\s+(?:property="og:|name="twitter:)[^>]+>/gi, "")
  .replace(/<title>[\s\S]*?<\/title>/, "<title>Page Moved | Red Ranch Dogs</title>")
  .replace(/<meta\s+name="description"\s+content="[^"]*"\s*\/?>/i, '<meta name="description" content="Find the right Red Ranch Dogs page for current litters, upcoming litters, puppy applications, process details, and contact information." />');
fs.writeFileSync(path.join(distRoot, "404.html"), notFoundHtml);

console.log(`Generated ${routes.length} prerendered pages in dist/.`);
