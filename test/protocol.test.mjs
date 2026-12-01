import assert from "node:assert/strict";
import test from "node:test";
import { RequestLedger } from "../measure/ledger.mjs";
import { classifyBotWall, summarizePasses, waitForQuiet } from "../measure/pass.mjs";
import { createServer } from "node:http";
import {
  DEFAULT_UA,
  END_OF_LOAD,
  PASSES,
  PROTOCOL,
  decideCutoff,
  isSplit,
  median,
  needsExtraPasses,
  spread,
  userAgentFor,
} from "../measure/protocol.mjs";
import { fetchRobots, isAllowed, parseRobots } from "../measure/robots.mjs";

function fakeClock(start = 0) {
  const clock = { t: start, now: () => clock.t, sleep: async (ms) => void (clock.t += ms) };
  return clock;
}

test("protocol is versioned", () => {
  assert.equal(PROTOCOL, "PLv1");
});

test("median of 3 and of 5", () => {
  assert.equal(median([300, 100, 200]), 200);
  assert.equal(median([5, 1, 4, 2, 3]), 3);
  assert.equal(median([]), null);
});

test("spread is (max − min) / median", () => {
  assert.equal(spread([90, 100, 110]), 0.2);
  assert.equal(spread([100, 100, 100]), 0);
});

test("spread above 0.15 triggers two extra passes and marks the page unstable", () => {
  assert.equal(needsExtraPasses([100, 100, 115]), false);
  assert.equal(needsExtraPasses([100, 100, 116]), true);
  const pass = (total) => ({ ok: true, total, mediaBytes: 0, thirdPartyBytes: 0, requests: 1, cutoff: "quiet" });
  const summary = summarizePasses(
    "https://a.test/",
    [100, 100, 150, 101, 99].map((total) => pass(total * 1000)),
    true,
  );
  assert.equal(summary.passCount, PASSES.base + PASSES.extra);
  assert.equal(summary.total, 100_000);
  assert.equal(summary.unstable, true);
});

test("cut-off reasons", () => {
  assert.equal(decideCutoff({ settle: "quiet", afterScroll: "quiet" }), "quiet");
  assert.equal(decideCutoff({ settle: "cap", afterScroll: "quiet" }), "cap20");
  assert.equal(decideCutoff({ settle: "cap", afterScroll: "cap30" }), "cap20");
  assert.equal(decideCutoff({ settle: "quiet", afterScroll: "cap10" }), "cap30");
  assert.equal(decideCutoff({ settle: "quiet", afterScroll: "cap30" }), "cap30");
});

test("network quiet needs 2 s with nothing in flight", async () => {
  const ledger = new RequestLedger();
  const clock = fakeClock();
  ledger.onRequestWillBeSent({ requestId: "1", type: "Script", request: { url: "https://a.test/a.js" } });
  const finishAt = 700;
  const original = clock.sleep;
  clock.sleep = async (ms) => {
    await original(ms);
    if (clock.t >= finishAt) ledger.onLoadingFinished({ requestId: "1", encodedDataLength: 10 });
  };
  const result = await waitForQuiet(ledger, { until: END_OF_LOAD.settleCapMs, clock });
  assert.equal(result, "quiet");
  assert.equal(clock.t, finishAt + END_OF_LOAD.quietMs);
});

test("a request that never completes ends the wait at the cap", async () => {
  const ledger = new RequestLedger();
  const clock = fakeClock();
  ledger.onRequestWillBeSent({ requestId: "1", type: "Fetch", request: { url: "https://a.test/never" } });
  const result = await waitForQuiet(ledger, { until: END_OF_LOAD.settleCapMs, clock });
  assert.equal(result, "cap");
  assert.equal(clock.t, END_OF_LOAD.settleCapMs);
});

