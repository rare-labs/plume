import { readdir, readFile } from "node:fs/promises";
import Ajv from "ajv";
import { checkResults } from "./results-check.mjs";

const readJson = async (path) => JSON.parse(await readFile(new URL(`../${path}`, import.meta.url), "utf8"));

let failed = false;
function report(dataPath, schemaPath, problems) {
  if (!problems.length) {
    console.log(`ok   ${dataPath} matches ${schemaPath}`);
    return;
  }
  failed = true;
  console.error(`FAIL ${dataPath} does not match ${schemaPath}`);
  for (const problem of problems) console.error(`  ${problem}`);
}

report(
  "data/public/results.json",
  "data/schema/results.schema.json",
  checkResults(await readJson("data/public/results.json")),
);

const ajv = new Ajv({ allErrors: true, strict: true, allowUnionTypes: true });
const validateSites = ajv.compile(await readJson("data/schema/sites.schema.json"));
report(
  "data/sites.json",
  "data/schema/sites.schema.json",
  validateSites(await readJson("data/sites.json"))
    ? []
    : (validateSites.errors ?? []).map(
        (error) => `${error.instancePath || "/"} ${error.message} ${JSON.stringify(error.params)}`,
      ),
);

const validateDiscovery = ajv.compile(await readJson("data/schema/discovery.schema.json"));
const discoveryFiles = (await readdir(new URL("../data/discovery", import.meta.url)))
  .filter((name) => /^candidates-\d{4}-\d{2}\.json$/.test(name))
  .sort();
for (const name of discoveryFiles) {
  const dataPath = `data/discovery/${name}`;
  report(
    dataPath,
    "data/schema/discovery.schema.json",
    validateDiscovery(await readJson(dataPath))
      ? []
      : (validateDiscovery.errors ?? []).map(
          (error) => `${error.instancePath || "/"} ${error.message} ${JSON.stringify(error.params)}`,
        ),
  );
}

process.exit(failed ? 1 : 0);
