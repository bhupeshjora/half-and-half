import { Artist } from "./artist.js";
import { pickUnseen, type RecentPrompts } from "./prompts.js";

/**
 * Nepal has no daylight saving, so Asia/Kathmandu is a fixed UTC+5:45 offset.
 * Golden rounds use the same Nepal calendar day as the rest of the site.
 */
export const NEPAL_OFFSET_MS = (5 * 60 + 45) * 60 * 1000;
export const GOLDEN_DAY_MS = 24 * 60 * 60 * 1000;

/**
 * `GOLDEN_ROUND_ONE_IN=0` turns golden rounds off.
 * `GOLDEN_ROUND_ONE_IN=1` forces every eligible match golden, for local checks.
 * Any other value, including unset, uses one site-wide golden round per Nepal day.
 */
export const GOLDEN_ROUND_ONE_IN = 500;

export const GOLDEN_REWARD_COPY =
  "Post this card on X and tag @halfandhalfart for a chance at $HALF rewards.";

/**
 * Exclusive drawing prompts for golden rounds. Same short style as the ordinary bank.
 * Kept out of MATCH_PROMPTS so they stay rare and ordinary prompt pages stay unchanged.
 */
export const GOLDEN_PROMPTS = [
  "a lion in a crown",
  "a fox with a lantern",
  "a whale under stars",
  "a phoenix rising",
  "a knight with a banner",
  "a stag with gold antlers",
  "a ship of treasure",
  "a cat with a medal",
  "a moon in a locket",
  "a bee on a sunflower",
  "an owl with a key",
  "a castle on a cloud",
  "a dragon with a pearl",
  "a peacock in display",
  "a sun wearing a crown",
  "a mermaid with a harp",
] as const;

const INK = "#1A120B";
const GOLD = "#C6A035";
const GOLD_DEEP = "#8A6A12";
const RED = "#E23A2B";
const ORANGE = "#F08A12";
const YELLOW = "#F0C000";
const GREEN = "#1F9D55";
const BLUE = "#2457E6";
const BROWN = "#8A5430";
const WHITE = "#FFFCFA";
const PINK = "#FF4F8B";

function ground(a: Artist, y = 0.88): void {
  a.ink(INK, 0.008);
  a.line([
    [0.08, y],
    [0.92, y],
  ]);
}

function crown(a: Artist, cx: number, cy: number, w = 0.16): void {
  a.ink(GOLD, 0.014);
  a.line([
    [cx - w, cy + 0.04],
    [cx - w * 0.7, cy - 0.05],
    [cx - w * 0.25, cy + 0.01],
    [cx, cy - 0.07],
    [cx + w * 0.25, cy + 0.01],
    [cx + w * 0.7, cy - 0.05],
    [cx + w, cy + 0.04],
    [cx - w, cy + 0.04],
  ]);
  a.ink(GOLD_DEEP, 0.01);
  a.line([
    [cx - w, cy + 0.04],
    [cx + w, cy + 0.04],
  ]);
}

function lionCrown(a: Artist): void {
  ground(a);
  a.ink(ORANGE, 0.016);
  a.fillShape(0.5, 0.58, 0.2, 0.16, "#E0A24A");
  a.ink(INK, 0.012);
  a.shape(0.5, 0.58, 0.2, 0.16);
  a.ink(GOLD, 0.014);
  a.shape(0.5, 0.42, 0.18, 0.16);
  a.ink(INK, 0.012);
  a.fillShape(0.43, 0.4, 0.018, 0.02, INK);
  a.fillShape(0.57, 0.4, 0.018, 0.02, INK);
  a.ink(INK, 0.01);
  a.line([
    [0.46, 0.48],
    [0.5, 0.51],
    [0.54, 0.48],
  ]);
  a.line([
    [0.34, 0.7],
    [0.3, 0.86],
  ]);
  a.line([
    [0.66, 0.7],
    [0.7, 0.86],
  ]);
  a.line([
    [0.7, 0.58],
    [0.86, 0.5],
    [0.9, 0.62],
  ]);
  crown(a, 0.5, 0.24, 0.14);
}

