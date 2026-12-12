import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath, URL } from "node:url";
import { articlePath, guideArticles } from "../src/data/puppyGuide.js";

const generator = fileURLToPath(new URL("./generate-website-qa-agent-report.mjs", import.meta.url));
const directory = "red-ranch-ecosystem-architect";
const controls = {
  "AGENT_REGISTRY.md": "| Website QA Agent | Website | Fictional test row |",
  "DATA_ACCESS_MATRIX.md": "| Public website content | Own |",
  "AUTOMATION_APPROVAL_MATRIX.md": "| Publish website change | Approval-required | Website |",
  "INFRASTRUCTURE_AND_OPERATIONS_BASELINE.md": "## Agent Audit Logs",
  "RED_RANCH_AGENT_OPERATING_MODEL.md": "No silent writes.",
  "WEEKLY_ECOSYSTEM_BRIEF_SPEC.md": "### Website",
  "BROWSER_TOOLING_POLICY.md": "Use the Codex in-app browser."
};

function fixture(t) {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "website-qa-"));
  t.after(() => fs.rmSync(home, { recursive: true, force: true }));
  const root = path.join(home, "checkout");
  const project = path.join(home, "Documents", "New project", directory);
  const write = (file, data) => {
    const target = path.resolve(root, file);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, typeof data === "string" ? data : JSON.stringify(data));
  };
  const references = Object.keys(controls).map(file => path.join(project, file));
  write("AGENTS.md", [...references, "red-ranch-ecosystem/SKILL.md"].join("\n"));
  write("package.json", { scripts: JSON.parse(fs.readFileSync(new URL("../package.json", import.meta.url))).scripts });
  write("src/App.jsx", '<LeadForm\n compact\n formType="application" /><a href="/terms.pdf">Terms</a>');
  write("src/PuppyGuide.jsx", "");
  write("src/data/puppyGuide.js", "");
  write("src/data/siteData.js", "");
  write("api/forms.js", 'const allowedForms = new Set(["application", "waitlist"]);');
  write("vercel.json", {});
  for (const key of ["parents", "previousLitters", "puppies", "waitlist"]) write("src/data/" + key + ".json", []);
  write("src/data/litters.json", [{ slug: "sample", pastPuppyGallery: { images: ["sample.jpg"] } }]);
  write("public/terms.pdf", "fixture");
  const sitemap = (...routes) => write("public/sitemap.xml",
    routes.map(route => "<loc>https://www.redranchdogs.com" + route + "</loc>").join("\n"));
  sitemap(articlePath(guideArticles[0]), "/litters/sample/past-puppies");
  function check(exit, ...args) {
    const run = spawnSync(process.execPath, [generator, ...args], { cwd: root, env: { HOME: home }, encoding: "utf8" });
    assert.equal(run.status, exit, run.stdout + run.stderr);
    return fs.readFileSync(path.join(root, "docs/WEBSITE_QA_AGENT_REPORT.md"), "utf8");
  }
  return { write, check, sitemap, project, root };
}

test("Separate the hosted check from a full review of one complete local source", (t) => {
  const { write, check, project } = fixture(t);
  assert.match(check(2), /Website QA Agent is registered \| UNAVAILABLE/);
  assert.match(check(0, "--repository-only"), /Website QA Agent is registered \| NOT RUN/);
  for (const [file, text] of Object.entries(controls)) write(path.join(project, file), text);
  assert.match(check(0), /Website QA Agent is registered \| PASS/);
  const sibling = "../" + directory + "/";
  write(sibling + "AGENT_REGISTRY.md", "");
  assert.match(check(1), /Website QA Agent is registered \| FAIL/);
  write(sibling + "AGENT_REGISTRY.md", controls["AGENT_REGISTRY.md"]);
  assert.match(check(2), /ownership boundary \| UNAVAILABLE/);
  write(sibling + "DATA_ACCESS_MATRIX.md", "| Public website content | Read |");
  assert.match(check(1, "--repository-only"), /ownership boundary \| FAIL/);
  write("AGENTS.md", "");
  assert.match(check(1), /Missing AGENTS.md references/);
});

test("Reject unknown guides, private or empty galleries, missing files and an absent form", (t) => {
  const { write, check, sitemap, root } = fixture(t);
  write("src/data/litters.json", [
    { slug: "private", visibility: "hidden", pastPuppyGallery: { images: ["one.jpg"] } },
    { slug: "sample", pastPuppyGallery: { images: [] } }
  ]);
  sitemap("/puppy-guide/not-registered", "/litters/private/past-puppies", "/litters/sample/past-puppies");
  write("src/App.jsx", '<LeadForm formType="contact"/><span formType="application"/><a href="/missing.pdf"/><a href="/outside.pdf"/>');
  fs.symlinkSync(path.join(root, "package.json"), path.join(root, "public/outside.pdf"));
  const report = check(1, "--repository-only");
  for (const route of ["/puppy-guide/not-registered", "/litters/private/past-puppies", "/litters/sample/past-puppies", "/missing.pdf", "/outside.pdf"]) {
    assert.ok(report.includes(route), route);
  }
  assert.match(report, /Allowed forms not rendered publicly: application/);
});
