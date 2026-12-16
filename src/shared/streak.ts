/** Local calendar day, YYYY-MM-DD in the player's timezone. */
export function localDay(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function previousDay(day: string): string {
  const [y, m, d] = day.split("-").map(Number);
  const date = new Date(y, (m || 1) - 1, d || 1);
  date.setDate(date.getDate() - 1);
  return localDay(date);
}

export type StreakState = { count: number; lastDay: string };

export const STREAK_MILESTONES = [3, 7, 30] as const;

/** A completed round on `today`. The same day does not add another. A gap resets to 1. */
export function applyStreak(state: StreakState | null, today: string): { state: StreakState; milestone: number | null } {
  if (state?.lastDay === today) return { state, milestone: null };
  const continued = state?.lastDay === previousDay(today);
  const count = continued ? state.count + 1 : 1;
  const milestone = STREAK_MILESTONES.includes(count as (typeof STREAK_MILESTONES)[number]) ? count : null;
  return { state: { count, lastDay: today }, milestone };
}

/** 0 when the last counted day is older than yesterday. */
export function visibleStreak(state: StreakState | null, today: string): number {
  if (!state || state.count < 1) return 0;
  if (state.lastDay === today || state.lastDay === previousDay(today)) return state.count;
  return 0;
}