function foxLantern(a: Artist): void {
  ground(a);
  a.ink(ORANGE, 0.015);
  a.fillShape(0.42, 0.6, 0.16, 0.12, "#E07A2F");
  a.ink(INK, 0.012);
  a.shape(0.42, 0.6, 0.16, 0.12);
  a.line([
    [0.3, 0.5],
    [0.26, 0.32],
    [0.38, 0.46],
  ]);
  a.line([
    [0.5, 0.48],
    [0.56, 0.3],
    [0.52, 0.5],
  ]);
  a.fillShape(0.36, 0.56, 0.016, 0.018, INK);
  a.fillShape(0.46, 0.56, 0.016, 0.018, INK);
  a.ink(INK, 0.011);
  a.line([
    [0.28, 0.62],
    [0.16, 0.66],
  ]);
  a.line([
    [0.34, 0.72],
    [0.3, 0.86],
  ]);
  a.line([
    [0.5, 0.72],
    [0.54, 0.86],
  ]);
  a.ink(BROWN, 0.012);
  a.line([
    [0.56, 0.58],
    [0.78, 0.5],
    [0.86, 0.62],
    [0.7, 0.7],
  ]);
  a.ink(INK, 0.012);
  a.box(0.7, 0.42, 0.14, 0.18);
  a.ink(YELLOW, 0.012);
  a.fillShape(0.77, 0.51, 0.04, 0.05, YELLOW);
  a.ink(INK, 0.01);
  a.line([
    [0.77, 0.42],
    [0.77, 0.34],
  ]);
}

function whaleStars(a: Artist): void {
  ground(a, 0.82);
  a.ink(BLUE, 0.016);
  a.fillShape(0.48, 0.62, 0.28, 0.12, "#4C7DDB");
  a.ink(INK, 0.012);
  a.shape(0.48, 0.62, 0.28, 0.12);
  a.line([
    [0.74, 0.6],
    [0.9, 0.5],
    [0.86, 0.66],
    [0.74, 0.64],
  ]);
  a.fillShape(0.3, 0.58, 0.016, 0.018, INK);
  a.ink(WHITE, 0.01);
  a.line([
    [0.4, 0.68],
    [0.58, 0.7],
  ]);
  a.ink(GOLD, 0.012);
  for (const [x, y] of [
    [0.18, 0.22],
    [0.34, 0.16],
    [0.52, 0.2],
    [0.7, 0.14],
    [0.84, 0.24],
  ] as const) {
    a.line([
      [x, y - 0.03],
      [x, y + 0.03],
    ]);
    a.line([
      [x - 0.03, y],
      [x + 0.03, y],
    ]);
  }
}

function phoenix(a: Artist): void {
  ground(a);
  a.ink(ORANGE, 0.015);
  a.fillShape(0.5, 0.56, 0.1, 0.14, ORANGE);
  a.ink(INK, 0.012);
  a.shape(0.5, 0.56, 0.1, 0.14);
  a.fillShape(0.5, 0.38, 0.07, 0.07, GOLD);
  a.ink(INK, 0.011);
  a.shape(0.5, 0.38, 0.07, 0.07);
  a.fillShape(0.47, 0.37, 0.012, 0.014, INK);
  a.fillShape(0.53, 0.37, 0.012, 0.014, INK);
  a.ink(RED, 0.014);
  a.line([
    [0.4, 0.5],
    [0.16, 0.34],
    [0.28, 0.58],
    [0.4, 0.56],
  ]);
  a.line([
    [0.6, 0.5],
    [0.84, 0.34],
    [0.72, 0.58],
    [0.6, 0.56],
  ]);
  a.ink(GOLD, 0.013);
  a.line([
    [0.46, 0.7],
    [0.4, 0.86],
    [0.5, 0.78],
    [0.6, 0.86],
    [0.54, 0.7],
  ]);
  a.ink(ORANGE, 0.012);
  a.line([
    [0.5, 0.3],
    [0.5, 0.18],
    [0.56, 0.24],
  ]);
}

function knightBanner(a: Artist): void {
  ground(a);
  a.ink(INK, 0.013);
  a.fillShape(0.4, 0.4, 0.08, 0.09, "#D9D3C5");
  a.shape(0.4, 0.4, 0.08, 0.09);
  a.box(0.32, 0.5, 0.16, 0.22);
  a.line([
    [0.34, 0.72],
    [0.32, 0.86],
  ]);
  a.line([
    [0.46, 0.72],
    [0.48, 0.86],
  ]);
  a.line([
    [0.48, 0.54],
    [0.62, 0.5],
  ]);
  a.ink(BROWN, 0.012);
  a.line([
    [0.66, 0.22],
    [0.66, 0.86],
  ]);
  a.ink(GOLD, 0.014);
  a.line([
    [0.66, 0.24],
    [0.88, 0.3],
    [0.66, 0.4],
  ]);
  a.ink(RED, 0.012);
  a.line([
    [0.7, 0.3],
    [0.82, 0.32],
  ]);
}

