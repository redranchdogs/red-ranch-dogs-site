import { guidePath, guideMeta, guideArticles, articlePath, articleForPath, guideSchema } from "../src/data/puppyGuide.js";
import { resolveImageUrl } from "../src/imageVersions.js";
import { homeHeroImage } from "../src/siteImages.js";
import { faqSchemaForPath, localBusinessSchema, organizationSchema, puppyProductSchema, websiteSchema } from "../src/structuredData.js";
import { breedProfiles as breeds, canonicalRoutes, litters, parents, puppies, routeDocument, routeUrl, siteOrigin } from "./public-route-data.mjs";
import fs from "node:fs";
import path from "node:path";
import { URL } from "node:url";

const root = process.cwd();
const distRoot = path.join(root, "dist");
const logoImage = `${siteOrigin}/images/seed/red-ranch-dogs-link-preview.png`;
const logoAlt = "Red Ranch Dogs logo on a clean white background";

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

const previousLitters = readJson("src/data/previousLitters.json").filter(isPublic);
const faqProfiles = readJson("src/data/faqs.json");

const staticMeta = new Map([
  [guidePath, [guideMeta.title, guideMeta.description]],
  ...guideArticles.map((article) => [articlePath(article), [`${article.title} | Red Ranch Dogs`, article.description]]),
  ["/", ["Red Ranch Dogs | Country Raised Doodles", "Country-raised Goldendoodle, Cavapoo, and Bernedoodle puppies from Red Ranch Dogs in Salado, Texas."]],
  ["/puppies", ["Puppies | Red Ranch Dogs", "Browse available puppies, current litters, upcoming pairings, previous litters, and breed pages from Red Ranch Dogs."]],
  ["/puppies/available", ["Available Puppies | Red Ranch Dogs", "See Red Ranch Dogs puppies currently available to reserve, with breed and litter details kept current."]],
  ["/puppies/current-litters", ["Current Litters | Red Ranch Dogs", "Follow current Red Ranch Dogs litters, weekly puppy photos, go-home timing, and simple availability notes."]],
  ["/puppies/upcoming-litters", ["Upcoming Litters | Red Ranch Dogs", "Browse planned Red Ranch Dogs pairings by breed and expected timing."]],
  ["/puppies/previous-litters", ["Previous Litters | Red Ranch Dogs", "Browse previous Red Ranch Dogs litters by breed and pairing."]],
  ["/puppies/what-comes-with-your-puppy", ["What Comes With Your Puppy | Red Ranch Dogs", "Review what comes home with each Red Ranch Dogs puppy, including records, starter guidance, and go-home basics."]],
  ["/puppies/coat-traits", ["Coat Traits | Red Ranch Dogs", "Learn common doodle coat colors, patterns, markings, and traits used by Red Ranch Dogs families."]],
  ["/puppies/doodle-generations", ["Doodle Generations Explained | Red Ranch Dogs", "Understand F1, F1B, F1BB, and multigen doodles, and why pairing choices matter at Red Ranch Dogs."]],
  ["/parents", ["Parent Dogs | Red Ranch Dogs", "Meet the Red Ranch Dogs mamas and studs behind current and future Goldendoodle, Cavapoo, and Bernedoodle litters."]],
  ["/parents/mamas", ["Mamas | Red Ranch Dogs", "Meet the Red Ranch Dogs mamas in the Goldendoodle, Cavapoo, and Bernedoodle programs."]],
  ["/parents/studs", ["Studs | Red Ranch Dogs", "Meet the Red Ranch Dogs studs and outside studs used in current and future pairings."]],
  ["/parents/goldendoodle-parents", ["Goldendoodle Parents | Red Ranch Dogs", "Meet the Red Ranch Dogs parent dogs connected to Goldendoodle litters."]],
  ["/parents/cavapoo-parents", ["Cavapoo Parents | Red Ranch Dogs", "Meet the Red Ranch Dogs parent dogs connected to Cavapoo litters."]],
  ["/parents/bernedoodle-parents", ["Bernedoodle Parents | Red Ranch Dogs", "Meet the Red Ranch Dogs parent dogs connected to Bernedoodle litters."]],
  ["/process", ["Process | Red Ranch Dogs", "Review pricing, applications, waitlist details, FAQs, pickup, and delivery guidance from Red Ranch Dogs."]],
  ["/process/how-it-works", ["How It Works | Red Ranch Dogs", "See the Red Ranch Dogs puppy process from application through waitlist matching, puppy picks, and go-home day."]],
  ["/process/pricing", ["Pricing | Red Ranch Dogs", "Review Red Ranch Dogs puppy pricing, deposits, and what families can expect before joining the waitlist."]],
  ["/process/application-and-waitlist", ["Application & Waitlist | Red Ranch Dogs", "Learn how the Red Ranch Dogs puppy application and breed waitlists work."]],
  ["/process/waitlist", ["Current Waitlist | Red Ranch Dogs", "See public Red Ranch Dogs waitlist guidance and how families are contacted for breed matches."]],
  ["/process/faq", ["FAQ | Red Ranch Dogs", "Read common Red Ranch Dogs questions about puppies, timing, pricing, pickup, and the waitlist."]],
  ["/process/pickup-and-delivery", ["Puppy Pickup & Delivery | Red Ranch Dogs", "Review Red Ranch Dogs puppy pickup, travel, and go-home guidance."]],
  ["/stud-services", ["Stud Services | Red Ranch Dogs", "Explore Red Ranch Dogs stud services and breeder-support resources."]],
  ["/stud-services/our-studs", ["Our Studs | Red Ranch Dogs", "Meet the Red Ranch Dogs studs used for in-house and breeder-support pairings."]],
  ["/stud-services/reproductive-services", ["Reproductive Services | Red Ranch Dogs", "Review Red Ranch Dogs reproductive service support for breeders."]],
  ["/stud-services/reproductive-education", ["Reproductive Education | Red Ranch Dogs", "Read breeder education resources from Red Ranch Dogs."]],
  ["/guardian-program", ["Guardian Program | Red Ranch Dogs", "Learn about the Red Ranch Dogs guardian family program near Salado, Texas."]],
  ["/guardian-program/application", ["Guardian Application | Red Ranch Dogs", "Start the Red Ranch Dogs guardian family application."]],
  ["/guardian-program/current-guardian-opportunities", ["Guardian Opportunities | Red Ranch Dogs", "See current Red Ranch Dogs guardian family opportunities."]],
  ["/guardian-program/faq", ["Guardian FAQ | Red Ranch Dogs", "Read common questions about the Red Ranch Dogs guardian family program."]],
  ["/about", ["About Red Ranch Dogs", "Learn more about the Red Ranch Dogs family, team, reviews, and ways to contact us."]],
  ["/about/our-family", ["Our Family | Red Ranch Dogs", "Meet the family behind Red Ranch Dogs in Salado, Texas."]],
  ["/about/meet-the-team", ["Meet the Team | Red Ranch Dogs", "Meet the people helping keep puppy care, parent dog care, communication, and updates moving at Red Ranch Dogs."]],
  ["/about/reviews", ["Reviews | Red Ranch Dogs", "Read Red Ranch Dogs reviews and family experiences."]],
  ["/contact", ["Contact | Red Ranch Dogs", "Contact Red Ranch Dogs about puppies, current litters, waitlists, guardian families, or stud services."]],
  ["/privacy", ["Privacy Policy | Red Ranch Dogs", "Read the Red Ranch Dogs website privacy policy."]],
  ["/apply", ["Apply | Red Ranch Dogs", "Start the Red Ranch Dogs puppy application and waitlist process."]],
  ["/previous-litters-goldendoodles", ["Previous Goldendoodle Litters | Red Ranch Dogs", "Browse previous Red Ranch Dogs Goldendoodle litters."]],
  ["/previous-litters-bernedoodles", ["Previous Bernedoodle Litters | Red Ranch Dogs", "Browse previous Red Ranch Dogs Bernedoodle litters."]],
  ["/previous-litters-cavapoos", ["Previous Cavapoo Litters | Red Ranch Dogs", "Browse previous Red Ranch Dogs Cavapoo litters."]],
  ["/stop-the-marking", ["Stop the Marking | Red Ranch Dogs", "A Red Ranch Dogs resource page for dog marking guidance."]]
]);

