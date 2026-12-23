import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { battlePhase, topCountries, utcDayKey } from "../shared/battle.js";
import { normalizeCountry } from "../shared/countries.js";

const MAX_IMAGE = 180_000;
const JPEG_PREFIX = "data:image/jpeg;base64,";
const PNG_PREFIX = "data:image/png;base64,";

function hallPayload(image: string, prefix: string): Buffer | null {
  if (typeof image !== "string" || image.length > MAX_IMAGE || !image.startsWith(prefix)) return null;
  const payload = image.slice(prefix.length);
  if (payload.length < 4 || !/^[A-Za-z0-9+/]+={0,2}$/.test(payload)) return null;
  return Buffer.from(payload, "base64");
}

/**
 * Current clients upload JPEG cards. Older browsers can turn canvas JPEG
 * export into PNG, and stored hall cards include those PNGs.
 */
export function isHallCardImage(image: string): boolean {
  const jpeg = hallPayload(image, JPEG_PREFIX);
  if (jpeg && jpeg.length >= 3 && jpeg[0] === 0xff && jpeg[1] === 0xd8 && jpeg[2] === 0xff) return true;
  const png = hallPayload(image, PNG_PREFIX);
  return Boolean(
    png &&
      png.length >= 8 &&
      png[0] === 0x89 &&
      png[1] === 0x50 &&
      png[2] === 0x4e &&
      png[3] === 0x47 &&
      png[4] === 0x0d &&
      png[5] === 0x0a &&
      png[6] === 0x1a &&
      png[7] === 0x0a,
  );
}
const MAX_HALL = 120;
/** Drawings that already have a card image. Caps community.json near its current size. */
export const MAX_DRAWINGS = 300;
/** Extra imaged rows kept when they already have reactions, so a late card can still score. */
export const MAX_REACTED_DRAWINGS = 400;
/**
 * Empty-image drawings stay around long enough for a slow card upload.
 * They are tiny next to a stored JPEG, so peak traffic cannot roll a reveal
 * off the list in a few seconds.
 */
export const PENDING_IMAGE_MS = 120_000;
export const MAX_PENDING_DRAWINGS = 600;
const MAX_REPORTS = 400;
const REPORTS_PER_HOUR = 8;
const HIDE_AT = 3;
const VOICE_COOL_MS = 24 * 60 * 60 * 1000;
/** Hall sealing still ticks every 30s. The ~10 MB snapshot is written less often. */
export const COMMUNITY_TICK_MS = 30_000;
export const COMMUNITY_SAVE_MS = 120_000;

const REASONS = new Set(["Inappropriate drawing", "Hate or harassment", "Sexual content", "Spam", "Other"]);

export type HallEntry = {
  id: string;
  day: string;
  prompt: string;
  leftCountry: string;
  rightCountry: string;
  reactions: number;
  image: string;
  createdAt: number;
};

export type DrawingRecord = {
  id: string;
  prompt: string;
  leftCountry: string;
  rightCountry: string;
  createdAt: number;
  human: boolean;
  clientIds: string[];
  reactions: Record<string, number>;
  /** clientId -> emoji types already counted */
  seen: Record<string, string[]>;
  image: string;
  hidden: boolean;
};

export type ReportRecord = {
  id: string;
  drawingId: string;
  image: string;
  reportedClientId: string;
  reporterId: string;
  reason: string;
  at: number;
  resolved: boolean;
};

export type BattleWinner = { day: string; country: string; drawings: number; at: number };

export type CommunitySnapshot = {
  hall: HallEntry[];
  winners: BattleWinner[];
  hour: { day: string; counts: Record<string, number> } | null;
  drawings: DrawingRecord[];
  reports: ReportRecord[];
  voiceCool: { id: string; until: number }[];
};

function emptySnap(): CommunitySnapshot {
  return { hall: [], winners: [], hour: null, drawings: [], reports: [], voiceCool: [] };
}

export class Community {
  private hall: HallEntry[] = [];
  private winners: BattleWinner[] = [];
  private hour: { day: string; counts: Record<string, number> } | null = null;
  private drawings: DrawingRecord[] = [];
  private reports: ReportRecord[] = [];
  private voiceCool = new Map<string, number>();
  private reporterTimes = new Map<string, number[]>();
  private finalized = new Set<string>();
  private dirty = false;
  private writing: Promise<void> = Promise.resolve();
  private autosave?: ReturnType<typeof setInterval>;
  private ticker?: ReturnType<typeof setInterval>;

