import { readFileSync } from "node:fs";
import { catalog } from "./accuracy/catalog.mjs";
import { inspectCrawlers } from "./accuracy/crawlers.mjs";
import { policyFindings } from "./accuracy/copy.mjs";
import { inspectPages } from "./accuracy/pages.mjs";
import { renderOffline } from "./accuracy/render.mjs";
import { agreementPlainText } from "../src/studAgreementContract.js";

function check() {
  const read = file => readFileSync(new URL("../" + file, import.meta.url), "utf8");
  const data = {};
  for (const name of ["puppies", "litters", "previousLitters", "breeds", "pricing"]) {
    data[name] = JSON.parse(read("src/data/" + name + ".json"));
  }
  const findings = new Set();
  const report = (where, reason) => findings.add(where + " | " + reason);
  const model = catalog(data, report);
  const locations = [...read("public/sitemap.xml").matchAll(/<loc>(.*?)<\/loc>/g)].map(m => m[1]);
  data.routes = locations.filter(url => /^https:\/\/www\.redranchdogs\.com\/[a-z0-9/-]*$/.test(url))
    .map(url => new URL(url).pathname);
  if (!locations.length || data.routes.length !== locations.length) report("sitemap.xml", "Verify the public route list.");
  inspectCrawlers(model, { "llms.txt": read("public/llms.txt"), "llms-full.txt": read("public/llms-full.txt") }, report);
  policyFindings(agreementPlainText(), ["stud"]).forEach(reason => report("Stud agreement", reason));
  return renderOffline((render, faqs) => {
    policyFindings(faqs.flat().join("\n"), ["waitlist", "travel"]).forEach(reason => report("Fallback FAQs", reason));
    const pages = inspectPages(render, model, data, report);
    const ranked = model.puppies.filter(p => p.birthOrder != null).length;
    console.log(`Offline website accuracy: ${pages} rendered states, ${model.puppies.length} public puppies, ${model.available.length} available, ${model.litters.length} public litter records, ${model.archive.length} archive entries.`);
    console.log(`Birth order: ${ranked} ranked puppies. ${model.puppies.length - ranked} rely on historical roster order.`);
    if (findings.size) {
      console.error(`Review ${findings.size} finding(s) with the website owner. No records changed.`);
      for (const finding of findings) console.error("- " + finding);
      process.exitCode = 1;
    } else {
      console.log("PASS. Checked repository records and rendered copy only.");
    }
  });
}

try {
  await check();
} catch (error) {
  // Source text and stack traces can include private fields. Fail closed.
  console.error("Website accuracy check incomplete. Verify local dependencies, JSON and page rendering.", error.name);
  process.exitCode = 2;
}
