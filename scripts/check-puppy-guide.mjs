import assert from "node:assert/strict";
import fs from "node:fs";
import sharp from "sharp";
import { guidePath, guideArticles, articlePath } from "../src/data/puppyGuide.js";

const sitemap = fs.readFileSync("public/sitemap.xml", "utf8");
const app = fs.readFileSync("src/App.jsx", "utf8");
const records = ["puppies", "litters", "parents", "previousLitters"];
const requiredSlugs = [
  "goldendoodle-cavapoo-or-bernedoodle",
  "micro-and-mini-doodle-size-estimates",
  "new-puppy-checklist",
  "what-to-ask-on-a-puppy-video-call",
  "what-happens-after-you-apply-for-a-puppy",
  "first-ride-home"
];
for (const slug of requiredSlugs) {
  assert.ok(guideArticles.some((article) => article.slug === slug), `Published guide retained: ${slug}`);
}
assert.equal(new Set(guideArticles.map((article) => article.slug)).size, guideArticles.length, "Unique article routes");
for (const route of [guidePath, ...guideArticles.map(articlePath)]) {
  assert.ok(sitemap.includes(`https://www.redranchdogs.com${route}</loc>`), `${route} is in sitemap`);
  const html = fs.readFileSync(`dist${route}/index.html`, "utf8");
  assert.ok(html.includes(`<link rel="canonical" href="https://www.redranchdogs.com${route}"`), `${route} has canonical`);
  assert.equal([...html.matchAll(/<h1[ >]/g)].length, 1, `${route} has one build-time H1`);
  const schema = JSON.parse(html.match(/data-schema="red-ranch-dogs-schema">([^<]+)<\/script>/)[1]);
  const articleSchema = schema["@graph"].find((node) => node.mainEntityOfPage === `https://www.redranchdogs.com${route}`);
  assert.ok(articleSchema, `${route} describes the guide in the page graph`);
}
for (const article of guideArticles) {
  const route = articlePath(article);
  const html = fs.readFileSync(`dist${route}/index.html`, "utf8");
  const articleText = html.match(/<article class="guide-article-body">([\s\S]*?)<\/article>/)[1].replace(/<[^>]+>/g, "");
  assert.ok(html.includes('property="og:type" content="article"'));
  assert.ok(html.includes(`property="og:image" content="https://www.redranchdogs.com${article.image}"`));
  assert.ok(fs.existsSync(`public${article.image}`), `Existing photo for ${article.slug}`);
  const photo = html.match(/<img class="guide-article-photo" [^>]+>/)[0];
  const { autoOrient } = await sharp(`public${article.image}`).metadata();
  assert.ok(photo.includes(`width="${autoOrient.width}" height="${autoOrient.height}"`), `Intrinsic photo dimensions for ${article.slug}`);
  assert.ok(article.sources.length > 0, `${article.slug} cites sources`);
  assert.equal(new Set(article.sections.map((section) => section.id)).size, article.sections.length, "Unique section anchors");
  for (const section of article.sections) {
    assert.ok(html.includes(`id="${section.id}"`));
    for (const paragraph of [...(section.paragraphs || []), ...(section.items || [])]) {
      const parts = Array.isArray(paragraph) ? paragraph : [paragraph];
      const text = parts.map((part) => typeof part === "string" ? part : part.strong || part.label).join("");
      const escapedText = text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;").replaceAll("'", "&#x27;");
      assert.ok(articleText.includes(escapedText), "Full article available without JavaScript");
      for (const part of parts) {
        if (typeof part === "string") continue;
        if (part.strong) assert.ok(html.includes(`<strong>${part.strong}</strong>`), `Visible emphasis: ${part.strong}`);
        if (part.href) {
          assert.ok(html.includes(`<a href="${part.href}">${part.label}</a>`), `Inline link: ${part.label}`);
          assert.ok(sitemap.includes(`https://www.redranchdogs.com${part.href}</loc>`), `Valid inline link: ${part.href}`);
        }
      }
    }
    for (const link of section.links || []) assert.ok(sitemap.includes(`https://www.redranchdogs.com${link.href}</loc>`), `Valid article link ${link.href}`);
  }
}
const nav = app.slice(app.indexOf("const primaryNav = ["), app.indexOf("const mobilePrimaryNav"));
assert.ok(nav.includes('label: "Resources"'));
assert.ok(!nav.includes('label: "Learn"'));
for (const route of [guidePath, "/guardian-program", "/guardian-program/application", "/process/faq", "/contact", "/puppies/available", "/puppies/upcoming-litters"]) assert.ok(nav.includes(`href: "${route}"`), `Navigation retains ${route}`);
for (const name of records) assert.ok(fs.existsSync(`src/data/${name}.json`));
console.log(`Puppy Guide: ${guideArticles.length + 1} static routes, full article HTML, sources, photos, schema, internal links and Resources navigation passed.`);
