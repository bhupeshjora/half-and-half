/** Pure rules for the 30s opt-in call. Audio itself never reaches the server. */

export const VOICE_MATCH_MS = 20_000;
export const VOICE_CAP_MS = 30_000;

export function voiceOfferOpen(firstJoinAt: number | null, now: number): boolean {
  if (firstJoinAt == null) return true;
  return now - firstJoinAt <= VOICE_MATCH_MS;
}

export function voiceRemainingMs(startedAt: number, now: number): number {
  return Math.max(0, VOICE_CAP_MS - (now - startedAt));
}

export function canOfferVoice(input: {
  human: boolean;
  confirmed18: boolean;
  cooled: boolean;
}): boolean {
  return input.human && input.confirmed18 && !input.cooled;
}
