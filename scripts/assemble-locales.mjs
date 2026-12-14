import { existsSync, readdirSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { MATCH_PROMPTS } from "../src/shared/prompts.ts";

const ui = {
  ar: { draw: "ارسم:", done: "تم", vanished: "اختفى شريكك. أكمل نصفك على أي حال." },
  tr: { draw: "Çiz:", done: "Bitti", vanished: "Yabancın kayboldu. Yine de kendi yarını bitir." },
  ja: { draw: "お題:", done: "完了", vanished: "相手がいなくなった。それでも自分の半分を描き切ろう。" },
  ko: { draw: "그려:", done: "완료", vanished: "상대가 사라졌어요. 그래도 당신의 반쪽은 마저 그리세요." },
  es: { draw: "Dibuja:", done: "Listo", vanished: "Tu desconocido se fue. Termina tu mitad de todos modos." },
  "pt-BR": { draw: "Desenhe:", done: "Pronto", vanished: "Seu desconhecido sumiu. Termine a sua metade mesmo assim." },
  fr: { draw: "Dessine :", done: "Fini", vanished: "Ton inconnu a disparu. Finis quand même ta moitié." },
  it: { draw: "Disegna:", done: "Fatto", vanished: "Lo sconosciuto è sparito. Finisci comunque la tua metà." },
  de: { draw: "Zeichne:", done: "Fertig", vanished: "Dein Fremder ist weg. Zeichne deine Hälfte trotzdem zu Ende." },
  ru: { draw: "Нарисуй:", done: "Готово", vanished: "Незнакомец пропал. Всё равно дорисуй свою половину." },
  id: { draw: "Gambar:", done: "Selesai", vanished: "Orang asingnya hilang. Tetap selesaikan bagianmu." },
  hi: { draw: "बनाओ:", done: "हो गया", vanished: "अजनबी गायब हो गया। फिर भी अपना आधा हिस्सा पूरा करो।" },
  "zh-CN": { draw: "画：", done: "完成", vanished: "对方消失了。还是把你的那一半画完吧。" },
  th: { draw: "วาด:", done: "เสร็จ", vanished: "คนแปลกหน้าหายไป วาดครึ่งของคุณให้จบอยู่ดี" },
  vi: { draw: "Vẽ:", done: "Xong", vanished: "Người lạ biến mất. Vẫn hãy vẽ nốt nửa của bạn." },
  pl: { draw: "Narysuj:", done: "Gotowe", vanished: "Nieznajomy zniknął. Dokończ swoją połowę mimo to." },
  nl: { draw: "Teken:", done: "Klaar", vanished: "Je vreemdeling is weg. Maak je helft toch af." },
};

const packs = Object.fromEntries(Object.keys(ui).map((locale) => [locale, {}]));
const lineDir = new URL("./locale-lines", import.meta.url);
if (existsSync(lineDir)) {
  for (const name of readdirSync(lineDir).filter((file) => file.endsWith(".txt"))) {
    const locale = name.replace(/\.txt$/, "");
    if (!packs[locale]) throw new Error(`unknown line locale ${locale}`);
    const lines = readFileSync(new URL(`./locale-lines/${name}`, import.meta.url), "utf8").trim().split(/\n/);
    if (lines.length !== MATCH_PROMPTS.length) throw new Error(`${locale} has ${lines.length} lines`);
    MATCH_PROMPTS.forEach((prompt, index) => {
      packs[locale][prompt] = lines[index];
    });
  }
}
for (const name of readdirSync(new URL("./locale-chunks", import.meta.url)).filter((file) => file.endsWith(".json"))) {
  const chunk = JSON.parse(readFileSync(new URL(`./locale-chunks/${name}`, import.meta.url), "utf8"));
  const localeFromName = name.replace(/\.json$/, "");
  const flat = packs[localeFromName] && Object.values(chunk).every((value) => typeof value === "string");
  if (flat) {
    Object.assign(packs[localeFromName], chunk);
    continue;
  }
  for (const [prompt, row] of Object.entries(chunk)) {
    if (typeof row === "string") throw new Error(`${name} mixed ${prompt}`);
    for (const [locale, line] of Object.entries(row)) {
      if (!packs[locale]) throw new Error(`unknown locale ${locale} for ${prompt}`);
      packs[locale][prompt] = line;
    }
  }
}

mkdirSync(new URL("../src/client/i18n/prompts", import.meta.url), { recursive: true });
for (const [locale, prompts] of Object.entries(packs)) {
  const missing = MATCH_PROMPTS.filter((prompt) => !prompts[prompt]);
  if (missing.length) throw new Error(`${locale} missing ${missing.length}: ${missing.slice(0, 5).join(" | ")}`);
  const extra = Object.keys(prompts).filter((prompt) => !MATCH_PROMPTS.includes(prompt));
  if (extra.length) throw new Error(`${locale} extra ${extra[0]}`);
  writeFileSync(
    new URL(`../src/client/i18n/prompts/${locale}.json`, import.meta.url),
    JSON.stringify({ ui: ui[locale], prompts }),
  );
}
console.log("locales written", Object.keys(packs).length);
