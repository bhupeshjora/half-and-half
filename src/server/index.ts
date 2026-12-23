import express from "express";
import { createServer } from "http";
import path from "path";
import { fileURLToPath } from "url";
import { WebSocketServer } from "ws";
import { goldenRoundOneIn, goldenRoundsDisabled, goldenRoundsForced } from "../shared/golden.js";
import { GoldenDayGate } from "./goldenDay.js";
import { MATCH_TIMEOUT_MS, ROUND_MS } from "../shared/types.js";
import { Hub } from "./hub.js";
import { adminAuthorized, attachSponsors, SponsorBoard } from "./sponsors.js";
import { attachLeaderboard } from "./leaderboard.js";
import { attachSitePages } from "./sitePages.js";
import { attachClient } from "./static.js";
import { attachStats, clearStatsResponseCache, isHtmlVisit, Stats, visitorCountry } from "./stats.js";
import { Community } from "./community.js";
import { attachCommunity, clearCommunityResponseCache } from "./hall.js";
import { attachVoice, turnConfigured } from "./turn.js";
import { AccountStore, attachAccounts, inspectAccountStorage } from "./accounts.js";
import { emailConfigured } from "./accountMail.js";

const port = Number(process.env.PORT) || 3000;
const matchTimeoutMs = Number(process.env.MATCH_TIMEOUT_MS) || MATCH_TIMEOUT_MS;
const roundMs = Number(process.env.ROUND_MS) || ROUND_MS;
const goldenOneIn = goldenRoundOneIn();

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
const community = new Community(dataDir);
await community.load();
community.startAutosave();
const accountStorage = await inspectAccountStorage(dataDir);
if (!accountStorage.durable) {
  console.log(`Accounts disabled: ${accountStorage.reason}`);
}
const accounts = new AccountStore(dataDir, {
  available: accountStorage.durable,
  reason: accountStorage.reason,
  googleClientId: process.env.GOOGLE_CLIENT_ID?.trim() || null,
  emailSignup: emailConfigured(),
});
await accounts.load();
accounts.startAutosave();
attachAccounts(app, accounts);
const goldenDay =
  goldenRoundsDisabled(goldenOneIn) || goldenRoundsForced(goldenOneIn)
    ? undefined
    : new GoldenDayGate({ dir: dataDir });
if (goldenDay) await goldenDay.load();
const hub = new Hub(
  matchTimeoutMs,
  roundMs,
  (kind, countries) => {
    stats.noteRound(kind, Date.now(), countries);
    community.noteDrawings(countries, Date.now());
  },
  {
    onReveal: (info) => community.openDrawing(info),
    onReact: (drawingId, clientId, emoji) => community.react(drawingId, clientId, emoji),
    voiceCooled: (clientId) => community.voiceCooled(clientId),
    voiceEnabled: () => turnConfigured(),
  },
  { oneIn: goldenOneIn, daily: goldenDay },
);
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
  res.json({ country: visitorCountry(req.headers) });
});

app.post(
  "/api/admin/stats/restore",
  (req, res, next) => {
    const key = process.env.SPONSOR_ADMIN_KEY;
    if (!key) {
      res.status(503).json({ error: "Sponsor admin is not configured." });
      return;
    }
    if (!adminAuthorized(req, key)) {
      res.status(401).json({ error: "Unauthorized." });
      return;
    }
    next();
  },
  express.json({ limit: "32mb" }),
  (req, res) => {
    const result = stats.restore(req.body);
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    const extra = req.body as { community?: unknown };
    if (extra && typeof extra === "object" && extra.community !== undefined) {
      const restored = community.restore(extra.community);
      if (!restored.ok) {
        res.status(400).json({ error: restored.error });
        return;
      }
    }
    void stats.flush();
    void community.flush();
    clearStatsResponseCache();
    clearCommunityResponseCache();
    res.setHeader("Cache-Control", "no-store");
    res.json({ ok: true, stats: stats.snapshot(hub.online) });
  },
);

let shuttingDown = false;
async function shutdown(): Promise<void> {
  if (shuttingDown) return;
  shuttingDown = true;
  try {
    await stats.flush();
    await community.flush();
    await sponsors.flushed();
    await accounts.flush();
    await goldenDay?.flush();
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
  const country = visitorCountry(req.headers);
  const id = hub.connect(ws, country, country);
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
    attachClient(app, clientDir);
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

attachSitePages(app);
attachLeaderboard(app, stats);
app.use("/api/drawings", express.json({ limit: "256kb" }));
app.use("/api/reports", express.json({ limit: "256kb" }));
attachCommunity(app, community, process.env.SPONSOR_ADMIN_KEY);
attachVoice(app);

await attachFrontend();

server.listen(port, () => {
  console.log(`Half & Half listening on http://localhost:${port}`);
});
