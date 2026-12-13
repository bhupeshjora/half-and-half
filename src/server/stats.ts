import { createHash } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import type { IncomingMessage } from "node:http";
import path from "node:path";
import type { Express } from "express";
import { sendEncoded } from "./static.js";

/** Nepal has no daylight saving, so Asia/Kathmandu is a fixed UTC+5:45 offset. */
const NEPAL_OFFSET_MS = (5 * 60 + 45) * 60 * 1000;
const RETAIN_DAYS = 14;
export const MAX_DAILY_VISITORS = 500_000;
const TIMEZONE = "Asia/Kathmandu (UTC+5:45)";
const NOTE = "Daily counters are saved on this server and can be carried across a deploy. New visits keep counting on top.";

export type RoundKind = "human" | "bot";

export type DayStats = {
  date: string;
  dau: number;
  visits: number;
  wsSessions: number;
  roundsCompleted: number;
  humanRounds: number;
  botRounds: number;
  peakOnline: number;
  mobileVisits: number;
  desktopVisits: number;
};

export type StatsSnapshot = {
  startedAt: string;
  uptimeSeconds: number;
  online: number;
  peakOnlineSinceStart: number;
  timezone: typeof TIMEZONE;
  today: DayStats;
  totalsSinceStart: {
    visits: number;
    wsSessions: number;
    roundsCompleted: number;
    humanRounds: number;
    botRounds: number;
    mobileVisits: number;
    desktopVisits: number;
  };
  days: DayStats[];
  note: typeof NOTE;
};

type Day = {
  visitors: Set<string>;
  /** Unique visitors already counted before this process, without storing their hashes. */
  baseDau: number;
  visits: number;
  wsSessions: number;
  roundsCompleted: number;
  humanRounds: number;
  botRounds: number;
  peakOnline: number;
  mobileVisits: number;
  desktopVisits: number;
};

type Totals = StatsSnapshot["totalsSinceStart"];

function emptyDay(): Day {
  return {
    visitors: new Set(),
    baseDau: 0,
    visits: 0,
    wsSessions: 0,
    roundsCompleted: 0,
    humanRounds: 0,
    botRounds: 0,
    peakOnline: 0,
    mobileVisits: 0,
    desktopVisits: 0,
  };
}

function emptyTotals(): Totals {
  return { visits: 0, wsSessions: 0, roundsCompleted: 0, humanRounds: 0, botRounds: 0, mobileVisits: 0, desktopVisits: 0 };
}

/** Phone and tablet user-agents count as mobile. Everything else is desktop. */
export function deviceKind(userAgent: string): "mobile" | "desktop" {
  return /Android|iPhone|iPad|iPod|Mobile|IEMobile|Opera Mini|BlackBerry/i.test(userAgent) ? "mobile" : "desktop";
}

export function nepalDateKey(now: number): string {
  const shifted = new Date(now + NEPAL_OFFSET_MS);
  const month = String(shifted.getUTCMonth() + 1).padStart(2, "0");
  const day = String(shifted.getUTCDate()).padStart(2, "0");
  return `${shifted.getUTCFullYear()}-${month}-${day}`;
}

function addCalendarDays(key: string, delta: number): string {
  const [year, month, day] = key.split("-").map(Number);
  const shifted = new Date(Date.UTC(year ?? 1970, (month ?? 1) - 1, (day ?? 1) + delta));
  const m = String(shifted.getUTCMonth() + 1).padStart(2, "0");
  const d = String(shifted.getUTCDate()).padStart(2, "0");
  return `${shifted.getUTCFullYear()}-${m}-${d}`;
}

/** HTML loads of the game itself. API, stats, assets, and health checks stay out. */
export function isHtmlVisit(method: string, path: string): boolean {
  return method === "GET" && path === "/";
}

export function clientAddress(req: IncomingMessage): string {
  const header = req.headers["x-forwarded-for"];
  const raw = Array.isArray(header) ? header[0] : header;
  if (typeof raw === "string") {
    const first = raw.split(",")[0]?.trim();
    if (first) return first;
  }
  return req.socket?.remoteAddress ?? "";
}