  constructor(private readonly dir?: string) {}

  async load(): Promise<void> {
    if (!this.dir) return;
    try {
      const raw = await readFile(path.join(this.dir, "community.json"), "utf8");
      this.restore(JSON.parse(raw));
      this.dirty = false;
    } catch {
      /* first boot or unreadable file */
    }
  }

  startAutosave(): void {
    if (!this.ticker) {
      this.ticker = setInterval(() => {
        this.tick();
      }, COMMUNITY_TICK_MS);
      this.ticker.unref?.();
    }
    if (this.autosave || !this.dir) return;
    this.autosave = setInterval(() => {
      void this.flush();
    }, COMMUNITY_SAVE_MS);
    this.autosave.unref?.();
  }

  flush(): Promise<void> {
    if (!this.dir || !this.dirty) return this.writing;
    this.dirty = false;
    const payload = JSON.stringify(this.snapshot());
    const dir = this.dir;
    this.writing = this.writing.then(async () => {
      try {
        await mkdir(dir, { recursive: true });
        const tmp = path.join(dir, `community.${process.pid}.${Date.now()}.tmp`);
        await writeFile(tmp, payload);
        await rename(tmp, path.join(dir, "community.json"));
      } catch {
        this.dirty = true;
      }
    });
    return this.writing;
  }

  snapshot(): CommunitySnapshot {
    return {
      hall: this.hall,
      winners: this.winners,
      hour: this.hour,
      drawings: this.drawings,
      reports: this.reports,
      voiceCool: [...this.voiceCool.entries()].map(([id, until]) => ({ id, until })),
    };
  }

  /** Missing or older snapshots leave this store alone. A present object replaces it. */
  restore(body: unknown): { ok: true } | { ok: false; error: string } {
    if (body == null) return { ok: true };
    if (!body || typeof body !== "object") return { ok: false, error: "Community snapshot is invalid." };
    const input = body as Partial<CommunitySnapshot>;
    const next = emptySnap();
    if (Array.isArray(input.hall)) {
      for (const entry of input.hall) {
        if (!entry || typeof entry !== "object") continue;
        const row = entry as HallEntry;
        if (typeof row.id !== "string" || typeof row.prompt !== "string") continue;
        next.hall.push({
          id: row.id.slice(0, 80),
          day: typeof row.day === "string" ? row.day.slice(0, 10) : "",
          prompt: row.prompt.slice(0, 180),
          leftCountry: String(row.leftCountry || "unknown").slice(0, 8),
          rightCountry: String(row.rightCountry || "unknown").slice(0, 8),
          reactions: Number.isFinite(row.reactions) ? row.reactions : 0,
          image: typeof row.image === "string" && row.image.length <= MAX_IMAGE ? row.image : "",
          createdAt: Number.isFinite(row.createdAt) ? row.createdAt : 0,
        });
      }
    }
    if (Array.isArray(input.winners)) {
      for (const entry of input.winners) {
        if (!entry || typeof entry.day !== "string" || typeof entry.country !== "string") continue;
        next.winners.push({
          day: entry.day.slice(0, 10),
          country: entry.country.slice(0, 8),
          drawings: Number.isFinite(entry.drawings) ? entry.drawings : 0,
          at: Number.isFinite(entry.at) ? entry.at : 0,
        });
      }
    }
    if (input.hour && typeof input.hour === "object" && typeof input.hour.day === "string" && input.hour.counts) {
      next.hour = { day: input.hour.day.slice(0, 10), counts: { ...input.hour.counts } };
    }
    if (Array.isArray(input.drawings)) {
      for (const entry of input.drawings) {
        if (!entry || typeof entry.id !== "string") continue;
        next.drawings.push({
          id: entry.id.slice(0, 80),
          prompt: String(entry.prompt || "").slice(0, 180),
          leftCountry: String(entry.leftCountry || "unknown").slice(0, 8),
          rightCountry: String(entry.rightCountry || "unknown").slice(0, 8),
          createdAt: Number.isFinite(entry.createdAt) ? entry.createdAt : 0,
          human: entry.human === true,
          clientIds: Array.isArray(entry.clientIds) ? entry.clientIds.filter((id) => typeof id === "string").slice(0, 4) : [],
          reactions: entry.reactions && typeof entry.reactions === "object" ? { ...entry.reactions } : {},
          seen: entry.seen && typeof entry.seen === "object" ? { ...entry.seen } : {},
          image: typeof entry.image === "string" && entry.image.length <= MAX_IMAGE ? entry.image : "",
          hidden: entry.hidden === true,
        });
      }
    }
    if (Array.isArray(input.reports)) {
      for (const entry of input.reports) {
        if (!entry || typeof entry.id !== "string") continue;
        next.reports.push({
          id: entry.id.slice(0, 80),
          drawingId: String(entry.drawingId || "").slice(0, 80),
          image: typeof entry.image === "string" && entry.image.length <= MAX_IMAGE ? entry.image : "",
          reportedClientId: String(entry.reportedClientId || "").slice(0, 80),
          reporterId: String(entry.reporterId || "").slice(0, 80),
          reason: String(entry.reason || "Other").slice(0, 40),
          at: Number.isFinite(entry.at) ? entry.at : 0,
          resolved: entry.resolved === true,
        });
      }
    }
    const cool = new Map<string, number>();
    if (Array.isArray(input.voiceCool)) {
      for (const entry of input.voiceCool) {
        if (!entry || typeof entry.id !== "string" || !Number.isFinite(entry.until)) continue;
        cool.set(entry.id.slice(0, 80), entry.until);
      }
    }
    this.voiceCool = cool;
    this.hall = next.hall.slice(0, MAX_HALL);
    this.winners = next.winners.slice(0, 400);
    this.hour = next.hour;
    this.drawings = next.drawings;
    this.pruneDrawings();
    this.reports = next.reports.slice(0, MAX_REPORTS);
    this.finalized = new Set(this.hall.map((entry) => entry.day));
    this.dirty = true;
    return { ok: true };
  }

