import { applyStreak, localDay, visibleStreak, type StreakState } from "../shared/streak";

const KEY = "hh-streak";
const ROUNDS_KEY = "hh-rounds";

export type LocalProgress = {
  streak: StreakState | null;
  roundsPlayed: number;
};

export function readStreak(now = new Date()): number {
  return visibleStreak(load(), localDay(now));
}

export function readStreakState(): StreakState | null {
  return load();
}

export function readRounds(): number {
  try {
    const raw = localStorage.getItem(ROUNDS_KEY);
    const value = raw == null ? 0 : Number(raw);
    return Number.isInteger(value) && value >= 0 ? value : 0;
  } catch {
    return 0;
  }
}

export function readLocalProgress(): LocalProgress {
  return { streak: load(), roundsPlayed: readRounds() };
}

export function writeLocalProgress(progress: { streak: StreakState | null; roundsPlayed: number }): void {
  try {
    if (progress.streak) localStorage.setItem(KEY, JSON.stringify(progress.streak));
    else localStorage.removeItem(KEY);
    localStorage.setItem(ROUNDS_KEY, String(Math.max(0, progress.roundsPlayed)));
  } catch {
    /* private mode */
  }
}

export function recordRound(now = new Date()): { count: number; milestone: number | null } {
  const today = localDay(now);
  const { state, milestone } = applyStreak(load(), today);
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
    localStorage.setItem(ROUNDS_KEY, String(readRounds() + 1));
  } catch {
    /* private mode */
  }
  return { count: state.count, milestone };
}

function load(): StreakState | null {
  try {
    const parsed = JSON.parse(localStorage.getItem(KEY) || "null") as StreakState | null;
    if (!parsed || typeof parsed.count !== "number" || typeof parsed.lastDay !== "string") return null;
    return parsed;
  } catch {
    return null;
  }
}
