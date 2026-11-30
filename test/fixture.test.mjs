import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import test from "node:test";
import { runPass } from "../measure/pass.mjs";
import { CHROME_FLAGS } from "../measure/protocol.mjs";
import { NEVER_BYTES, fixtureFile, startFixtureServer } from "./fixtures/heavy/server.mjs";

const chrome = [
  process.env.CHROME_PATH,
  "/usr/bin/google-chrome",
  "/usr/local/bin/google-chrome",
  "/usr/bin/chromium",
].find((path) => path && existsSync(path));

/** Status line and headers of each response; the fixture server sends about 200 bytes. */
const HEADER_ALLOWANCE_PER_RESPONSE = 300;
const RESPONSES = 5;

test(
  "heavy fixture: autoplay video, lazy image and a never-ending request",
  { skip: !chrome && "Chrome not found", timeout: 120_000 },
  async () => {
    const { default: puppeteer } = await import("puppeteer-core");
    const server = await startFixtureServer();
    const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: CHROME_FLAGS });
    try {
      const result = await runPass(browser, server.url, { profile: "desktop" });
      const bodies = ["index.html", "app.js", "photo.jpg", "clip.webm"].reduce(
        (sum, name) => sum + fixtureFile(name).length,
        0,
      );
      const expected = bodies + NEVER_BYTES + HEADER_ALLOWANCE_PER_RESPONSE * RESPONSES;
      const error = Math.abs(result.total - expected) / expected;
      assert.ok(error <= 0.02, `total ${result.total} vs expected ${expected} (${(error * 100).toFixed(2)} %)`);
      assert.ok(fixtureFile("clip.webm").length >= 2_000_000);
      assert.ok(result.mediaBytes >= fixtureFile("clip.webm").length, "video counted");
      assert.ok(
        result.bytesByType.Image >= fixtureFile("photo.jpg").length,
        "lazy image below the fold counted after scrolling",
      );
      assert.ok(result.bytesByType.Fetch > NEVER_BYTES * 0.9, "never-ending request counts what it received");
      assert.equal(result.requests, RESPONSES, "data: image excluded");
      assert.equal(result.cutoff, "cap20");
      assert.ok(result.durationMs <= 30_500);
    } finally {
      await browser.close();
      await server.close();
    }
  },
);
