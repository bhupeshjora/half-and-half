const KEY = "hh-client";
const BLOCKS = "hh-blocks";

export function clientId(): string {
  try {
    const existing = localStorage.getItem(KEY);
    if (existing) return existing;
    const created = crypto.randomUUID();
    localStorage.setItem(KEY, created);
    return created;
  } catch {
    return "anon";
  }
}

export function readBlocks(): string[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(BLOCKS) || "[]");
    return Array.isArray(parsed) ? parsed.filter((item) => typeof item === "string").slice(0, 200) : [];
  } catch {
    return [];
  }
}

export function blockClient(id: string): void {
  if (!id) return;
  const next = new Set(readBlocks());
  next.add(id);
  try {
    localStorage.setItem(BLOCKS, JSON.stringify([...next]));
  } catch {
    /* private mode */
  }
}
