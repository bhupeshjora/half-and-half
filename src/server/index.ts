import express from "express";
import { createServer } from "http";
import path from "path";
import { fileURLToPath } from "url";
import { WebSocketServer } from "ws";
import { MATCH_TIMEOUT_MS, ROUND_MS } from "../shared/types.js";
import { detectCountry } from "./country.js";
import { Hub } from "./hub.js";

const port = Number(process.env.PORT) || 3000;
const matchTimeoutMs = Number(process.env.MATCH_TIMEOUT_MS) || MATCH_TIMEOUT_MS;
const roundMs = Number(process.env.ROUND_MS) || ROUND_MS;

const app = express();
app.disable("x-powered-by");
const server = createServer(app);
const wss = new WebSocketServer({
  server,
  path: "/ws",
  maxPayload: 1_000_000,
  // zlib on every small JSON frame dominates CPU once thousands of sockets are open.
  perMessageDeflate: false,
  clientTracking: false,
});
const hub = new Hub(matchTimeoutMs, roundMs);
hub.start();

app.get("/api/health", (_req, res) => {
  res.writeHead(200, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
  });
  res.end(`{"ok":true,"online":${hub.online}}`);
});

app.get("/api/country", (req, res) => {
  res.json({ country: detectCountry(req.headers) });
});

wss.on("connection", (ws, req) => {
  const country = detectCountry(req.headers);
  const id = hub.connect(ws, country);
  ws.on("message", (data) => {
    try {
      hub.onMessage(id, typeof data === "string" ? data : data.toString());
    } catch {
      // onMessage isolates client frames; this keeps a listener throw off the process.
    }
  });
  ws.on("close", () => hub.disconnect(id));
  ws.on("pong", () => hub.touch(id));
  ws.on("error", () => hub.disconnect(id));
});

async function attachFrontend(): Promise<void> {
  if (process.env.NODE_ENV === "production") {
    const clientDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "client");
    app.use(
      express.static(clientDir, {
        index: false,
        etag: true,
        maxAge: "1h",
        setHeaders(res, filePath) {
          if (filePath.split(path.sep).includes("assets")) {
            res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
          }
        },
      }),
    );
    app.use((req, res, next) => {
      if (req.method !== "GET" || req.path.startsWith("/api") || req.path.startsWith("/ws")) return next();
      res.setHeader("Cache-Control", "no-cache");
      res.sendFile(path.join(clientDir, "index.html"));
    });
    return;
  }

  const { createServer: createViteServer } = await import("vite");
  const vite = await createViteServer({
    root: process.cwd(),
    appType: "spa",
    server: { middlewareMode: true, hmr: { server } },
  });
  app.use(vite.middlewares);
}

await attachFrontend();

server.listen(port, () => {
  console.log(`Half & Half listening on http://localhost:${port}`);
});