function headerValue(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return value[0] ?? "";
  return value ?? "";
}

/** 16 hex chars of SHA-256. The raw IP and user-agent are never stored. */
export function visitorHash(dateKey: string, ip: string, ua: string): string {
  return createHash("sha256").update(`${dateKey}|${ip}|${ua}`).digest("hex").slice(0, 16);
}

type SavedDay = Omit<DayStats, "date"> & { date: string };

type SavedStats = {
  startedAt: string;
  peakOnlineSinceStart: number;
  totalsSinceStart: StatsSnapshot["totalsSinceStart"];
  days: SavedDay[];
};

export class Stats {
  private startedMs: number;
  private readonly maxVisitors: number;
  private readonly dir: string | null;
  private readonly days = new Map<string, Day>();
  private readonly totals = emptyTotals();
  private peakOnlineSinceStart = 0;
  private dirty = false;
  private writing: Promise<void> = Promise.resolve();
  private autosave?: ReturnType<typeof setInterval>;

  constructor(options?: { maxVisitors?: number; startedAt?: number; dir?: string | null }) {
    this.startedMs = options?.startedAt ?? Date.now();
    this.maxVisitors = options?.maxVisitors ?? MAX_DAILY_VISITORS;
    this.dir = options?.dir ?? null;
  }

  async load(): Promise<void> {
    if (!this.dir) return;
    try {
      const raw = await readFile(path.join(this.dir, "stats.json"), "utf8");
      const saved = JSON.parse(raw) as Partial<SavedStats>;
      this.applySaved(saved, false);
      this.dirty = false;
    } catch {
      /* missing file or unreadable disk */
    }
  }

  startAutosave(): void {
    if (this.autosave || !this.dir) return;
    this.autosave = setInterval(() => {
      void this.flush();
    }, 30_000);
    this.autosave.unref?.();
  }

  flush(): Promise<void> {
    if (!this.dir || !this.dirty) return this.writing;
    this.dirty = false;
    const payload = JSON.stringify(this.saved());
    const dir = this.dir;
    this.writing = this.writing.then(async () => {
      try {
        await mkdir(dir, { recursive: true });
        const file = path.join(dir, "stats.json");
        const tmp = path.join(dir, `stats.${process.pid}.${Date.now()}.tmp`);
        await writeFile(tmp, payload);
        await rename(tmp, file);
      } catch {
        this.dirty = true;
      }
    });
    return this.writing;
  }

  restore(body: unknown): { ok: true } | { ok: false; error: string } {
    if (!body || typeof body !== "object") return { ok: false, error: "Send a JSON stats snapshot." };
    const input = body as Partial<SavedStats> & { today?: SavedDay };
    if (!isSavedDay(input.today)) return { ok: false, error: "Snapshot is missing today's counters." };
    if (!isTotals(input.totalsSinceStart) || !isCount(input.peakOnlineSinceStart)) {
      return { ok: false, error: "Snapshot is missing totals." };
    }
    const days = new Map<string, SavedDay>();
    if (input.days != null) {
      if (!Array.isArray(input.days)) return { ok: false, error: "Days must be a list." };
      for (const day of input.days) {
        if (!isSavedDay(day)) return { ok: false, error: "A day in the snapshot is invalid." };
        if (day.date === input.today.date) continue;
        days.set(day.date, day);
      }
    }
    for (const day of days.values()) this.addSavedDay(day);
    this.addSavedDay(input.today);
    this.totals.visits += input.totalsSinceStart.visits;
    this.totals.wsSessions += input.totalsSinceStart.wsSessions;
    this.totals.roundsCompleted += input.totalsSinceStart.roundsCompleted;
    this.totals.humanRounds += input.totalsSinceStart.humanRounds;
    this.totals.botRounds += input.totalsSinceStart.botRounds;
    this.totals.mobileVisits += input.totalsSinceStart.mobileVisits;
    this.totals.desktopVisits += input.totalsSinceStart.desktopVisits;
    this.peakOnlineSinceStart = Math.max(this.peakOnlineSinceStart, input.peakOnlineSinceStart);
    this.dirty = true;
    return { ok: true };
  }

