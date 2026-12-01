import assert from "node:assert/strict";
import test from "node:test";
import { formatMoney, formatSig } from "../src/lib/sig.mjs";

test("yearly figures use two significant figures in English and French", () => {
  assert.equal(formatSig(180.637, "en"), "180");
  assert.equal(formatSig(180.637, "fr"), "180");
  assert.equal(formatSig(46.56, "en"), "47");
  assert.equal(formatSig(46.56, "fr"), "47");
  assert.equal(formatSig(0.01234, "en"), "0.012");
  assert.equal(formatSig(0.01234, "fr"), "0,012");
  assert.equal(formatSig(315.87085414152, "en"), "320");
  assert.equal(formatSig(0.804147266, "en"), "0.80");
  assert.equal(formatSig(0.804147266, "fr"), "0,80");
});

test("per-payer money uses the same two significant figures", () => {
  assert.equal(formatMoney(46802.70116496, "en"), "$47,000");
  assert.equal(formatMoney(3707.045549856, "en"), "$3,700");
  assert.equal(formatMoney(46802.70116496, "fr"), "47\u00a0000\u00a0$");
  assert.equal(formatMoney(3707.045549856, "fr"), "3\u00a0700\u00a0$");
});