function breedMeta(route) {
  const breed = breeds.find((item) => item.route === route);
  if (!breed) return null;
  return [
    `${breed.pluralName} in Texas | Red Ranch Dogs`,
    `${breed.pluralName} raised by Red Ranch Dogs for families in Austin, San Antonio, Dallas-Fort Worth, Houston, and Central Texas.`
  ];
}

function recordMeta(route) {
  const puppy = puppies.find((item) => `/puppies/${item.slug}` === route);
  if (puppy) {
    return [
      `${puppy.name} | ${puppy.breed} Puppy | Red Ranch Dogs`,
      `${puppy.name} is a ${puppy.gender || ""} ${puppy.breed} puppy from the ${puppy.litter} litter.`
    ];
  }

  const galleryLitter = litters.find((item) => `/litters/${item.slug}/past-puppies` === route);
  if (galleryLitter?.pastPuppyGallery?.images?.length) {
    return [
      `Past ${galleryLitter.breed} Puppies | ${galleryLitter.name} | Red Ranch Dogs`,
      `See past ${galleryLitter.breed} puppies from ${galleryLitter.name} at Red Ranch Dogs.`
    ];
  }

  const litter = litters.find((item) => `/litters/${item.slug}` === route);
  if (litter) {
    return [
      `${litter.name} | ${litter.breed} Litter | Red Ranch Dogs`,
      concise(litter.availabilitySummary || litter.description, `Follow the ${litter.name} ${litter.breed} litter from Red Ranch Dogs.`)
    ];
  }

  const parent = parents.find((item) => `/parents/${item.slug}` === route);
  if (parent) {
    return [
      `${parent.name} | Parent Dog | Red Ranch Dogs`,
      concise(parent.description, `${parent.name} is a Red Ranch Dogs ${parent.role || "parent dog"}.`)
    ];
  }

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
  const meta = recordMeta(route) || breedMeta(route) || staticMeta.get(route);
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

function applyMeta(html, route) {
  const { title, description } = metaFor(route);
  const canonical = routeUrl(route);
  const escapedTitle = escapeAttribute(title);
  const escapedDescription = escapeAttribute(description);
  const escapedCanonical = escapeAttribute(canonical);
  const article = articleForPath(route);
  const puppy = puppies.find((item) => `/puppies/${item.slug}` === route);
  const puppyLitter = litters.find((item) => puppy && item.slug === puppy.litterSlug);
  const product = puppyProductSchema(puppy, puppyLitter);
  const image = article ? new URL(resolveImageUrl(article.image), siteOrigin).href : logoImage;
  const imageAlt = article?.imageAlt || logoAlt;

  let output = html;
  output = output.replace(/<title>[\s\S]*?<\/title>/, () => `<title>${escapeText(title)}</title>`);
  output = upsertTag(output, /<meta\s+name="description"\s+content="[^"]*"\s*\/?>/i, `<meta name="description" content="${escapedDescription}" />`);
  output = upsertTag(output, /<link\s+rel="canonical"\s+href="[^"]*"\s*\/?>/i, `<link rel="canonical" href="${escapedCanonical}" />`);
  output = upsertTag(output, /<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/i, `<meta property="og:title" content="${escapedTitle}" />`);
  output = upsertTag(output, /<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/i, `<meta property="og:description" content="${escapedDescription}" />`);
  output = upsertTag(output, /<meta\s+property="og:url"\s+content="[^"]*"\s*\/?>/i, `<meta property="og:url" content="${escapedCanonical}" />`);
  output = upsertTag(output, /<meta\s+property="og:type"\s+content="[^"]*"\s*\/?>/i, `<meta property="og:type" content="${article ? "article" : "website"}" />`);
  output = upsertTag(output, /<meta\s+property="og:image"\s+content="[^"]*"\s*\/?>/i, `<meta property="og:image" content="${escapeAttribute(image)}" />`);
  output = upsertTag(output, /<meta\s+property="og:image:secure_url"\s+content="[^"]*"\s*\/?>/i, `<meta property="og:image:secure_url" content="${escapeAttribute(image)}" />`);
  output = upsertTag(output, /<meta\s+property="og:image:alt"\s+content="[^"]*"\s*\/?>/i, `<meta property="og:image:alt" content="${escapeAttribute(imageAlt)}" />`);
  output = upsertTag(output, /<meta\s+name="twitter:card"\s+content="[^"]*"\s*\/?>/i, `<meta name="twitter:card" content="summary_large_image" />`);
  output = upsertTag(output, /<meta\s+name="twitter:title"\s+content="[^"]*"\s*\/?>/i, `<meta name="twitter:title" content="${escapedTitle}" />`);
  output = upsertTag(output, /<meta\s+name="twitter:description"\s+content="[^"]*"\s*\/?>/i, `<meta name="twitter:description" content="${escapedDescription}" />`);
  output = upsertTag(output, /<meta\s+name="twitter:image"\s+content="[^"]*"\s*\/?>/i, `<meta name="twitter:image" content="${escapeAttribute(image)}" />`);
  output = upsertTag(output, /<meta\s+name="twitter:image:alt"\s+content="[^"]*"\s*\/?>/i, `<meta name="twitter:image:alt" content="${escapeAttribute(imageAlt)}" />`);
  const graph = [
    organizationSchema(),
    localBusinessSchema(),
    websiteSchema(),
    faqSchemaForPath(route, faqProfiles, breeds),
    product,
    route === guidePath || article ? guideSchema(article, siteOrigin) : null
  ].filter(Boolean);
  const schema = JSON.stringify({ "@context": "https://schema.org", "@graph": graph }).replace(/</g, "\\u003c");
  output = output.replace("</head>", () => `<script type="application/ld+json" data-schema="red-ranch-dogs-schema">${schema}</script></head>`);

  if (route === "/") {
    const preloads = [
      `<link rel="preload" as="image" href="${homeHeroImage.mobileAvif}" type="image/avif" media="(max-width: 760px)" fetchpriority="high" />`,
      `<link rel="preload" as="image" href="${homeHeroImage.avif}" type="image/avif" media="(width > 760px)" fetchpriority="high" />`
    ].join("\n    ");
    output = output.replace("</head>", `    ${preloads}\n  </head>`);
  }

  if (route === guidePath || article) {
    output = output.replace(/<link rel="stylesheet"[^>]+href="\/assets\/index-[^"]+\.css"[^>]*>/,
      (siteCss) => `<link rel="stylesheet" crossorigin href="/assets/${guideStylesheet}" />\n    ${siteCss}`);
    output = output.replace("</head>", `<link rel="modulepreload" crossorigin href="/assets/${guideChunk}" /></head>`);
    const link = (item) => `<a href="${escapeAttribute(item.href)}">${escapeText(item.label)}</a>`;
    const paragraphHtml = (paragraph) => {
      if (typeof paragraph === "string") return escapeText(paragraph);
      return paragraph.map((part) => {
        if (typeof part === "string") return escapeText(part);
        if (part.strong) return `<strong>${escapeText(part.strong)}</strong>`;
        return link(part);
      }).join("");
    };
    const articleHtml = article ? `<nav><a href="${guidePath}">Puppy Guide</a></nav><article><h1>${escapeText(article.title)}</h1><p>${escapeText(article.subtitle)}</p><p>${escapeText(article.intro)}</p>${article.sections.map((section) => `<section id="${section.id}"><h2>${escapeText(section.title)}</h2>${(section.paragraphs || []).map((paragraph) => `<p>${paragraphHtml(paragraph)}</p>`).join("")}${section.items ? `<ul>${section.items.map((text) => `<li>${escapeText(text)}</li>`).join("")}</ul>` : ""}${(section.links || []).map(link).join(" · ")}</section>`).join("")}${article.takeaway ? `<p>${escapeText(article.takeaway)}</p>` : ""}<h2>Sources &amp; further reading</h2><ul>${article.sources.map((source) => `<li>${link(source)}</li>`).join("")}</ul>${article.showHealthNote !== false ? "<p>General education, not individualized veterinary advice. Ask your veterinarian about your puppy’s health, nutrition and care.</p>" : ""}</article>` : `<h1>Puppy Guide</h1><p>${escapeText(guideMeta.description)}</p><h2>Choosing Your Puppy</h2><h2>Bringing Puppy Home</h2><h2>Care &amp; Training</h2>${guideArticles.map((item) => `<article><h2><a href="${articlePath(item)}">${escapeText(item.title)}</a></h2><p>${escapeText(item.description)}</p></article>`).join("")}`;
    output = output.replace('<div id="root"></div>', `<div id="root"><main class="puppy-guide guide-article-header">${articleHtml}</main></div>`);
  }
  if (route !== "/apply" && (product || article || route === guidePath || route === "/" || route.startsWith("/puppies/"))) {
    const applyHref = product ? `/apply?interest=${encodeURIComponent(puppy.slug)}` : "/apply";
    const applyLabel = product ? `Apply for ${puppy.name}` : "Apply for a Puppy";
    output = output.replace("</body>", () => `<noscript><nav aria-label="Puppy information"><a href="/puppies/available">Available Puppies</a> · <a href="/puppies/upcoming-litters">Upcoming Litters</a> · <a href="${applyHref}">${escapeText(applyLabel)}</a></nav></noscript></body>`);
  }
  return output;
}