  notePage(req: IncomingMessage, at = Date.now()): void {
    const day = this.bucket(at);
    day.visits += 1;
    this.totals.visits += 1;
    if (deviceKind(headerValue(req.headers["user-agent"])) === "mobile") {
      day.mobileVisits += 1;
      this.totals.mobileVisits += 1;
    } else {
      day.desktopVisits += 1;
      this.totals.desktopVisits += 1;
    }
    this.remember(day, at, req);
    this.dirty = true;
  }

  noteSocket(req: IncomingMessage, at = Date.now()): void {
    const day = this.bucket(at);
    day.wsSessions += 1;
    this.totals.wsSessions += 1;
    this.remember(day, at, req);
    this.dirty = true;
  }

  noteRound(kind: RoundKind, at = Date.now()): void {
    const day = this.bucket(at);
    day.roundsCompleted += 1;
    this.totals.roundsCompleted += 1;
    if (kind === "human") {
      day.humanRounds += 1;
      this.totals.humanRounds += 1;
    } else {
      day.botRounds += 1;
      this.totals.botRounds += 1;
    }
    this.dirty = true;
  }

  noteOnline(count: number, at = Date.now()): void {
    let changed = false;
    if (count > this.peakOnlineSinceStart) {
      this.peakOnlineSinceStart = count;
      changed = true;
    }
    const day = this.bucket(at);
    if (count > day.peakOnline) {
      day.peakOnline = count;
      changed = true;
    }
    if (changed) this.dirty = true;
  }

  snapshot(online: number, at = Date.now()): StatsSnapshot {
    const todayKey = nepalDateKey(at);
    this.prune(todayKey);
    const today = this.days.get(todayKey);
    const days = [...this.days.keys()]
      .sort((a, b) => (a < b ? 1 : a > b ? -1 : 0))
      .slice(0, RETAIN_DAYS)
      .map((key) => this.publish(key, this.days.get(key) ?? emptyDay()));
    return {
      startedAt: new Date(this.startedMs).toISOString(),
      uptimeSeconds: Math.max(0, Math.floor((at - this.startedMs) / 1000)),
      online,
      peakOnlineSinceStart: this.peakOnlineSinceStart,
      timezone: TIMEZONE,
      today: today ? this.publish(todayKey, today) : this.publish(todayKey, emptyDay()),
      totalsSinceStart: { ...this.totals },
      days,
      note: NOTE,
    };
  }

  private remember(day: Day, at: number, req: IncomingMessage): void {
    const hash = visitorHash(nepalDateKey(at), clientAddress(req), headerValue(req.headers["user-agent"]));
    if (day.visitors.size >= this.maxVisitors && !day.visitors.has(hash)) return;
    day.visitors.add(hash);
  }

  private bucket(at: number): Day {
    const key = nepalDateKey(at);
    const existing = this.days.get(key);
    if (existing) return existing;
    const created = emptyDay();
    this.days.set(key, created);
    this.prune(key);
    return created;
  }

  private prune(today: string): void {
    const cutoff = addCalendarDays(today, -(RETAIN_DAYS - 1));
    for (const key of this.days.keys()) {
      if (key < cutoff) this.days.delete(key);
    }
  }

  private saved(): SavedStats {
    const days = [...this.days.keys()]
      .sort((a, b) => (a < b ? 1 : a > b ? -1 : 0))
      .slice(0, RETAIN_DAYS)
      .map((key) => this.publish(key, this.days.get(key) ?? emptyDay()));
    return {
      startedAt: new Date(this.startedMs).toISOString(),
      peakOnlineSinceStart: this.peakOnlineSinceStart,
      totalsSinceStart: { ...this.totals },
      days,
    };
  }

