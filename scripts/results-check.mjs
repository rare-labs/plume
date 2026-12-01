import { readFileSync } from "node:fs";
import Ajv from "ajv";

const schema = JSON.parse(readFileSync(new URL("../data/schema/results.schema.json", import.meta.url), "utf8"));

/** JSON pointers of every number that is not the `value` of a `{ value, status, source }` object. */
export function findBareNumbers(input, path = "") {
  if (typeof input === "number") return [path || "/"];
  if (Array.isArray(input)) return input.flatMap((item, index) => findBareNumbers(item, `${path}/${index}`));
  if (input && typeof input === "object") {
    const isLabelled = "value" in input && "status" in input && "source" in input;
    return Object.entries(input).flatMap(([key, value]) =>
      isLabelled && key === "value" ? [] : findBareNumbers(value, `${path}/${key}`),
    );
  }
  return [];
}

/** @returns {string[]} problems; empty when results.json is valid */
export function checkResults(results) {
  const ajv = new Ajv({ allErrors: true, strict: true });
  const validate = ajv.compile(schema);
  const problems = validate(results)
    ? []
    : (validate.errors ?? []).map(
        (error) => `${error.instancePath || "/"} ${error.message} ${JSON.stringify(error.params)}`,
      );
  for (const pointer of findBareNumbers(results)) problems.push(`${pointer} is a number without a status`);
  return problems;
}
