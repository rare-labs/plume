import { isMediaRequest } from "./protocol.mjs";

/**
 * Counts the bytes of one page load from CDP Network events.
 * A request costs max(loadingFinished.encodedDataLength, response headers + Σ dataReceived),
 * so requests that never finish, fail or are cancelled still count what arrived.
 * Each redirect hop adds its own response size. data: URLs cost nothing.
 * After close(), events are ignored: nothing started or received after the cut-off counts.
 */
export class RequestLedger {
  constructor() {
    this.requests = new Map();
    this.closed = false;
    this.documentHeaders = null;
  }

  onRequestWillBeSent(event, at = 0) {
    if (this.closed) return;
    const existing = this.requests.get(event.requestId);
    if (existing && event.redirectResponse) {
      existing.redirectBytes += event.redirectResponse.encodedDataLength || 0;
      existing.url = event.request.url;
      return;
    }
    this.requests.set(event.requestId, {
      url: event.request.url,
      type: event.type || "Other",
      mimeType: "",
      startedAt: at,
      headerBytes: 0,
      received: 0,
      finished: null,
      redirectBytes: 0,
      failed: false,
      canceled: false,
      done: false,
    });
  }

  onResponseReceived(event) {
    if (this.closed) return;
    const request = this.requests.get(event.requestId);
    if (!request) return;
    request.type = event.type || request.type;
    request.mimeType = event.response?.mimeType || "";
    request.headerBytes = event.response?.encodedDataLength || 0;
    if (!this.documentHeaders && event.type === "Document") this.documentHeaders = event.response?.headers || {};
  }

  onDataReceived(event) {
    if (this.closed) return;
    const request = this.requests.get(event.requestId);
    if (request && event.encodedDataLength > 0) request.received += event.encodedDataLength;
  }

  onLoadingFinished(event) {
    if (this.closed) return;
    const request = this.requests.get(event.requestId);
    if (!request) return;
    request.finished = event.encodedDataLength || 0;
    request.done = true;
  }

  onLoadingFailed(event) {
    if (this.closed) return;
    const request = this.requests.get(event.requestId);
    if (!request) return;
    request.failed = true;
    request.canceled = Boolean(event.canceled);
    request.done = true;
  }

  attach(client, now) {
    client.on("Network.requestWillBeSent", (event) => this.onRequestWillBeSent(event, now()));
    client.on("Network.responseReceived", (event) => this.onResponseReceived(event));
    client.on("Network.dataReceived", (event) => this.onDataReceived(event));
    client.on("Network.loadingFinished", (event) => this.onLoadingFinished(event));
    client.on("Network.loadingFailed", (event) => this.onLoadingFailed(event));
  }

  close() {
    this.closed = true;
  }

  /** Requests still open, media excluded: media streams never go quiet. */
  inFlight() {
    let count = 0;
    for (const request of this.requests.values()) {
      if (!request.done && !isDataUrl(request.url) && !isMediaRequest(request)) count += 1;
    }
    return count;
  }

  static bytesOf(request) {
    return request.redirectBytes + Math.max(request.finished ?? 0, request.headerBytes + request.received);
  }

  /** @param {(url: string) => boolean} isThirdParty */
  snapshot(isThirdParty = () => false) {
    const bytesByType = {};
    let total = 0;
    let mediaBytes = 0;
    let thirdPartyBytes = 0;
    let requests = 0;
    let unfinished = 0;
    for (const request of this.requests.values()) {
      if (isDataUrl(request.url)) continue;
      const bytes = RequestLedger.bytesOf(request);
      requests += 1;
      total += bytes;
      bytesByType[request.type] = (bytesByType[request.type] || 0) + bytes;
      if (isMediaRequest(request)) mediaBytes += bytes;
      if (isThirdParty(request.url)) thirdPartyBytes += bytes;
      if (!request.done || request.failed) unfinished += 1;
    }
    return { total, bytesByType, mediaBytes, thirdPartyBytes, requests, unfinished };
  }
}

function isDataUrl(url) {
  return url.startsWith("data:");
}