  tick(at = Date.now()): void {
    const day = utcDayKey(at);
    if (this.hour && (this.hour.day < day || (this.hour.day === day && battlePhase(at) === "after"))) {
      this.sealBattle(this.hour.day, at);
    }
    const past = new Set(this.drawings.map((row) => utcDayKey(row.createdAt)).filter((key) => key < day));
    for (const key of past) this.sealHall(key);
    this.pruneDrawings(at);
  }

  noteDrawings(countries: readonly string[], at = Date.now()): void {
    if (battlePhase(at) !== "live") return;
    const day = utcDayKey(at);
    if (!this.hour || this.hour.day !== day) this.hour = { day, counts: {} };
    const seen = new Set<string>();
    for (const code of countries) {
      const key = normalizeCountry(code) ?? "unknown";
      if (seen.has(key)) continue;
      seen.add(key);
      this.hour.counts[key] = (this.hour.counts[key] ?? 0) + 1;
    }
    this.dirty = true;
  }

  openDrawing(input: {
    id: string;
    prompt: string;
    leftCountry: string;
    rightCountry: string;
    human: boolean;
    clientIds: string[];
    at?: number;
  }): void {
    if (this.drawings.some((row) => row.id === input.id)) return;
    this.drawings.unshift({
      id: input.id,
      prompt: input.prompt.slice(0, 180),
      leftCountry: input.leftCountry,
      rightCountry: input.rightCountry,
      createdAt: input.at ?? Date.now(),
      human: input.human,
      clientIds: input.clientIds.filter(Boolean).slice(0, 4),
      reactions: {},
      seen: {},
      image: "",
      hidden: false,
    });
    this.pruneDrawings(input.at ?? Date.now());
    this.dirty = true;
  }

  hasImage(id: string): boolean {
    const row = this.drawings.find((item) => item.id === id);
    return Boolean(row?.image);
  }

  setImage(id: string, image: string): "stored" | "exists" | "rejected" {
    const row = this.drawings.find((item) => item.id === id);
    if (!row) return "rejected";
    if (row.image) return "exists";
    if (!isHallCardImage(image)) {
      return "rejected";
    }
    row.image = image;
    const fame = this.hall.find((item) => item.id === id);
    if (fame && !fame.image) fame.image = image;
    this.pruneDrawings();
    this.dirty = true;
    return "stored";
  }

