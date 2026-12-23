import { Artist, clipToRole, fitHalfToAspect, mulberry32, wobbleStrokes, type RawStroke } from "./artist.js";
import { GOLDEN_RECIPES } from "./golden.js";
import { PROMPTS, RECIPES } from "./recipes.js";
import type { Role, Stroke } from "./types.js";

export function hashSeed(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function pickPrompt(rand: () => number, avoid?: string): string {
  if (PROMPTS.length === 0) return "a horse";
  let index = Math.floor(rand() * PROMPTS.length) % PROMPTS.length;
  if (PROMPTS[index] === avoid) index = (index + 1) % PROMPTS.length;
  return PROMPTS[index] ?? "a horse";
}

export function fullStrokes(prompt: string, seed: number): RawStroke[] {
  const draw = RECIPES[prompt] ?? GOLDEN_RECIPES[prompt] ?? RECIPES["a horse"];
  const artist = new Artist();
  draw?.(artist);
  return wobbleStrokes(artist.strokes, mulberry32(seed >>> 0));
}

export function botStrokes(prompt: string, role: Role, seed: number): Stroke[] {
  return fitHalfToAspect(clipToRole(fullStrokes(prompt, seed), role), role);
}

export function drawingSvg(prompt: string, seed = 1): string {
  const strokes = fullStrokes(prompt, seed);
  const paths = strokes
    .map((stroke) => {
      const d = stroke.points
        .map((p, i) => `${i === 0 ? "M" : "L"}${(p.x * 360).toFixed(1)} ${(p.y * 360).toFixed(1)}`)
        .join(" ");
      const width = Math.max(1.2, stroke.size * 360).toFixed(2);
      return `<path d="${d}" fill="none" stroke="${stroke.color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;
    })
    .join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="360" height="360" viewBox="0 0 360 360"><rect width="360" height="360" fill="#fffdf8"/>${paths}<path d="M180 8 V352" stroke="#1A120B" stroke-opacity="0.15" stroke-dasharray="4 4"/></svg>`;
}
