import { type PromptLang, type PromptPack } from "./promptLang";

const modules = import.meta.glob("./prompts/*.json") as Record<string, () => Promise<{ default: PromptPack }>>;

const cache = new Map<PromptLang, Promise<PromptPack>>();

export function loadPromptPack(lang: PromptLang): Promise<PromptPack> {
  if (lang === "en") return Promise.resolve({});
  const cached = cache.get(lang);
  if (cached) return cached;
  const load = modules[`./prompts/${lang}.json`];
  const pending = (load ? load().then((mod) => mod.default) : Promise.resolve({})).catch(() => ({}));
  cache.set(lang, pending);
  return pending;
}
