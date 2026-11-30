import { createServer } from "node:http";
import { readFileSync } from "node:fs";

const files = {
  "/": { name: "index.html", type: "text/html; charset=utf-8" },
  "/app.js": { name: "app.js", type: "text/javascript" },
  "/photo.jpg": { name: "photo.jpg", type: "image/jpeg" },
  "/clip.webm": { name: "clip.webm", type: "video/webm" },
};

/** Bytes the endpoint at /never sends before it hangs forever. */
export const NEVER_BYTES = 16_384;

export function fixtureFile(name) {
  return readFileSync(new URL(name, import.meta.url));
}

/**
 * Serves the heavy fixture without compression. Media honours Range requests.
 * Returns { url, close }.
 */
export function startFixtureServer() {
  const open = new Set();
  const server = createServer((request, response) => {
    const path = new URL(request.url, "http://x").pathname;
    response.setHeader("Cache-Control", "no-store");
    if (path === "/never") {
      response.writeHead(200, {
        "Content-Type": "application/octet-stream",
        "Content-Length": String(NEVER_BYTES * 4),
      });
      response.write(Buffer.alloc(NEVER_BYTES, 7));
      open.add(response);
      return;
    }
    const entry = files[path];
    if (!entry) {
      response.writeHead(404, { "Content-Type": "text/plain" });
      response.end();
      return;
    }
    const body = fixtureFile(entry.name);
    const range = /^bytes=(\d+)-(\d*)$/.exec(request.headers.range || "");
    if (range) {
      const start = Number(range[1]);
      const end = range[2] ? Math.min(Number(range[2]), body.length - 1) : body.length - 1;
      response.writeHead(206, {
        "Content-Type": entry.type,
        "Accept-Ranges": "bytes",
        "Content-Range": `bytes ${start}-${end}/${body.length}`,
        "Content-Length": String(end - start + 1),
      });
      response.end(body.subarray(start, end + 1));
      return;
    }
    response.writeHead(200, {
      "Content-Type": entry.type,
      "Content-Length": String(body.length),
      "Accept-Ranges": "bytes",
    });
    response.end(body);
  });
  server.on("connection", (socket) => open.add(socket));
  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address();
      resolve({
        url: `http://127.0.0.1:${port}/`,
        close: () =>
          new Promise((done) => {
            for (const handle of open) handle.destroy?.();
            server.close(() => done());
          }),
      });
    });
  });
}