function stagAntlers(a: Artist): void {
  ground(a);
  a.ink(BROWN, 0.015);
  a.fillShape(0.48, 0.6, 0.16, 0.12, "#B07A45");
  a.ink(INK, 0.012);
  a.shape(0.48, 0.6, 0.16, 0.12);
  a.fillShape(0.62, 0.46, 0.07, 0.06, "#B07A45");
  a.shape(0.62, 0.46, 0.07, 0.06);
  a.fillShape(0.64, 0.45, 0.012, 0.014, INK);
  a.line([
    [0.36, 0.7],
    [0.32, 0.86],
  ]);
  a.line([
    [0.44, 0.7],
    [0.42, 0.86],
  ]);
  a.line([
    [0.54, 0.7],
    [0.56, 0.86],
  ]);
  a.line([
    [0.6, 0.68],
    [0.64, 0.86],
  ]);
  a.ink(GOLD, 0.013);
  a.line([
    [0.58, 0.4],
    [0.5, 0.22],
    [0.42, 0.28],
  ]);
  a.line([
    [0.5, 0.22],
    [0.54, 0.14],
  ]);
  a.line([
    [0.66, 0.4],
    [0.76, 0.22],
    [0.84, 0.3],
  ]);
  a.line([
    [0.76, 0.22],
    [0.74, 0.12],
  ]);
}

function treasureShip(a: Artist): void {
  ground(a, 0.8);
  a.ink(BLUE, 0.012);
  a.line([
    [0.08, 0.78],
    [0.28, 0.74],
    [0.5, 0.8],
    [0.72, 0.74],
    [0.92, 0.78],
  ]);
  a.ink(BROWN, 0.015);
  a.line([
    [0.22, 0.62],
    [0.3, 0.76],
    [0.7, 0.76],
    [0.8, 0.62],
    [0.22, 0.62],
  ]);
  a.ink(INK, 0.012);
  a.line([
    [0.5, 0.62],
    [0.5, 0.28],
  ]);
  a.ink(WHITE, 0.013);
  a.line([
    [0.5, 0.3],
    [0.74, 0.42],
    [0.5, 0.54],
  ]);
  a.ink(GOLD, 0.013);
  a.box(0.4, 0.64, 0.16, 0.1);
  a.line([
    [0.4, 0.69],
    [0.56, 0.69],
  ]);
}

function catMedal(a: Artist): void {
  ground(a);
  a.ink(ORANGE, 0.015);
  a.fillShape(0.5, 0.6, 0.16, 0.13, "#E0A24A");
  a.ink(INK, 0.012);
  a.shape(0.5, 0.6, 0.16, 0.13);
  a.line([
    [0.36, 0.5],
    [0.32, 0.32],
    [0.44, 0.46],
  ]);
  a.line([
    [0.64, 0.5],
    [0.68, 0.32],
    [0.56, 0.46],
  ]);
  a.fillShape(0.44, 0.56, 0.016, 0.018, INK);
  a.fillShape(0.56, 0.56, 0.016, 0.018, INK);
  a.line([
    [0.38, 0.72],
    [0.34, 0.86],
  ]);
  a.line([
    [0.62, 0.72],
    [0.66, 0.86],
  ]);
  a.ink(GOLD, 0.013);
  a.line([
    [0.46, 0.68],
    [0.5, 0.76],
    [0.54, 0.68],
  ]);
  a.shape(0.5, 0.8, 0.05, 0.05);
  a.ink(GOLD_DEEP, 0.01);
  a.line([
    [0.5, 0.77],
    [0.5, 0.83],
  ]);
}

