import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { mkdirSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";
import { pickGoldenTargetAt, utcDayBounds } from "../shared/golden.js";

export type GoldenDayState = {
  day: string;
  targetAt: number;
  awardedAt: number | null;
};

function isState(value: unknown): value is GoldenDayState {
  if (!value || typeof value !== "object") return false;
  const row = value as Partial<GoldenDayState>;
  return (
    typeof row.day === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(row.day) &&
    typeof row.targetAt === "number" &&
    Number.isFinite(row.targetAt) &&
    (row.awardedAt === null || (typeof row.awardedAt === "number" && Number.isFinite(row.awardedAt)))
  );
}

/**
 * Site-wide golden ticket for one UTC calendar day.
 * The chosen target and the award are written to `golden.json` on DATA_DIR so a
 * restart cannot hand out a second golden round in the same window.
 */
export class GoldenDayGate {
  private state: GoldenDayState | null = null;
  private writing: Promise<void> = Promise.resolve();

  constructor(
    private readonly options: {
      dir?: string;
      now?: () => number;
      rand?: () => number;
    } = {},
  ) {}

  private now(): number {
    return this.options.now?.() ?? Date.now();
  }

  private rand(): number {
    return (this.options.rand ?? Math.random)();
  }

  snapshot(): GoldenDayState | null {
    return this.state ? { ...this.state } : null;
  }

  async load(): Promise<void> {
    if (this.options.dir) {
      try {
        const raw = await readFile(path.join(this.options.dir, "golden.json"), "utf8");
        const parsed = JSON.parse(raw) as unknown;
        if (isState(parsed)) this.state = parsed;
      } catch {
        /* first boot or unreadable file */
      }
    }
    this.ensureWindow(this.now());
  }

  /**
   * Claim today's golden ticket for this match.
   * Returns true at most once per UTC calendar day.
   */
  claim(now: number = this.now()): boolean {
    this.ensureWindow(now);
    const state = this.state;
    if (!state) return false;
    if (state.awardedAt != null) return false;
    if (now < state.targetAt) return false;
    state.awardedAt = now;
    this.persistSync();
    return true;
  }

  flush(): Promise<void> {
    return this.writing;
  }

  private ensureWindow(now: number): void {
    const { day, start, end } = utcDayBounds(now);
    const current = this.state;
    if (current) {
      const awardedInWindow =
        current.awardedAt != null && current.awardedAt >= start && current.awardedAt < end;
      const targetInWindow = current.targetAt >= start && current.targetAt < end;
      // Keep a saved ticket when its timestamps still fall in this UTC day, even
      // if an older file used a different calendar label for `day`.
      if (awardedInWindow || (current.awardedAt == null && targetInWindow)) {
        if (current.day !== day) {
          current.day = day;
          this.persistSync();
        }
        return;
      }
    }
    this.state = {
      day,
      targetAt: pickGoldenTargetAt(now, () => this.rand()),
      awardedAt: null,
    };
    this.persistSync();
  }

  private persistSync(): void {
    const dir = this.options.dir;
    if (!dir || !this.state) return;
    const payload = JSON.stringify(this.state);
    try {
      mkdirSync(dir, { recursive: true });
      const file = path.join(dir, "golden.json");
      const tmp = path.join(dir, `golden.${process.pid}.${Date.now()}.tmp`);
      writeFileSync(tmp, payload);
      renameSync(tmp, file);
    } catch {
      void this.persistAsync(payload);
    }
  }

  private persistAsync(payload: string): Promise<void> {
    const dir = this.options.dir;
    if (!dir) return this.writing;
    this.writing = this.writing.then(async () => {
      try {
        await mkdir(dir, { recursive: true });
        const tmp = path.join(dir, `golden.${process.pid}.${Date.now()}.tmp`);
        await writeFile(tmp, payload);
        await rename(tmp, path.join(dir, "golden.json"));
      } catch {
        /* keep the in-memory award so this process still cannot double-issue */
      }
    });
    return this.writing;
  }
}

export function goldenDayFile(dir: string): string {
  return path.join(dir, "golden.json");
}
