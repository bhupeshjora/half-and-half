/** Country Battle Hour is 15:00–16:00 UTC. The teaser is the hour before. */

const START_MIN = 15 * 60;
const END_MIN = 16 * 60;

export type BattlePhase = "before" | "live" | "after";

export function utcMinutes(at: number): number {
  const date = new Date(at);
  return date.getUTCHours() * 60 + date.getUTCMinutes();
}

export function utcDayKey(at: number): string {
  return new Date(at).toISOString().slice(0, 10);
}

export function battlePhase(at: number): BattlePhase {
  const mins = utcMinutes(at);
  if (mins >= START_MIN && mins < END_MIN) return "live";
  if (mins >= START_MIN - 60 && mins < START_MIN) return "before";
  return "after";
}

export function battleStartsInMs(at: number): number {
  const date = new Date(at);
  const start = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), 15, 0, 0, 0);
  return Math.max(0, start - at);
}

export function battleEndsInMs(at: number): number {
  const date = new Date(at);
  const end = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), 16, 0, 0, 0);
  return Math.max(0, end - at);
}

export function topCountries(
  counts: Record<string, number>,
  limit = 5,
): { country: string; drawings: number }[] {
  return Object.entries(counts)
    .filter(([, n]) => n > 0)
    .sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))
    .slice(0, limit)
    .map(([country, drawings]) => ({ country, drawings }));
}