  private applySaved(saved: Partial<SavedStats>, add: boolean): void {
    if (!add && typeof saved.startedAt === "string" && !Number.isNaN(Date.parse(saved.startedAt))) {
      this.startedMs = Date.parse(saved.startedAt);
    }
    if (isCount(saved.peakOnlineSinceStart)) {
      this.peakOnlineSinceStart = add
        ? Math.max(this.peakOnlineSinceStart, saved.peakOnlineSinceStart)
        : saved.peakOnlineSinceStart;
    }
    if (isTotals(saved.totalsSinceStart)) {
      const totals = saved.totalsSinceStart;
      if (add) {
        this.totals.visits += totals.visits;
        this.totals.wsSessions += totals.wsSessions;
        this.totals.roundsCompleted += totals.roundsCompleted;
        this.totals.humanRounds += totals.humanRounds;
        this.totals.botRounds += totals.botRounds;
        this.totals.mobileVisits += totals.mobileVisits;
        this.totals.desktopVisits += totals.desktopVisits;
      } else {
        Object.assign(this.totals, totals);
      }
    }
    if (!add) this.days.clear();
    for (const day of saved.days ?? []) {
      if (isSavedDay(day)) this.addSavedDay(day);
    }
  }

  private addSavedDay(saved: SavedDay): void {
    const day = this.days.get(saved.date) ?? emptyDay();
    day.baseDau += saved.dau;
    day.visits += saved.visits;
    day.wsSessions += saved.wsSessions;
    day.roundsCompleted += saved.roundsCompleted;
    day.humanRounds += saved.humanRounds;
    day.botRounds += saved.botRounds;
    day.mobileVisits += saved.mobileVisits;
    day.desktopVisits += saved.desktopVisits;
    day.peakOnline = Math.max(day.peakOnline, saved.peakOnline);
    this.days.set(saved.date, day);
  }

  private publish(date: string, day: Day): DayStats {
    return {
      date,
      dau: day.baseDau + day.visitors.size,
      visits: day.visits,
      wsSessions: day.wsSessions,
      roundsCompleted: day.roundsCompleted,
      humanRounds: day.humanRounds,
      botRounds: day.botRounds,
      peakOnline: day.peakOnline,
      mobileVisits: day.mobileVisits,
      desktopVisits: day.desktopVisits,
    };
  }
}

function isCount(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value < 1_000_000_000;
}

function isTotals(value: unknown): value is StatsSnapshot["totalsSinceStart"] {
  if (!value || typeof value !== "object") return false;
  const row = value as Record<string, unknown>;
  return ["visits", "wsSessions", "roundsCompleted", "humanRounds", "botRounds", "mobileVisits", "desktopVisits"].every((key) =>
    isCount(row[key]),
  );
}

function isSavedDay(value: unknown): value is SavedDay {
  if (!value || typeof value !== "object") return false;
  const row = value as Record<string, unknown>;
  return (
    typeof row.date === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(row.date) &&
    ["dau", "visits", "wsSessions", "roundsCompleted", "humanRounds", "botRounds", "peakOnline", "mobileVisits", "desktopVisits"].every(
      (key) => isCount(row[key]),
    )
  );
}