function moonLocket(a: Artist): void {
  ground(a);
  a.ink(GOLD, 0.014);
  a.shape(0.5, 0.46, 0.22, 0.22);
  a.ink(INK, 0.012);
  a.shape(0.5, 0.46, 0.22, 0.22);
  a.ink(YELLOW, 0.014);
  a.arc(0.5, 0.46, 0.12, 0.12, 0.4, Math.PI * 1.7);
  a.ink(INK, 0.011);
  a.fillShape(0.46, 0.44, 0.012, 0.014, INK);
  a.fillShape(0.54, 0.44, 0.012, 0.014, INK);
  a.ink(GOLD_DEEP, 0.012);
  a.line([
    [0.5, 0.24],
    [0.5, 0.16],
  ]);
  a.shape(0.5, 0.14, 0.03, 0.03);
  a.ink(INK, 0.01);
  a.line([
    [0.28, 0.7],
    [0.72, 0.7],
  ]);
}

function beeSunflower(a: Artist): void {
  ground(a);
  a.ink(GREEN, 0.013);
  a.line([
    [0.62, 0.86],
    [0.62, 0.5],
  ]);
  a.ink(YELLOW, 0.014);
  a.fillShape(0.62, 0.4, 0.12, 0.12, YELLOW);
  a.ink(BROWN, 0.012);
  a.fillShape(0.62, 0.4, 0.05, 0.05, BROWN);
  a.ink(GOLD, 0.012);
  for (let i = 0; i < 8; i++) {
    const t = (i / 8) * Math.PI * 2;
    a.line([
      [0.62 + Math.cos(t) * 0.08, 0.4 + Math.sin(t) * 0.08],
      [0.62 + Math.cos(t) * 0.16, 0.4 + Math.sin(t) * 0.16],
    ]);
  }
  a.ink(INK, 0.012);
  a.fillShape(0.32, 0.5, 0.08, 0.06, YELLOW);
  a.shape(0.32, 0.5, 0.08, 0.06);
  a.line([
    [0.28, 0.5],
    [0.36, 0.5],
  ]);
  a.ink(WHITE, 0.011);
  a.shape(0.26, 0.42, 0.06, 0.04);
  a.shape(0.38, 0.42, 0.06, 0.04);
  a.ink(INK, 0.01);
  a.fillShape(0.29, 0.48, 0.01, 0.012, INK);
}

function owlKey(a: Artist): void {
  ground(a);
  a.ink(BROWN, 0.015);
  a.fillShape(0.46, 0.56, 0.14, 0.18, "#A67C52");
  a.ink(INK, 0.012);
  a.shape(0.46, 0.56, 0.14, 0.18);
  a.shape(0.4, 0.46, 0.05, 0.05);
  a.shape(0.52, 0.46, 0.05, 0.05);
  a.fillShape(0.4, 0.46, 0.016, 0.016, INK);
  a.fillShape(0.52, 0.46, 0.016, 0.016, INK);
  a.ink(ORANGE, 0.011);
  a.line([
    [0.44, 0.54],
    [0.46, 0.58],
    [0.48, 0.54],
  ]);
  a.ink(INK, 0.012);
  a.line([
    [0.38, 0.74],
    [0.36, 0.86],
  ]);
  a.line([
    [0.54, 0.74],
    [0.56, 0.86],
  ]);
  a.ink(GOLD, 0.013);
  a.shape(0.74, 0.5, 0.05, 0.05);
  a.line([
    [0.74, 0.55],
    [0.74, 0.74],
  ]);
  a.line([
    [0.74, 0.68],
    [0.8, 0.68],
  ]);
  a.line([
    [0.74, 0.74],
    [0.8, 0.74],
  ]);
}

function castleCloud(a: Artist): void {
  a.ink(BLUE, 0.012);
  a.fillShape(0.5, 0.78, 0.28, 0.08, "#D7E6F8");
  a.ink(INK, 0.011);
  a.shape(0.34, 0.76, 0.12, 0.07);
  a.shape(0.52, 0.78, 0.16, 0.08);
  a.shape(0.7, 0.76, 0.12, 0.07);
  a.ink(INK, 0.013);
  a.box(0.32, 0.4, 0.36, 0.28);
  a.box(0.28, 0.28, 0.12, 0.16);
  a.box(0.6, 0.28, 0.12, 0.16);
  a.box(0.44, 0.22, 0.12, 0.18);
  a.ink(GOLD, 0.012);
  a.line([
    [0.5, 0.22],
    [0.5, 0.12],
    [0.58, 0.16],
  ]);
  a.ink(INK, 0.011);
  a.box(0.46, 0.54, 0.08, 0.14);
}

