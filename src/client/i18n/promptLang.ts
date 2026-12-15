export const PROMPT_LANGS = [
  { id: "en", code: "EN", label: "English", english: "English", dir: "ltr" },
  { id: "ja", code: "JA", label: "日本語", english: "Japanese", dir: "ltr" },
  { id: "ar", code: "AR", label: "العربية", english: "Arabic", dir: "rtl" },
  { id: "ko", code: "KO", label: "한국어", english: "Korean", dir: "ltr" },
  { id: "tr", code: "TR", label: "Türkçe", english: "Turkish", dir: "ltr" },
  { id: "es", code: "ES", label: "Español", english: "Spanish", dir: "ltr" },
  { id: "pt", code: "PT", label: "Português", english: "Portuguese", dir: "ltr" },
  { id: "fr", code: "FR", label: "Français", english: "French", dir: "ltr" },
  { id: "de", code: "DE", label: "Deutsch", english: "German", dir: "ltr" },
  { id: "id", code: "ID", label: "Bahasa Indonesia", english: "Indonesian", dir: "ltr" },
  { id: "it", code: "IT", label: "Italiano", english: "Italian", dir: "ltr" },
  { id: "ru", code: "RU", label: "Русский", english: "Russian", dir: "ltr" },
  { id: "zh-CN", code: "ZH", label: "简体中文", english: "Chinese Simplified", dir: "ltr" },
  { id: "zh-TW", code: "TW", label: "繁體中文", english: "Chinese Traditional", dir: "ltr" },
  { id: "hi", code: "HI", label: "हिन्दी", english: "Hindi", dir: "ltr" },
  { id: "bn", code: "BN", label: "বাংলা", english: "Bengali", dir: "ltr" },
  { id: "ur", code: "UR", label: "اردو", english: "Urdu", dir: "rtl" },
  { id: "fa", code: "FA", label: "فارسی", english: "Persian", dir: "rtl" },
  { id: "th", code: "TH", label: "ไทย", english: "Thai", dir: "ltr" },
  { id: "vi", code: "VI", label: "Tiếng Việt", english: "Vietnamese", dir: "ltr" },
  { id: "ms", code: "MS", label: "Bahasa Melayu", english: "Malay", dir: "ltr" },
  { id: "fil", code: "TL", label: "Filipino", english: "Filipino", dir: "ltr" },
  { id: "nl", code: "NL", label: "Nederlands", english: "Dutch", dir: "ltr" },
  { id: "pl", code: "PL", label: "Polski", english: "Polish", dir: "ltr" },
  { id: "uk", code: "UA", label: "Українська", english: "Ukrainian", dir: "ltr" },
  { id: "sv", code: "SV", label: "Svenska", english: "Swedish", dir: "ltr" },
  { id: "nb", code: "NO", label: "Norsk", english: "Norwegian", dir: "ltr" },
  { id: "da", code: "DA", label: "Dansk", english: "Danish", dir: "ltr" },
  { id: "fi", code: "FI", label: "Suomi", english: "Finnish", dir: "ltr" },
  { id: "el", code: "EL", label: "Ελληνικά", english: "Greek", dir: "ltr" },
  { id: "cs", code: "CS", label: "Čeština", english: "Czech", dir: "ltr" },
  { id: "ro", code: "RO", label: "Română", english: "Romanian", dir: "ltr" },
  { id: "hu", code: "HU", label: "Magyar", english: "Hungarian", dir: "ltr" },
  { id: "he", code: "HE", label: "עברית", english: "Hebrew", dir: "rtl" },
  { id: "sw", code: "SW", label: "Kiswahili", english: "Swahili", dir: "ltr" },
  { id: "ta", code: "TA", label: "தமிழ்", english: "Tamil", dir: "ltr" },
  { id: "te", code: "TE", label: "తెలుగు", english: "Telugu", dir: "ltr" },
  { id: "mr", code: "MR", label: "मराठी", english: "Marathi", dir: "ltr" },
  { id: "gu", code: "GU", label: "ગુજરાતી", english: "Gujarati", dir: "ltr" },
  { id: "pa", code: "PA", label: "ਪੰਜਾਬੀ", english: "Punjabi", dir: "ltr" },
  { id: "kn", code: "KN", label: "ಕನ್ನಡ", english: "Kannada", dir: "ltr" },
  { id: "ml", code: "ML", label: "മലയാളം", english: "Malayalam", dir: "ltr" },
  { id: "ne", code: "NE", label: "नेपाली", english: "Nepali", dir: "ltr" },
  { id: "si", code: "SI", label: "සිංහල", english: "Sinhala", dir: "ltr" },
  { id: "my", code: "MY", label: "မြန်မာ", english: "Burmese", dir: "ltr" },
  { id: "km", code: "KM", label: "ខ្មែរ", english: "Khmer", dir: "ltr" },
  { id: "am", code: "AM", label: "አማርኛ", english: "Amharic", dir: "ltr" },
  { id: "kk", code: "KK", label: "Қазақша", english: "Kazakh", dir: "ltr" },
  { id: "az", code: "AZ", label: "Azərbaycan", english: "Azerbaijani", dir: "ltr" },
  { id: "sr", code: "SR", label: "Српски", english: "Serbian", dir: "ltr" },
  { id: "hr", code: "HR", label: "Hrvatski", english: "Croatian", dir: "ltr" },
  { id: "bg", code: "BG", label: "Български", english: "Bulgarian", dir: "ltr" },
  { id: "sk", code: "SK", label: "Slovenčina", english: "Slovak", dir: "ltr" },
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

/** Match a language query against the native name and the English name. */
export function filterPromptLangs(query: string) {
  const needle = query.trim().toLowerCase();
  if (!needle) return PROMPT_LANGS;
  return PROMPT_LANGS.filter((lang) => {
    return (
      lang.label.toLowerCase().includes(needle) ||
      lang.english.toLowerCase().includes(needle) ||
      lang.code.toLowerCase().includes(needle)
    );
  });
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

export type PromptPack = Record<string, string>;

export function translatePrompt(pack: PromptPack | null, english: string): string {
  const line = pack?.[english];
  return line && line.trim() ? line : english;
}
