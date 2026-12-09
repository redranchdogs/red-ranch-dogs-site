import { guidePath, guideMeta, guideArticles, articlePath, articleForPath } from "../src/data/puppyGuide.js";
import { siteOrigin } from "../src/publicSeo.js";
import { canonicalRoutes, getPageContent, routeDocument } from "./prerender-page-data.mjs";
import { imagePreloadsForRoute } from "./public-image-preloads.mjs";
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const distRoot = path.join(root, "dist");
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

function upsertTag(html, selectorRegex, replacement, insertBefore = "</head>") {
  if (selectorRegex.test(html)) return html.replace(selectorRegex, () => replacement);
  return html.replace(insertBefore, () => `    ${replacement}\n  ${insertBefore}`);
}

function applyMeta(html, route, guideResources) {
  const { title, name, description, bodyDescription, jsonLd, links, crumbs, faqs, merle, socialImage, socialImageAlt } = getPageContent(route);
  const canonical = `${siteOrigin}${route}`;
  const escapedTitle = escapeAttribute(title);
  const escapedDescription = escapeAttribute(description);
  const escapedCanonical = escapeAttribute(canonical);
  const article = articleForPath(route);
  const escapedImage = escapeAttribute(socialImage);
  const imageAlt = escapeAttribute(socialImageAlt);

  let output = html;
  output = output.replace(/<title>[\s\S]*?<\/title>/, () => `<title>${escapeText(title)}</title>`);
  output = upsertTag(output, /<meta\s+name="description"\s+content="[^"]*"\s*\/?>/i, `<meta name="description" content="${escapedDescription}" />`);
  output = upsertTag(output, /<link\s+rel="canonical"\s+href="[^"]*"\s*\/?>/i, `<link rel="canonical" href="${escapedCanonical}" />`);
  output = upsertTag(output, /<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/i, `<meta property="og:title" content="${escapedTitle}" />`);
  output = upsertTag(output, /<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/i, `<meta property="og:description" content="${escapedDescription}" />`);
  output = upsertTag(output, /<meta\s+property="og:url"\s+content="[^"]*"\s*\/?>/i, `<meta property="og:url" content="${escapedCanonical}" />`);
  output = upsertTag(output, /<meta\s+property="og:type"\s+content="[^"]*"\s*\/?>/i, `<meta property="og:type" content="${article ? "article" : "website"}" />`);
  output = upsertTag(output, /<meta\s+property="og:image"\s+content="[^"]*"\s*\/?>/i, `<meta property="og:image" content="${escapedImage}" />`);
  output = upsertTag(output, /<meta\s+property="og:image:secure_url"\s+content="[^"]*"\s*\/?>/i, `<meta property="og:image:secure_url" content="${escapedImage}" />`);
  output = upsertTag(output, /<meta\s+property="og:image:alt"\s+content="[^"]*"\s*\/?>/i, `<meta property="og:image:alt" content="${imageAlt}" />`);
  output = upsertTag(output, /<meta\s+name="twitter:card"\s+content="[^"]*"\s*\/?>/i, `<meta name="twitter:card" content="summary_large_image" />`);
  output = upsertTag(output, /<meta\s+name="twitter:title"\s+content="[^"]*"\s*\/?>/i, `<meta name="twitter:title" content="${escapedTitle}" />`);
  output = upsertTag(output, /<meta\s+name="twitter:description"\s+content="[^"]*"\s*\/?>/i, `<meta name="twitter:description" content="${escapedDescription}" />`);
  output = upsertTag(output, /<meta\s+name="twitter:image"\s+content="[^"]*"\s*\/?>/i, `<meta name="twitter:image" content="${escapedImage}" />`);
  output = upsertTag(output, /<meta\s+name="twitter:image:alt"\s+content="[^"]*"\s*\/?>/i, `<meta name="twitter:image:alt" content="${imageAlt}" />`);
  const schema = JSON.stringify(jsonLd).replace(/</g, "\\u003c");
  const schemaTag = `<script type="application/ld+json" data-schema="red-ranch-dogs-schema" data-canonical="${escapedCanonical}">${schema}</script>`;
  const preloads = imagePreloadsForRoute(route);
  output = output.replace("</head>", () => `${preloads ? `  ${preloads}\n` : ""}  ${schemaTag}\n  </head>`);
  if (route === guidePath || article) {
    output = output.replace("</head>", () => `${guideResources}\n  </head>`);
  }

  const breadcrumbs = renderBreadcrumbs(crumbs);
  const body = route === guidePath || article
    ? renderGuide(article, breadcrumbs)
    : `<main id="main-content"><h1>${escapeText(name)}</h1><p>${escapeText(bodyDescription)}</p>${renderMerle(merle)}${renderLinks(links)}${renderFaqs(faqs)}${breadcrumbs}</main>`;
  return output.replace('<div id="root"></div>', () => `<div id="root">${body}</div>`);
}

function renderBreadcrumbs(crumbs) {
  if (crumbs.length < 2) return "";
  const parents = crumbs.slice(0, -1).map((crumb) => `<li>${renderLink(crumb)}</li>`).join("");
  const current = `<li><span aria-current="page">${escapeText(crumbs.at(-1).label)}</span></li>`;
  return `<nav class="site-breadcrumbs" aria-label="Breadcrumb"><ol>${parents}${current}</ol></nav>`;
}

function renderMerle(merle) {
  return merle ? `<p><strong>Merle (M locus)</strong> ${escapeText(merle.text)} ${renderLink({
    href: merle.sourceUrl,
    label: "View Embark trait result"
  })}</p>` : "";
}

function renderFaqs(faqs) {
  return faqs.map(({ question, answer }) => `<details><summary>${escapeText(question)}</summary><p>${escapeText(answer)}</p></details>`).join("");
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
    .replace(/\s*[–—]\s*/g, " - ")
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

function renderGuide(article, breadcrumbs) {
  const body = article ? [
    "<article>",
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
  return `<main id="main-content" class="puppy-guide guide-article-header">${body.join("")}${breadcrumbs}</main>`;
}

const baseHtmlPath = path.join(distRoot, "index.html");
if (!fs.existsSync(baseHtmlPath)) {
  throw new Error("dist/index.html is missing. Run this script after vite build.");
}

const baseHtml = fs.readFileSync(baseHtmlPath, "utf8");
if (!baseHtml.includes('<div id="root"></div>')) {
  throw new Error("Could not find the empty React root in dist/index.html.");
}

const assets = fs.readdirSync(path.join(distRoot, "assets"));
const guideStylesheet = assets.find((asset) => /^PuppyGuide-[\w-]+\.css$/.test(asset));
const guideChunk = assets.find((asset) => /^PuppyGuide-[\w-]+\.js$/.test(asset));
if (!guideStylesheet || !guideChunk) throw new Error("The built Puppy Guide resources are missing.");
const guideResources = `  <link rel="stylesheet" crossorigin href="/assets/${guideStylesheet}" />\n  <link rel="modulepreload" crossorigin href="/assets/${guideChunk}" />`;

for (const route of canonicalRoutes) {
  const documentPath = path.join(distRoot, routeDocument(route));
  fs.mkdirSync(path.dirname(documentPath), { recursive: true });
  fs.writeFileSync(documentPath, applyMeta(baseHtml, route, guideResources));
}

console.log(`Generated ${canonicalRoutes.length} prerendered pages in dist/.`);
