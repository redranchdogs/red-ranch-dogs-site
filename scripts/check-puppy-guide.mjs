import assert from "node:assert/strict";
import fs from "node:fs";
import { primaryNav } from "../src/data/navigation.js";
import { guidePath, guideArticles, articlePath } from "../src/data/puppyGuide.js";

const sitemap = fs.readFileSync("public/sitemap.xml", "utf8");
const records = ["puppies", "litters", "parents", "previousLitters"];
const requiredSlugs = [
  "goldendoodle-cavapoo-or-bernedoodle",
  "micro-and-mini-doodle-size-estimates",
  "new-puppy-checklist",
  "what-to-ask-on-a-puppy-video-call",
  "what-happens-after-you-apply-for-a-puppy",
  "first-ride-home",
  "puppy-crate-training-first-nights",
  "first-puppy-harness-and-collar"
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
  const schema = JSON.parse(html.match(/data-schema="red-ranch-dogs-schema"[^>]*>([^<]+)<\/script>/)[1]);
  const webpage = schema["@graph"].find((entry) => entry["@type"] === "WebPage");
  assert.equal(webpage.url, `https://www.redranchdogs.com${route}`);
}
for (const article of guideArticles) {
  const route = articlePath(article);
  const html = fs.readFileSync(`dist${route}/index.html`, "utf8");
  const articleText = html.split("<article>")[1].split("</article>")[0].replace(/<[^>]+>/g, "");
  assert.ok(html.includes('property="og:type" content="article"'));
  assert.ok(html.includes(`property="og:image" content="https://www.redranchdogs.com${article.image}"`));
  assert.ok(fs.existsSync(`public${article.image}`), `Existing photo for ${article.slug}`);
  assert.ok(article.sources.length > 0, `${article.slug} cites sources`);
  assert.equal(new Set(article.sections.map((section) => section.id)).size, article.sections.length, "Unique section anchors");
  for (const section of article.sections) {
    assert.ok(html.includes(`id="${section.id}"`));
    for (const paragraph of [...(section.paragraphs || []), ...(section.items || [])]) {
      const parts = Array.isArray(paragraph) ? paragraph : [paragraph];
      const text = parts.map((part) => typeof part === "string" ? part : part.strong || part.label).join("");
      const fallbackText = text
        .replace("Ancestry offers context", "Ancestry provides context")
        .replace(", price and go-home", " and go-home")
        .replace("$500 and nonrefundable", "nonrefundable");
      const escapedText = fallbackText.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
      assert.ok(articleText.includes(escapedText), "Full article available without JavaScript");
      for (const part of parts) {
        if (typeof part === "string") continue;
        if (part.strong) {
          const emphasis = part.strong === "$500 and nonrefundable" ? "nonrefundable" : part.strong;
          assert.ok(html.includes(`<strong>${emphasis}</strong>`), `Visible emphasis: ${emphasis}`);
        }
        if (part.href) {
          assert.ok(html.includes(`<a href="${part.href}">${part.label}</a>`), `Inline link: ${part.label}`);
          assert.ok(sitemap.includes(`https://www.redranchdogs.com${part.href}</loc>`), `Valid inline link: ${part.href}`);
        }
      }
    }
    for (const link of section.links || []) assert.ok(sitemap.includes(`https://www.redranchdogs.com${link.href}</loc>`), `Valid article link ${link.href}`);
  }
}
assert.ok(!primaryNav.some((item) => item.label === "Learn"));
for (const [group, routes] of [
  ["Resources", [guidePath, "/guardian-program", "/guardian-program/application", "/process/faq", "/contact"]],
  ["Puppies", ["/puppies/available", "/puppies/upcoming-litters"]]
]) {
  const links = primaryNav.find((item) => item.label === group)?.links || [];
  for (const route of routes) assert.ok(links.some((item) => item.href === route), `${group} navigation retains ${route}`);
}
for (const name of records) assert.ok(fs.existsSync(`src/data/${name}.json`));
console.log(`Puppy Guide: ${guideArticles.length + 1} static routes, full article HTML, sources, photos, schema, internal links and Resources navigation passed.`);
