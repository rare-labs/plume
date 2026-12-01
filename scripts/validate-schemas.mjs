import { readFile } from "node:fs/promises";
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

const ajv = new Ajv({ allErrors: true, strict: true });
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

process.exit(failed ? 1 : 0);
