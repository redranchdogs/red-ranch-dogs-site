import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { loadBarnAvailabilityPublication } from "./barn-availability-publication.mjs";

const env = { ...process.env };
delete env.RRD_AVAILABILITY_PUBLICATION_PATH;
delete env.BARN_AVAILABILITY_URL;
delete env.BARN_AVAILABILITY_TOKEN;
let publication;
try {
  publication = await loadBarnAvailabilityPublication();
} catch {
  // The original error can contain private configuration or upstream content.
  console.warn("Barn availability is unavailable. Building with the existing website data.");
}

let directory;
try {
  if (publication) {
    mkdirSync("output", { recursive: true });
    directory = mkdtempSync(join("output", "availability-build-"));
    env.RRD_AVAILABILITY_PUBLICATION_PATH = join(directory, "publication.json");
    writeFileSync(env.RRD_AVAILABILITY_PUBLICATION_PATH, JSON.stringify(publication));
    console.log(`Barn availability publication prepared for ${publication.litters.length} litters and ${publication.puppies.length} puppies.`);
  }

  const result = spawnSync(process.execPath, [process.env.npm_execpath, "run", "build:site"], { env, stdio: "inherit" });
  if (result.error) throw result.error;
  process.exitCode = result.status ?? 1;
} finally {
  if (directory) rmSync(directory, { recursive: true, force: true });
}
