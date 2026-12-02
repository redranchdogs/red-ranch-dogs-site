import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { barnLitterBuildFailure, loadBarnLitterContent } from "./barn-litter-content.mjs";

// Only pass the public projection to the site build. The Barn credential is for this reader alone.
const env = { ...process.env };
for (const key of Object.keys(env)) {
  if (key.startsWith("BARN_LITTER_CONTENT_") || key === "RRD_BARN_LITTER_CONTENT_PATH") delete env[key];
}

let directory;
try {
  const publication = await loadBarnLitterContent();
  if (publication) {
    mkdirSync("output", { recursive: true });
    directory = mkdtempSync(join("output", "barn-litter-content-"));
    env.RRD_BARN_LITTER_CONTENT_PATH = join(directory, "publication.json");
    writeFileSync(env.RRD_BARN_LITTER_CONTENT_PATH, JSON.stringify(publication), { mode: 0o600 });
    console.log(`Prepared approved Barn content for ${publication.length} litter(s).`);
  }

  const result = spawnSync(process.execPath, [process.env.npm_execpath, "run", "build:site"], { env, stdio: "inherit" });
  if (result.error) throw result.error;
  process.exitCode = result.status ?? 1;
} catch (error) {
  console.error(`Website build stopped. ${barnLitterBuildFailure(error)}`);
  process.exitCode = 1;
} finally {
  if (directory) rmSync(directory, { recursive: true, force: true });
}
