const LINK = /(?:https?:\/\/|www\.|t\.me\/|ftp:\/\/)/i;

/** Trim, flatten control characters, cap length, and drop anything that looks like a link. */
export function cleanComment(input: unknown): string | null {
  if (typeof input !== "string") return null;
  let text = input.replace(/[\u0000-\u001F\u007F\u200B-\u200D\uFEFF]/g, " ").replace(/\s+/g, " ").trim();
  if (!text) return null;
  if (text.length > 120) text = text.slice(0, 120).trim();
  if (!text || LINK.test(text)) return null;
  return text;
}
