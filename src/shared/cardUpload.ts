/** Two human players share a reveal. Only the left player uploads the hall card. */
export function shouldUploadCard(reveal: { role: "left" | "right"; chat?: boolean }): boolean {
  return reveal.role === "left" || reveal.chat !== true;
}

/** Right-hand human waits this long, then uploads only if the left card never arrived. */
export const CARD_FALLBACK_MS = 3_500;