function dragonPearl(a: Artist): void {
  ground(a);
  a.ink(GREEN, 0.015);
  a.fillShape(0.46, 0.58, 0.16, 0.11, "#6FBF4A");
  a.ink(INK, 0.012);
  a.shape(0.46, 0.58, 0.16, 0.11);
  a.fillShape(0.66, 0.46, 0.08, 0.07, "#6FBF4A");
  a.shape(0.66, 0.46, 0.08, 0.07);
  a.fillShape(0.68, 0.44, 0.012, 0.014, INK);
  a.line([
    [0.3, 0.56],
    [0.16, 0.48],
    [0.12, 0.62],
  ]);
  a.ink(GREEN, 0.012);
  a.line([
    [0.4, 0.48],
    [0.28, 0.3],
    [0.46, 0.5],
  ]);
  a.line([
    [0.52, 0.5],
    [0.62, 0.28],
    [0.56, 0.52],
  ]);
  a.ink(INK, 0.011);
  a.line([
    [0.38, 0.68],
    [0.34, 0.86],
  ]);
  a.line([
    [0.54, 0.68],
    [0.58, 0.86],
  ]);
  a.ink(GOLD, 0.013);
  a.fillShape(0.8, 0.58, 0.06, 0.06, GOLD);
  a.ink(INK, 0.011);
  a.shape(0.8, 0.58, 0.06, 0.06);
}

function peacock(a: Artist): void {
  ground(a);
  a.ink(BLUE, 0.014);
  a.fillShape(0.5, 0.62, 0.1, 0.12, "#2F6FDB");
  a.ink(INK, 0.012);
  a.shape(0.5, 0.62, 0.1, 0.12);
  a.fillShape(0.5, 0.46, 0.06, 0.06, "#2F6FDB");
  a.shape(0.5, 0.46, 0.06, 0.06);
  a.fillShape(0.5, 0.45, 0.012, 0.014, INK);
  a.ink(GOLD, 0.012);
  a.line([
    [0.5, 0.4],
    [0.5, 0.3],
  ]);
  a.ink(GREEN, 0.012);
  for (const [x, y] of [
    [0.22, 0.34],
    [0.3, 0.24],
    [0.42, 0.2],
    [0.58, 0.2],
    [0.7, 0.24],
    [0.78, 0.34],
  ] as const) {
    a.line([
      [0.5, 0.58],
      [x, y],
    ]);
    a.ink(GOLD, 0.011);
    a.shape(x, y, 0.035, 0.035);
    a.ink(GREEN, 0.012);
  }
  a.ink(INK, 0.011);
  a.line([
    [0.46, 0.74],
    [0.44, 0.86],
  ]);
  a.line([
    [0.54, 0.74],
    [0.56, 0.86],
  ]);
}

function sunCrown(a: Artist): void {
  ground(a);
  a.ink(YELLOW, 0.015);
  a.fillShape(0.5, 0.52, 0.16, 0.16, YELLOW);
  a.ink(INK, 0.012);
  a.shape(0.5, 0.52, 0.16, 0.16);
  a.fillShape(0.44, 0.5, 0.016, 0.018, INK);
  a.fillShape(0.56, 0.5, 0.016, 0.018, INK);
  a.line([
    [0.44, 0.58],
    [0.5, 0.62],
    [0.56, 0.58],
  ]);
  a.ink(ORANGE, 0.012);
  for (let i = 0; i < 8; i++) {
    const t = (i / 8) * Math.PI * 2;
    a.line([
      [0.5 + Math.cos(t) * 0.2, 0.52 + Math.sin(t) * 0.2],
      [0.5 + Math.cos(t) * 0.3, 0.52 + Math.sin(t) * 0.3],
    ]);
  }
  crown(a, 0.5, 0.28, 0.13);
}

