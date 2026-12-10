import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import gulp from "gulp";
import paths from "../paths.cjs";

// Built from `featured` and `works_with` in the front matter of the
// integration docs on home-assistant.io
const SOURCE_URL = "https://www.home-assistant.io/integrations/data.json";

const TARGET = join(paths.build_dir, "integration_collections.json");

const COLLECTIONS = { featured: "featured", works_with: "wwha" };

gulp.task("gen-integration-collections", async () => {
  const response = await fetch(SOURCE_URL);
  if (!response.ok) {
    throw new Error(`Failed to fetch ${SOURCE_URL}: ${response.status}`);
  }

  const integrations = await response.json();
  const collections = {};
  for (const [collection, key] of Object.entries(COLLECTIONS)) {
    const domains = integrations
      .filter(
        (integration) =>
          integration[key] === true &&
          typeof integration.domain === "string" &&
          integration.domain
      )
      .map((integration) => integration.domain);
    if (!domains.length) {
      throw new Error(`No ${key} integrations found in ${SOURCE_URL}`);
    }
    collections[collection] = [...new Set(domains)].sort();
  }

  await mkdir(paths.build_dir, { recursive: true });
  await writeFile(TARGET, JSON.stringify(collections));
});
