import assert from "node:assert/strict";
import test from "node:test";

test("deliberately failing test to prove the test gate blocks", () => {
  assert.equal(1 + 1, 3);
});
