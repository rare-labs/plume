import assert from "node:assert/strict";
import test from "node:test";
import { RequestLedger } from "../measure/ledger.mjs";

function sent(ledger, requestId, url, type = "Script", extra = {}) {
  ledger.onRequestWillBeSent({ requestId, type, request: { url }, ...extra });
}
function response(ledger, requestId, headerBytes, type = "Script", mimeType = "text/javascript") {
  ledger.onResponseReceived({ requestId, type, response: { encodedDataLength: headerBytes, mimeType, headers: {} } });
}
function data(ledger, requestId, bytes) {
  ledger.onDataReceived({ requestId, encodedDataLength: bytes, dataLength: bytes });
}

test("a finished request is counted once, at its loadingFinished size", () => {
  const ledger = new RequestLedger();
  sent(ledger, "1", "https://a.test/app.js");
  response(ledger, "1", 300);
  data(ledger, "1", 4_000);
  data(ledger, "1", 6_000);
  ledger.onLoadingFinished({ requestId: "1", encodedDataLength: 10_300 });
  const { total, requests } = ledger.snapshot();
  assert.equal(total, 10_300);
  assert.equal(requests, 1);
});

test("bytes reported on the response event are not lost when dataReceived starts later", () => {
  const ledger = new RequestLedger();
  sent(ledger, "1", "https://a.test/big.js");
  response(ledger, "1", 26_136);
  data(ledger, "1", 270_025);
  ledger.onLoadingFinished({ requestId: "1", encodedDataLength: 296_161 });
  assert.equal(ledger.snapshot().total, 296_161);
});

test("an unfinished request counts what it received", () => {
  const ledger = new RequestLedger();
  sent(ledger, "1", "https://a.test/stream", "Fetch");
  response(ledger, "1", 200, "Fetch", "application/octet-stream");
  data(ledger, "1", 16_000);
  const snap = ledger.snapshot();
  assert.equal(snap.total, 16_200);
  assert.equal(snap.unfinished, 1);
  assert.equal(ledger.inFlight(), 1);
});

test("failed and cancelled requests count the bytes received", () => {
  const ledger = new RequestLedger();
  sent(ledger, "1", "https://a.test/video.mp4", "Media");
  response(ledger, "1", 1_000_000, "Media", "video/mp4");
  data(ledger, "1", 2_000_000);
  ledger.onLoadingFailed({ requestId: "1", errorText: "net::ERR_ABORTED", canceled: true });
  sent(ledger, "2", "https://a.test/broken.js");
  response(ledger, "2", 400);
  data(ledger, "2", 1_000);
  ledger.onLoadingFailed({ requestId: "2", errorText: "net::ERR_CONNECTION_RESET", canceled: false });
  const snap = ledger.snapshot();
  assert.equal(snap.total, 3_001_400);
  assert.equal(snap.mediaBytes, 3_000_000);
  assert.equal(ledger.inFlight(), 0);
});

test("data: URLs are excluded", () => {
  const ledger = new RequestLedger();
  sent(ledger, "1", "data:image/gif;base64,R0lGODlhAQABAAAAACw=", "Image");
  response(ledger, "1", 0, "Image", "image/gif");
  data(ledger, "1", 40);
  ledger.onLoadingFinished({ requestId: "1", encodedDataLength: 40 });
  sent(ledger, "2", "data:text/plain,never-finishes", "Fetch");
  const snap = ledger.snapshot();
  assert.equal(snap.total, 0);
  assert.equal(snap.requests, 0);
  assert.equal(ledger.inFlight(), 0);
});

test("each redirect hop adds its response size", () => {
  const ledger = new RequestLedger();
  sent(ledger, "1", "https://a.test/", "Document");
  sent(ledger, "1", "https://a.test/en", "Document", { redirectResponse: { encodedDataLength: 450 } });
  response(ledger, "1", 500, "Document", "text/html");
  ledger.onLoadingFinished({ requestId: "1", encodedDataLength: 20_000 });
  assert.equal(ledger.snapshot().total, 20_450);
});

test("nothing started or received after the cut-off counts", () => {
  const ledger = new RequestLedger();
  sent(ledger, "1", "https://a.test/stream", "Fetch");
  response(ledger, "1", 100, "Fetch");
  data(ledger, "1", 1_000);
  ledger.close();
  data(ledger, "1", 50_000);
  sent(ledger, "2", "https://a.test/late.js");
  ledger.onLoadingFinished({ requestId: "2", encodedDataLength: 9_999 });
  assert.equal(ledger.snapshot().total, 1_100);
});

test("media never holds up network quiet; third-party bytes are split out", () => {
  const ledger = new RequestLedger();
  sent(ledger, "1", "https://cdn.other.test/clip.mp4", "Media");
  response(ledger, "1", 300, "Media", "video/mp4");
  data(ledger, "1", 5_000);
  sent(ledger, "2", "https://www.a.test/app.js");
  response(ledger, "2", 300);
  ledger.onLoadingFinished({ requestId: "2", encodedDataLength: 1_300 });
  assert.equal(ledger.inFlight(), 0);
  const snap = ledger.snapshot((url) => !new URL(url).hostname.endsWith("a.test"));
  assert.equal(snap.thirdPartyBytes, 5_300);
  assert.deepEqual(snap.bytesByType, { Media: 5_300, Script: 1_300 });
});