  /**
   * Keep every recent card image up to MAX_DRAWINGS, and keep empty drawings
   * until a late upload can still land. Pending rows have no JPEG payload.
   */
  private pruneDrawings(now = Date.now()): void {
    const kept: DrawingRecord[] = [];
    let imaged = 0;
    let pending = 0;
    for (const row of this.drawings) {
      if (row.image) {
        const reacted = scoreOf(row) > 0;
        if (imaged >= MAX_DRAWINGS && !(reacted && imaged < MAX_REACTED_DRAWINGS)) continue;
        kept.push(row);
        imaged += 1;
        continue;
      }
      const reacted = scoreOf(row) > 0;
      if ((!reacted && now - row.createdAt > PENDING_IMAGE_MS) || pending >= MAX_PENDING_DRAWINGS) continue;
      kept.push(row);
      pending += 1;
    }
    this.drawings = kept;
  }

  react(drawingId: string, clientId: string, emoji: string): void {
    const row = this.drawings.find((item) => item.id === drawingId);
    if (!row || row.hidden || !clientId || !emoji) return;
    const prior = row.seen[clientId] ?? [];
    if (prior.includes(emoji)) return;
    row.seen[clientId] = [...prior, emoji];
    row.reactions[emoji] = (row.reactions[emoji] ?? 0) + 1;
    this.dirty = true;
  }

