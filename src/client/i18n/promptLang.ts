export const PROMPT_LANGS = [
  { id: "en", code: "EN", label: "English", dir: "ltr" },
  { id: "ja", code: "JA", label: "日本語", dir: "ltr" },
  { id: "ar", code: "AR", label: "العربية", dir: "rtl" },
  { id: "ko", code: "KO", label: "한국어", dir: "ltr" },
  { id: "tr", code: "TR", label: "Türkçe", dir: "ltr" },
  { id: "es", code: "ES", label: "Español", dir: "ltr" },
  { id: "pt", code: "PT", label: "Português", dir: "ltr" },
  { id: "fr", code: "FR", label: "Français", dir: "ltr" },
  { id: "de", code: "DE", label: "Deutsch", dir: "ltr" },
  { id: "id", code: "ID", label: "Bahasa Indonesia", dir: "ltr" },
] as const;

export type PromptLang = (typeof PROMPT_LANGS)[number]["id"];

export const PROMPT_LANG_KEY = "hh-prompt-lang";

const IDS = new Set<string>(PROMPT_LANGS.map((lang) => lang.id));

export function isPromptLang(value: string | null | undefined): value is PromptLang {
  return !!value && IDS.has(value);
}

/** Stored choice only. Missing or unknown values stay English. Country is never consulted. */
export function resolvePromptLang(stored: string | null | undefined): PromptLang {
  return isPromptLang(stored) ? stored : "en";
}

export function promptDir(lang: PromptLang): "ltr" | "rtl" {
  return PROMPT_LANGS.find((item) => item.id === lang)?.dir ?? "ltr";
}

const listeners = new Set<() => void>();
let storedLang: PromptLang | null = null;

export function subscribePromptLang(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function readPromptLang(): PromptLang {
  if (storedLang) return storedLang;
  if (typeof localStorage === "undefined") return "en";
  try {
    storedLang = resolvePromptLang(localStorage.getItem(PROMPT_LANG_KEY));
  } catch {
    storedLang = "en";
  }
  return storedLang;
}

export function writePromptLang(lang: PromptLang): void {
  storedLang = lang;
  try {
    localStorage.setItem(PROMPT_LANG_KEY, lang);
  } catch {
    /* private mode */
  }
  for (const listener of listeners) listener();
}

type Pack = Record<string, string>;

const loaders: Record<Exclude<PromptLang, "en">, () => Promise<Pack>> = {
  ja: () => import("./prompts/ja.json").then((mod) => mod.default as Pack),
  ar: () => import("./prompts/ar.json").then((mod) => mod.default as Pack),
  ko: () => import("./prompts/ko.json").then((mod) => mod.default as Pack),
  tr: () => import("./prompts/tr.json").then((mod) => mod.default as Pack),
  es: () => import("./prompts/es.json").then((mod) => mod.default as Pack),
  pt: () => import("./prompts/pt.json").then((mod) => mod.default as Pack),
  fr: () => import("./prompts/fr.json").then((mod) => mod.default as Pack),
  de: () => import("./prompts/de.json").then((mod) => mod.default as Pack),
  id: () => import("./prompts/id.json").then((mod) => mod.default as Pack),
};

const cache = new Map<PromptLang, Promise<Pack>>();

export function loadPromptPack(lang: PromptLang): Promise<Pack> {
  if (lang === "en") return Promise.resolve({});
  const cached = cache.get(lang);
  if (cached) return cached;
  const pending = loaders[lang]().catch(() => ({}));
  cache.set(lang, pending);
  return pending;
}

export function translatePrompt(pack: Pack | null, english: string): string {
  const line = pack?.[english];
  return line && line.trim() ? line : english;
}
