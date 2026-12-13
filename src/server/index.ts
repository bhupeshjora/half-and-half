import express from "express";
import { createServer } from "http";
import path from "path";
import { fileURLToPath } from "url";
import { WebSocketServer } from "ws";
import { MATCH_TIMEOUT_MS, ROUND_MS } from "../shared/types.js";
import { detectCountry } from "./country.js";
import { Hub } from "./hub.js";
import { adminAuthorized, attachSponsors, SponsorBoard } from "./sponsors.js";
import { attachStats, isHtmlVisit, Stats } from "./stats.js";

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
const dataDir = process.env.DATA_DIR || "/tmp/halfandhalf-data";
const stats = new Stats({ dir: dataDir });
await stats.load();
stats.startAutosave();
const hub = new Hub(matchTimeoutMs, roundMs, (kind) => stats.noteRound(kind));
hub.start();
attachStats(app, stats, () => hub.online);
const sponsors = new SponsorBoard({ dir: dataDir });
await sponsors.load();
attachSponsors(app, sponsors, { adminKey: process.env.SPONSOR_ADMIN_KEY });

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

app.post("/api/admin/stats/restore", express.json({ limit: "64kb" }), (req, res) => {
  const key = process.env.SPONSOR_ADMIN_KEY;
  if (!key) {
    res.status(503).json({ error: "Sponsor admin is not configured." });
    return;
  }
  if (!adminAuthorized(req, key)) {
    res.status(401).json({ error: "Unauthorized." });
    return;
  }
  const result = stats.restore(req.body);
  if (!result.ok) {
    res.status(400).json({ error: result.error });
    return;
  }
  void stats.flush();
  res.setHeader("Cache-Control", "no-store");
  res.json({ ok: true, stats: stats.snapshot(hub.online) });
});

let shuttingDown = false;
async function shutdown(): Promise<void> {
  if (shuttingDown) return;
  shuttingDown = true;
  try {
    await stats.flush();
    await sponsors.flushed();
  } finally {
    process.exit(0);
  }
}
process.on("SIGTERM", () => {
  void shutdown();
});
process.on("SIGINT", () => {
  void shutdown();
});

app.use((req, _res, next) => {
  if (isHtmlVisit(req.method, req.path)) stats.notePage(req);
  next();
});

wss.on("connection", (ws, req) => {
  stats.noteSocket(req);
  const country = detectCountry(req.headers);
  const id = hub.connect(ws, country);
  stats.noteOnline(hub.online);
  ws.on("message", (data) => {
    try {
      hub.onMessage(id, typeof data === "string" ? data : data.toString());
    } catch {
      // onMessage isolates client frames; this keeps a listener throw off the process.
    }
  });
  ws.on("close", () => {
    hub.disconnect(id);
    stats.noteOnline(hub.online);
  });
  ws.on("pong", () => hub.touch(id));
  ws.on("error", () => {
    hub.disconnect(id);
    stats.noteOnline(hub.online);
  });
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
      if (
        req.method !== "GET" ||
        req.path.startsWith("/api") ||
        req.path.startsWith("/ws") ||
        req.path === "/stats" ||
        req.path === "/sponsor" ||
        req.path === "/sponsor-admin"
      ) {
        return next();
      }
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
