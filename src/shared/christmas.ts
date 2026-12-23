import { pickUnseen, type RecentPrompts } from "./prompts.js";

/**
 * Christmas stays on through the end of 26 December 2026 UTC, then turns off
 * at 27 December 2026 00:00 UTC with no second deploy. Callers pass the current
 * time so a cached bundle still decides from the clock, not from build time.
 */
export const CHRISTMAS_ENDS_AT = Date.UTC(2026, 11, 27, 0, 0, 0);

export function christmasOpen(now: number = Date.now()): boolean {
  return Number.isFinite(now) && now < CHRISTMAS_ENDS_AT;
}

/** Gift prompts for Secret Santa friend matches. Kept out of the stranger bank. */
export const SECRET_SANTA_PROMPTS = [
  "a wrapped present",
  "a gift with a bow",
  "a stocking of toys",
  "a teddy bear gift",
  "a box of chocolates",
  "a snow globe",
  "a pair of mittens",
  "a mug of cocoa",
  "a candy cane",
  "a gingerbread house",
  "a sled of presents",
  "a knitted scarf",
  "a cookie tin",
  "a paper snowflake",
  "a holly wreath",
  "a bell on a ribbon",
] as const;

export function pickSecretSantaPrompt(rand: () => number, a: RecentPrompts, b?: RecentPrompts): string {
  return pickUnseen(SECRET_SANTA_PROMPTS, rand, a, b);
}

export function isSecretSantaPrompt(prompt: string): boolean {
  return (SECRET_SANTA_PROMPTS as readonly string[]).includes(prompt);
}