  report(input: {
    drawingId: string;
    image?: string;
    reportedClientId: string;
    reporterId: string;
    reason: string;
    at?: number;
  }): { ok: true; id: string } | { ok: false; error: string } {
    const reason = REASONS.has(input.reason) ? input.reason : "";
    if (!reason) return { ok: false, error: "Pick a reason." };
    if (!input.reporterId || !input.drawingId) return { ok: false, error: "Missing report." };
    const at = input.at ?? Date.now();
    const recent = (this.reporterTimes.get(input.reporterId) ?? []).filter((time) => at - time < 60 * 60 * 1000);
    if (recent.length >= REPORTS_PER_HOUR) return { ok: false, error: "Too many reports. Try again later." };
    if (this.reports.some((row) => row.drawingId === input.drawingId && row.reporterId === input.reporterId && !row.resolved)) {
      return { ok: false, error: "You already reported this drawing." };
    }
    recent.push(at);
    this.reporterTimes.set(input.reporterId, recent);
    const id = `r-${at.toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    const image = typeof input.image === "string" && input.image.length <= MAX_IMAGE ? input.image : "";
    this.reports.unshift({
      id,
      drawingId: input.drawingId.slice(0, 80),
      image,
      reportedClientId: input.reportedClientId.slice(0, 80),
      reporterId: input.reporterId.slice(0, 80),
      reason,
      at,
      resolved: false,
    });
    this.reports = this.reports.slice(0, MAX_REPORTS);
    this.applyThresholds(input.drawingId, input.reportedClientId, at);
    this.dirty = true;
    return { ok: true, id };
  }

  voiceCooled(clientId: string, at = Date.now()): boolean {
    if (!clientId) return false;
    const until = this.voiceCool.get(clientId) ?? 0;
    return until > at;
  }

  listReports(): ReportRecord[] {
    return this.reports;
  }

  resolveReport(id: string): boolean {
    const row = this.reports.find((item) => item.id === id);
    if (!row) return false;
    row.resolved = true;
    this.dirty = true;
    return true;
  }

  unhide(drawingId: string): boolean {
    const row = this.drawings.find((item) => item.id === drawingId);
    if (!row) return false;
    row.hidden = false;
    this.dirty = true;
    return true;
  }

  removeHall(id: string): boolean {
    const before = this.hall.length;
    this.hall = this.hall.filter((item) => item.id !== id);
    if (this.hall.length === before) return false;
    this.dirty = true;
    return true;
  }

  /** Fields a visitor can see. No reports, client ids, or voice cooldowns. */
  publicView(at = Date.now()) {
    const hall = this.hallView(at);
    const battle = this.battleView(at);
    return {
      hall: hall.entries.map((entry) => ({
        image: entry.image,
        prompt: entry.prompt,
        leftCountry: entry.leftCountry,
        rightCountry: entry.rightCountry,
        reactions: entry.reactions,
        date: entry.day,
      })),
      winners: this.winners.map((row) => ({ day: row.day, country: row.country, drawings: row.drawings })),
      hour: this.hour ? { day: this.hour.day, counts: { ...this.hour.counts } } : null,
      battle: {
        phase: battle.phase,
        top: battle.top,
        winner: battle.winner
          ? { day: battle.winner.day, country: battle.winner.country, drawings: battle.winner.drawings }
          : null,
      },
      leading: hall.leading
        ? {
            image: hall.leading.image,
            prompt: hall.leading.prompt,
            leftCountry: hall.leading.leftCountry,
            rightCountry: hall.leading.rightCountry,
            reactions: hall.leading.reactions,
            date: utcDayKey(at),
            label: hall.leading.label,
          }
        : null,
    };
  }

  battleView(at = Date.now()) {
    this.tick(at);
    const phase = battlePhase(at);
    const day = utcDayKey(at);
    const counts = this.hour?.day === day ? this.hour.counts : {};
    const winner = [...this.winners].reverse().find((item) => item.day <= day) ?? null;
    return {
      phase,
      copy: "A one-hour competition where countries go head-to-head. The country with the most drawings wins.",
      top: topCountries(counts),
      winner,
    };
  }

  hallView(at = Date.now()) {
    this.tick(at);
    const day = utcDayKey(at);
    const today = this.drawings
      .filter((row) => !row.hidden && utcDayKey(row.createdAt) === day)
      .map((row) => ({ row, score: scoreOf(row) }))
      .sort((a, b) => b.score - a.score || a.row.createdAt - b.row.createdAt);
    const leading = today[0] && today[0].score > 0 ? today[0].row : null;
    return {
      copy: "The most-reacted drawing of each UTC day gets a permanent spot in our Hall of Fame.",
      leading: leading
        ? {
            id: leading.id,
            prompt: leading.prompt,
            leftCountry: leading.leftCountry,
            rightCountry: leading.rightCountry,
            reactions: scoreOf(leading),
            image: leading.image,
            label: "leading today",
          }
        : null,
      entries: [...this.hall].sort((a, b) => b.createdAt - a.createdAt),
    };
  }

  private applyThresholds(drawingId: string, reportedClientId: string, at: number): void {
    const people = new Set(
      this.reports.filter((row) => row.drawingId === drawingId && !row.resolved).map((row) => row.reporterId),
    );
    if (people.size >= HIDE_AT) {
      const drawing = this.drawings.find((row) => row.id === drawingId);
      if (drawing) drawing.hidden = true;
      this.hall = this.hall.filter((row) => row.id !== drawingId);
    }
    const against = new Set(
      this.reports.filter((row) => row.reportedClientId === reportedClientId && !row.resolved).map((row) => row.reporterId),
    );
    if (reportedClientId && against.size >= HIDE_AT) {
      this.voiceCool.set(reportedClientId, at + VOICE_COOL_MS);
    }
  }

  private sealHall(day: string): void {
    if (this.finalized.has(day) || this.hall.some((row) => row.day === day)) {
      this.finalized.add(day);
      return;
    }
    const candidates = this.drawings
      .filter((row) => !row.hidden && utcDayKey(row.createdAt) === day)
      .map((row) => ({ row, score: scoreOf(row) }))
      .filter((item) => item.score > 0)
      .sort((a, b) => b.score - a.score || a.row.createdAt - b.row.createdAt);
    const winner = candidates[0]?.row;
    this.finalized.add(day);
    if (!winner) return;
    this.hall.unshift({
      id: winner.id,
      day,
      prompt: winner.prompt,
      leftCountry: winner.leftCountry,
      rightCountry: winner.rightCountry,
      reactions: scoreOf(winner),
      image: winner.image,
      createdAt: winner.createdAt,
    });
    this.hall = this.hall.slice(0, MAX_HALL);
    this.dirty = true;
  }

  private sealBattle(day: string, at: number): void {
    if (this.winners.some((row) => row.day === day)) return;
    if (!this.hour || this.hour.day !== day) return;
    const [top] = topCountries(this.hour.counts, 1);
    if (!top) return;
    this.winners.push({ day, country: top.country, drawings: top.drawings, at });
    this.dirty = true;
  }
}

function scoreOf(row: DrawingRecord): number {
  return Object.values(row.reactions).reduce((sum, n) => sum + n, 0);
}

