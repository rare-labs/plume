import { readFile } from "node:fs/promises";
import Ajv from "ajv";

const pairs = [
  ["data/public/results.json", "data/schema/results.schema.json"],
  ["data/sites.json", "data/schema/sites.schema.json"],
];

const readJson = async (path) => JSON.parse(await readFile(new URL(`../${path}`, import.meta.url), "utf8"));

let failed = false;
for (const [dataPath, schemaPath] of pairs) {
  const ajv = new Ajv({ allErrors: true, strict: true });
  const validate = ajv.compile(await readJson(schemaPath));
  if (validate(await readJson(dataPath))) {
    console.log(`ok   ${dataPath} matches ${schemaPath}`);
    continue;
  }
  failed = true;
  console.error(`FAIL ${dataPath} does not match ${schemaPath}`);
  for (const error of validate.errors ?? []) {
    console.error(`  ${error.instancePath || "/"} ${error.message} ${JSON.stringify(error.params)}`);
  }
}

process.exit(failed ? 1 : 0);
