import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import * as protocol from "../measure/protocol.mjs";

const methods = readFileSync(new URL("../METHODS.md", import.meta.url), "utf8");

function leaves(value, path, out = new Map()) {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    for (const [key, child] of Object.entries(value)) leaves(child, `${path}.${key}`, out);
  } else {
    out.set(path, Array.isArray(value) ? value.join(" ") : String(value));
  }
  return out;
}

function documented() {
  const rows = new Map();
  for (const match of methods.matchAll(/^\|\s*`([A-Z_][A-Za-z_.]*)`\s*\|\s*`([^`]*)`\s*\|/gm))
    rows.set(match[1], match[2]);
  return rows;
}

test("METHODS.md documents every PLv1 constant with the value protocol.mjs exports", () => {
  const expected = new Map();
  for (const [name, value] of Object.entries(protocol.SNAPSHOT)) leaves(value, name, expected);
  const rows = documented();
  for (const [path, value] of expected) {
    assert.ok(rows.has(path), `${path} is missing from METHODS.md`);
    assert.equal(rows.get(path), value, `${path} differs between METHODS.md and protocol.mjs`);
  }
  for (const path of rows.keys())
    assert.ok(expected.has(path), `METHODS.md lists ${path}, which protocol.mjs does not export`);
});