function mermaidHarp(a: Artist): void {
  ground(a, 0.84);
  a.ink(PINK, 0.014);
  a.fillShape(0.4, 0.4, 0.08, 0.09, "#F0C3A0");
  a.ink(INK, 0.012);
  a.shape(0.4, 0.4, 0.08, 0.09);
  a.fillShape(0.38, 0.39, 0.012, 0.014, INK);
  a.fillShape(0.44, 0.39, 0.012, 0.014, INK);
  a.ink(GREEN, 0.014);
  a.line([
    [0.4, 0.5],
    [0.36, 0.7],
    [0.5, 0.78],
    [0.62, 0.7],
    [0.7, 0.8],
  ]);
  a.ink(GOLD, 0.013);
  a.arc(0.7, 0.5, 0.1, 0.16, -Math.PI * 0.7, Math.PI * 0.7);
  a.ink(INK, 0.01);
  a.line([
    [0.7, 0.36],
    [0.7, 0.64],
  ]);
  a.line([
    [0.66, 0.42],
    [0.74, 0.42],
  ]);
  a.line([
    [0.66, 0.5],
    [0.74, 0.5],
  ]);
  a.line([
    [0.66, 0.58],
    [0.74, 0.58],
  ]);
}

export const GOLDEN_RECIPES: Record<string, (a: Artist) => void> = {
  "a lion in a crown": lionCrown,
  "a fox with a lantern": foxLantern,
  "a whale under stars": whaleStars,
  "a phoenix rising": phoenix,
  "a knight with a banner": knightBanner,
  "a stag with gold antlers": stagAntlers,
  "a ship of treasure": treasureShip,
  "a cat with a medal": catMedal,
  "a moon in a locket": moonLocket,
  "a bee on a sunflower": beeSunflower,
  "an owl with a key": owlKey,
  "a castle on a cloud": castleCloud,
  "a dragon with a pearl": dragonPearl,
  "a peacock in display": peacock,
  "a sun wearing a crown": sunCrown,
  "a mermaid with a harp": mermaidHarp,
};

/**
 * Read the golden-round switch. Missing or invalid values keep daily mode.
 * 0 disables golden rounds. 1 forces every eligible match golden.
 * Values above 1 no longer roll a per-match chance; the server awards at most
 * one golden round per Nepal calendar day.
 */
export function goldenRoundOneIn(raw: string | undefined = process.env.GOLDEN_ROUND_ONE_IN): number {
  if (raw == null || raw.trim() === "") return GOLDEN_ROUND_ONE_IN;
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0) return GOLDEN_ROUND_ONE_IN;
  return Math.floor(n);
}

export function goldenRoundsDisabled(oneIn: number): boolean {
  return oneIn <= 0;
}

export function goldenRoundsForced(oneIn: number): boolean {
  return oneIn === 1;
}

/** Nepal calendar date, `YYYY-MM-DD`. */
export function nepalDateKey(now: number): string {
  const shifted = new Date(now + NEPAL_OFFSET_MS);
  const month = String(shifted.getUTCMonth() + 1).padStart(2, "0");
  const day = String(shifted.getUTCDate()).padStart(2, "0");
  return `${shifted.getUTCFullYear()}-${month}-${day}`;
}

/** Inclusive start and exclusive end of the Nepal calendar day that contains `now`. */
export function nepalDayBounds(now: number): { day: string; start: number; end: number } {
  const day = nepalDateKey(now);
  const [year, month, date] = day.split("-").map(Number);
  const start = Date.UTC(year ?? 1970, (month ?? 1) - 1, date ?? 1) - NEPAL_OFFSET_MS;
  return { day, start, end: start + GOLDEN_DAY_MS };
}

/**
 * Pick the instant when today's golden ticket becomes claimable.
 * The draw is uniform across the remaining Nepal day, so a boot or first
 * match later in the day does not dump the ticket on whoever is online then
 * just because an earlier random time already passed.
 */
export function pickGoldenTargetAt(now: number, rand: () => number): number {
  const { start, end } = nepalDayBounds(now);
  const from = Math.max(now, start);
  const span = Math.max(1, end - from);
  const unit = rand();
  const clamped = Number.isFinite(unit) ? Math.min(Math.max(unit, 0), 0.999999999) : 0;
  return Math.min(end - 1, from + Math.floor(clamped * span));
}

/** Kept for older tests. Daily mode does not use a per-match roll. */
export function rollGolden(rand: () => number, oneIn: number): boolean {
  if (oneIn <= 0) return false;
  if (oneIn === 1) return true;
  return rand() < 1 / oneIn;
}

export function pickGoldenPrompt(rand: () => number, a: RecentPrompts, b?: RecentPrompts): string {
  return pickUnseen(GOLDEN_PROMPTS, rand, a, b);
}

export function isGoldenPrompt(prompt: string): boolean {
  return (GOLDEN_PROMPTS as readonly string[]).includes(prompt);
}