const STATS_HTML = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>Half &amp; Half · Stats</title>
<style>
  :root { color-scheme: light; --paper: #f4efe4; --ink: #1a120b; --card: #fffdf8; --muted: rgba(26,18,11,.55); --line: rgba(26,18,11,.12); }
  * { box-sizing: border-box; }
  body { margin: 0; background: var(--paper); color: var(--ink); font: 16px/1.45 ui-sans-serif, system-ui, sans-serif; }
  main { max-width: 960px; margin: 0 auto; padding: 28px 20px 48px; }
  h1 { margin: 0; font: 700 1.15rem/1 ui-serif, Georgia, serif; letter-spacing: -.02em; }
  h1 span { color: #e23a2b; }
  .meta { margin: 6px 0 22px; color: var(--muted); font-size: .85rem; }
  .cards { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 12px; }
  .card { background: var(--card); border: 1px solid var(--line); border-radius: 18px; padding: 16px 16px 14px; }
  .card b { display: block; font: 700 2.35rem/1 ui-serif, Georgia, serif; letter-spacing: -.04em; }
  .card em { display: block; margin-top: 8px; font-style: normal; font-size: .78rem; letter-spacing: .04em; text-transform: uppercase; color: var(--muted); }
  .card small { display: block; margin-top: 6px; color: var(--muted); font-size: .78rem; }
  h2 { margin: 28px 0 10px; font: 600 1rem/1.2 ui-serif, Georgia, serif; }
  .table-wrap { overflow-x: auto; background: var(--card); border: 1px solid var(--line); border-radius: 18px; }
  table { width: 100%; border-collapse: collapse; font-size: .9rem; font-variant-numeric: tabular-nums; }
  th, td { padding: 10px 12px; text-align: right; white-space: nowrap; }
  th:first-child, td:first-child { text-align: left; }
  th { color: var(--muted); font-size: .72rem; font-weight: 600; letter-spacing: .06em; text-transform: uppercase; }
  tr + tr td { border-top: 1px solid var(--line); }
  .note { margin: 18px 0 0; color: var(--muted); font-size: .8rem; }
</style>
</head>
<body>
<main>
  <h1>Half <span>&amp;</span> Half</h1>
  <p class="meta" id="meta">Loading stats…</p>
  <section class="cards">
    <article class="card"><b id="online">–</b><em>Live Online</em></article>
    <article class="card"><b id="dau">–</b><em>Today's DAU</em></article>
    <article class="card"><b id="visits">–</b><em>Today's Site Visits</em></article>
    <article class="card"><b id="rounds">–</b><em>Today's Rounds</em><small id="round-split"></small></article>
    <article class="card"><b id="peak">–</b><em>Peak Online</em><small id="peak-note"></small></article>
  </section>
  <h2>Daily history</h2>
  <div class="table-wrap">
    <table>
      <thead>
        <tr><th>Date</th><th>DAU</th><th>Visits</th><th>Sessions</th><th>Rounds</th><th>Human</th><th>Ghost</th><th>Peak</th></tr>
      </thead>
      <tbody id="days"></tbody>
    </table>
  </div>
  <p class="note" id="note">Daily counters are saved on this server and can be carried across a deploy. New visits keep counting on top.</p>
</main>
<script>
  const text = (id, value) => { const node = document.getElementById(id); if (node) node.textContent = value; };
  function draw(data) {
    const today = data.today || {};
    text("online", String(data.online ?? 0));
    text("dau", String(today.dau ?? 0));
    text("visits", String(today.visits ?? 0));
    text("rounds", String(today.roundsCompleted ?? 0));
    text("round-split", (today.humanRounds ?? 0) + " human · " + (today.botRounds ?? 0) + " ghost");
    text("peak", String(today.peakOnline ?? 0));
    text("peak-note", (data.peakOnlineSinceStart ?? 0) + " since start");
    const uptime = data.uptimeSeconds ?? 0;
    const hours = Math.floor(uptime / 3600);
    const mins = Math.floor((uptime % 3600) / 60);
    text("meta", (data.timezone || "") + " · up " + hours + "h " + mins + "m · refreshes every 10s");
    text("note", data.note || "");
    const body = document.getElementById("days");
    const rows = Array.isArray(data.days) ? data.days : [];
    body.replaceChildren();
    if (!rows.length) {
      const tr = document.createElement("tr");
      const td = document.createElement("td");
      td.colSpan = 8;
      td.textContent = "No traffic yet.";
      tr.append(td);
      body.append(tr);
      return;
    }
    for (const day of rows) {
      const tr = document.createElement("tr");
      for (const value of [day.date, day.dau, day.visits, day.wsSessions, day.roundsCompleted, day.humanRounds, day.botRounds, day.peakOnline]) {
        const td = document.createElement("td");
        td.textContent = String(value ?? 0);
        tr.append(td);
      }
      body.append(tr);
    }
  }
  async function load() {
    try {
      const response = await fetch("/api/stats", { cache: "no-store" });
      if (!response.ok) return;
      draw(await response.json());
    } catch {
      /* keep the last good paint */
    }
  }
  load();
  setInterval(load, 10000);
</script>
</body>
</html>
`;

export function attachStats(app: Express, stats: Stats, online: () => number): void {
  app.get("/api/stats", (req, res) => {
    sendEncoded(req, res, JSON.stringify(stats.snapshot(online())), "application/json; charset=utf-8", "no-store");
  });
  app.get("/stats", (req, res) => {
    sendEncoded(req, res, STATS_HTML, "text/html; charset=utf-8", "no-store");
  });
}