function notFoundDocument(html) {
  return html
    .replace(/<title>[\s\S]*?<\/title>/, "<title>Page not found | Red Ranch Dogs</title>")
    .replace(/<meta\s+name="robots"[^>]*>/i, '<meta name="robots" content="noindex, follow" />')
    .replace(/<meta\s+property="og:url"[^>]*>/i, "")
    .replace("<body>", '<body data-route-status="404">')
    .replace('<div id="root"></div>', '<div id="root"></div><noscript><main><h1>Page not found</h1><p>That page may have moved.</p><a href="/puppies/available">Available Puppies</a> · <a href="/puppies/upcoming-litters">Upcoming Litters</a> · <a href="/apply">Apply for a Puppy</a> · <a href="/contact">Contact</a></main></noscript>');
}

const baseHtmlPath = path.join(distRoot, "index.html");
if (!fs.existsSync(baseHtmlPath)) {
  throw new Error("dist/index.html is missing. Run this script after vite build.");
}

const baseHtml = fs.readFileSync(baseHtmlPath, "utf8");
const assets = fs.readdirSync(path.join(distRoot, "assets"));
const guideStylesheet = assets.find((asset) => /^PuppyGuide-.+\.css$/.test(asset));
const guideChunk = assets.find((asset) => /^PuppyGuide-.+\.js$/.test(asset));
if (!guideStylesheet || !guideChunk) throw new Error("Missing built Puppy Guide assets.");

for (const route of canonicalRoutes) {
  const filePath = path.join(distRoot, routeDocument(route));
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, applyMeta(baseHtml, route));
}

fs.writeFileSync(path.join(distRoot, "404.html"), notFoundDocument(baseHtml));
console.log(`Generated ${canonicalRoutes.length} canonical route documents and the 404 recovery page in dist/.`);