test("PlumeBot appends its token to the Chrome user agent", () => {
  assert.match(userAgentFor("desktop", "chrome", "Chrome/157.0.8103.50"), /Chrome\/157\.0\.0\.0 Safari\/537\.36$/);
  assert.match(
    userAgentFor("mobile", "plumebot", "Chrome/157.0.8103.50"),
    /Mobile Safari\/537\.36 PlumeBot\/1\.0 \(\+https:\/\/github\.com\/rare-labs\/plume\/blob\/main\/METHODS\.md#plumebot\)$/,
  );
});

test("robots.txt: specific group wins, longest rule wins, Allow wins ties", () => {
  const robots = parseRobots(`
User-agent: *
Disallow: /private
Allow: /private/press

User-agent: PlumeBot
Disallow: /search$
Disallow: /*.pdf
`);
  const plume = "Mozilla/5.0 Chrome/157.0.0.0 PlumeBot/1.0";
  assert.equal(isAllowed(robots, plume, "https://a.test/private/x"), true);
  assert.equal(isAllowed(robots, plume, "https://a.test/search"), false);
  assert.equal(isAllowed(robots, plume, "https://a.test/search/results"), true);
  assert.equal(isAllowed(robots, plume, "https://a.test/report.pdf"), false);
  const other = "Mozilla/5.0 Chrome/157.0.0.0";
  assert.equal(isAllowed(robots, other, "https://a.test/private/x"), false);
  assert.equal(isAllowed(robots, other, "https://a.test/private/press"), true);
  assert.equal(isAllowed(parseRobots(""), plume, "https://a.test/"), true);
});

test("PlumeBot is the default crawler identity", () => {
  assert.equal(DEFAULT_UA, "plumebot");
});

test("robots.txt fetch: 404 allows everything, 5xx disallows everything, the bot sends its user agent", async () => {
  let status = 200;
  let seenAgent = null;
  const server = createServer((request, response) => {
    seenAgent = request.headers["user-agent"];
    response.writeHead(status, { "Content-Type": "text/plain" });
    response.end("User-agent: PlumeBot\nDisallow: /private\nSitemap: https://cdn.test/sitemap.xml\n");
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const agent = "Mozilla/5.0 Chrome/157.0.0.0 PlumeBot/1.0";
  try {
    const read = await fetchRobots(origin, agent);
    assert.equal(read.status, "read");
    assert.equal(seenAgent, agent);
    assert.equal(isAllowed(read.groups, agent, `${origin}/private/x`), false);
    assert.equal(isAllowed(read.groups, agent, `${origin}/about`), true);
    assert.deepEqual(read.sitemaps, ["https://cdn.test/sitemap.xml"]);
    status = 404;
    const missing = await fetchRobots(origin, agent);
    assert.equal(isAllowed(missing.groups, agent, `${origin}/private/x`), true);
    assert.deepEqual(missing.sitemaps, []);
    status = 503;
    const down = await fetchRobots(origin, agent);
    assert.equal(isAllowed(down.groups, agent, `${origin}/`), false);
  } finally {
    server.close();
  }
});

test("bot walls are recognised only when the page has no real content", () => {
  const challenge =
    '<html><head><meta name="robots" content="noindex"></head><body><iframe src="/_Incapsula_Resource?SWUDNSAI=31"></iframe></body></html>';
  assert.equal(classifyBotWall({ html: challenge, linkCount: 0, textLength: 0 }), "imperva");
  assert.equal(
    classifyBotWall({ headers: { "cf-mitigated": "challenge" }, linkCount: 0, textLength: 40 }),
    "cloudflare",
  );
  assert.equal(classifyBotWall({ html: '<script src="https://ct.captcha-delivery.com/c.js"></script>' }), "datadome");
  const realPageViaImperva = {
    html: '<script src="/_Incapsula_Resource?SWJIYLWA=1"></script>',
    linkCount: 55,
    textLength: 9_000,
  };
  assert.equal(classifyBotWall(realPageViaImperva), null);
  assert.equal(classifyBotWall({ html: "<p>Coming soon</p>", linkCount: 0, textLength: 11 }), null);
});

test("a page that serves two versions is split; a single outlier pass is not", () => {
  // hopper.com/deals/flights, December 2026: "No Flight Deals Available" vs ~200 deal images.
  assert.equal(isSplit([4_203_366, 4_204_690, 12_453_801, 12_461_200, 12_418_132]), true);
  assert.equal(isSplit([4_211_153, 9_623_840, 4_193_939, 4_211_186, 9_625_778]), true);
  // One heavy pass: the median already ignores it (dialogue.co/en/our-clients, mcgill.ca).
  assert.equal(isSplit([10_797_370, 2_374_384, 2_371_870, 2_317_799, 2_371_828]), false);
  assert.equal(isSplit([1_089_296, 1_135_234, 1_952_822, 1_135_435, 1_135_230]), false);
  // Only three passes: never split, the extra passes have not run.
  assert.equal(isSplit([4_200_000, 12_400_000, 12_400_000]), false);
  assert.equal(PASSES.splitMinSide, 2);
});

test("summarizePasses flags a split page", () => {
  const pass = (total) => ({ ok: true, total, mediaBytes: 0, thirdPartyBytes: 0, requests: 10, cutoff: "quiet" });
  const split = summarizePasses("https://example.test/", [4e6, 4e6, 12e6, 12e6, 12e6].map(pass), true);
  assert.equal(split.split, true);
  const steady = summarizePasses("https://example.test/", [4e6, 4e6, 4e6].map(pass), false);
  assert.equal(steady.split, false);
});
