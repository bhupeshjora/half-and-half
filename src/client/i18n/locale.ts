import { useEffect, useState } from "react";

export const LOCALES = [
  "ar",
  "tr",
  "ja",
  "ko",
  "es",
  "pt-BR",
  "fr",
  "it",
  "de",
  "ru",
  "id",
  "hi",
  "zh-CN",
  "th",
  "vi",
  "pl",
  "nl",
] as const;

export type Locale = (typeof LOCALES)[number];

export type PromptPack = {
  prompts: Record<string, string>;
  ui: { draw: string; done: string; vanished: string };
};

export const LANG_KEY = "hh-lang";

const ENDONYM: Record<Locale, string> = {
  ar: "عربي",
  tr: "TR",
  ja: "日本語",
  ko: "한국어",
  es: "ES",
  "pt-BR": "PT",
  fr: "FR",
  it: "IT",
  de: "DE",
  ru: "RU",
  id: "ID",
  hi: "हिन्दी",
  "zh-CN": "中文",
  th: "ไทย",
  vi: "VI",
  pl: "PL",
  nl: "NL",
};

const loaders: Record<Locale, () => Promise<PromptPack>> = {
  ar: () => import("./prompts/ar.json").then((mod) => mod.default as PromptPack),
  tr: () => import("./prompts/tr.json").then((mod) => mod.default as PromptPack),
  ja: () => import("./prompts/ja.json").then((mod) => mod.default as PromptPack),
  ko: () => import("./prompts/ko.json").then((mod) => mod.default as PromptPack),
  es: () => import("./prompts/es.json").then((mod) => mod.default as PromptPack),
  "pt-BR": () => import("./prompts/pt-BR.json").then((mod) => mod.default as PromptPack),
  fr: () => import("./prompts/fr.json").then((mod) => mod.default as PromptPack),
  it: () => import("./prompts/it.json").then((mod) => mod.default as PromptPack),
  de: () => import("./prompts/de.json").then((mod) => mod.default as PromptPack),
  ru: () => import("./prompts/ru.json").then((mod) => mod.default as PromptPack),
  id: () => import("./prompts/id.json").then((mod) => mod.default as PromptPack),
  hi: () => import("./prompts/hi.json").then((mod) => mod.default as PromptPack),
  "zh-CN": () => import("./prompts/zh-CN.json").then((mod) => mod.default as PromptPack),
  th: () => import("./prompts/th.json").then((mod) => mod.default as PromptPack),
  vi: () => import("./prompts/vi.json").then((mod) => mod.default as PromptPack),
  pl: () => import("./prompts/pl.json").then((mod) => mod.default as PromptPack),
  nl: () => import("./prompts/nl.json").then((mod) => mod.default as PromptPack),
};

export function isLocale(value: string | null | undefined): value is Locale {
  return !!value && (LOCALES as readonly string[]).includes(value);
}

export function matchLocale(tag: string): Locale | null {
  const lower = tag.trim().toLowerCase().replace(/_/g, "-");
  if (!lower) return null;
  if (lower.startsWith("zh")) return "zh-CN";
  if (lower === "pt" || lower.startsWith("pt-")) return "pt-BR";
  const base = lower.split("-")[0] ?? "";
  return isLocale(base) ? base : null;
}

export function detectLocale(languages: readonly string[]): Locale | "en" {
  for (const tag of languages) {
    const match = matchLocale(tag);
    if (match) return match;
  }
  return "en";
}

export function browserLanguages(): readonly string[] {
  if (typeof navigator === "undefined") return ["en"];
  const list = navigator.languages?.length ? navigator.languages : [navigator.language || "en"];
  return list;
}

export function readStoredLang(): string | null {
  try {
    return localStorage.getItem(LANG_KEY);
  } catch {
    return null;
  }
}

export function resolveLang(stored: string | null, languages: readonly string[]): Locale | "en" {
  if (stored === "en") return "en";
  if (isLocale(stored)) return stored;
  return detectLocale(languages);
}

export function promptLine(pack: PromptPack | null, english: string): string {
  const line = pack?.prompts[english];
  return line && line.trim() ? line : english;
}

export function useLocale() {
  const [stored, setStored] = useState<string | null>(() => readStoredLang());
  const detected = detectLocale(browserLanguages());
  const lang = resolveLang(stored, browserLanguages());
  const [pack, setPack] = useState<PromptPack | null>(null);

  useEffect(() => {
    if (lang === "en") {
      setPack(null);
      return;
    }
    let live = true;
    loaders[lang]()
      .then((next) => {
        if (live) setPack(next);
      })
      .catch(() => {
        if (live) setPack(null);
      });
    return () => {
      live = false;
    };
  }, [lang]);

  const toggle = () => {
    const next = lang === "en" ? (detected === "en" ? "en" : detected) : "en";
    try {
      localStorage.setItem(LANG_KEY, next);
    } catch {
      /* private mode */
    }
    setStored(next);
  };

  return {
    lang,
    pack,
    detected,
    toggle,
    showToggle: detected !== "en",
    toggleLabel: lang === "en" ? ENDONYM[detected === "en" ? "ja" : detected] : "EN",
    dir: lang === "ar" ? ("rtl" as const) : ("ltr" as const),
  };
}
