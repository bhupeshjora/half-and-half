import { useEffect, useState, useSyncExternalStore } from "react";
import {
  promptDir,
  PROMPT_LANGS,
  readPromptLang,
  subscribePromptLang,
  translatePrompt,
  writePromptLang,
  type PromptLang,
} from "./promptLang";
import { loadPromptPack } from "./promptPacks";

export function usePromptLang() {
  const lang = useSyncExternalStore(subscribePromptLang, readPromptLang, () => "en" as PromptLang);
  const setLang = (next: string) => {
    const resolved = PROMPT_LANGS.some((item) => item.id === next) ? (next as PromptLang) : "en";
    writePromptLang(resolved);
  };
  return { lang, setLang, options: PROMPT_LANGS, dir: promptDir(lang) };
}

export function usePromptText(english: string): { text: string; dir: "ltr" | "rtl"; lang: PromptLang } {
  const lang = useSyncExternalStore(subscribePromptLang, readPromptLang, () => "en" as PromptLang);
  const dir = promptDir(lang);
  const [text, setText] = useState(english);

  useEffect(() => {
    if (lang === "en") {
      setText(english);
      return;
    }
    let live = true;
    loadPromptPack(lang)
      .then((pack) => {
        if (live) setText(translatePrompt(pack, english));
      })
      .catch(() => {
        if (live) setText(english);
      });
    return () => {
      live = false;
    };
  }, [english, lang]);

  return { text: lang === "en" ? english : text, dir, lang };
}
