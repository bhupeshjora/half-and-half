import { applyStreak, localDay, visibleStreak, type StreakState } from "../shared/streak";

const KEY = "hh-streak";

export function readStreak(now = new Date()): number {
  return visibleStreak(load(), localDay(now));
}

export function recordRound(now = new Date()): { count: number; milestone: number | null } {
  const today = localDay(now);
  const { state, milestone } = applyStreak(load(), today);
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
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
