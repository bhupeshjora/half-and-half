import { looksLikeRebuiltPhoto } from "./photoInk.js";
import { INK_COLORS, MAX_FILLS, type Stroke } from "./types.js";

/** Coordinates travel as integers on a 0…10000 grid. 1 unit is 0.01% of the half. */
export const COORD_SCALE = 10_000;
const SIZE_SCALE = 1_000;
const HEX = /^#[0-9a-fA-F]{6}$/;

/**
 * Cheap prefilter only. A 16- or 32-color quantization of the reported photo
 * is still a photograph, so player ink is also checked after rasterizing.
 * Bot recipes stay well under this.
 */
export const MAX_INK_COLORS = 32;
/**
 * Total points on one half. High enough for a frantic 25s scribble, far below
 * the old 400 × 2,500 budget that could repaint every pixel of the half.
 */
export const MAX_INK_POINTS = 80_000;
/** Smallest brush the official client has ever sent. Fills are exempt. */
export const MIN_PLAYER_BRUSH = 0.012;

function clamp01(n: number): number {
  return Math.max(0, Math.min(1, n));
}

function quantizeUnit(n: number): number {
  return clamp01(Math.round(n * COORD_SCALE) / COORD_SCALE);
}

function colorToken(color: string): number | string {
  const upper = color.toUpperCase();
  const index = INK_COLORS.findIndex((ink) => ink.toUpperCase() === upper);
  return index >= 0 ? index : color;
}

function colorFrom(token: unknown): string | null {
  if (typeof token === "number" && Number.isInteger(token) && token >= 0 && token < INK_COLORS.length) {
    return INK_COLORS[token];
  }
  if (typeof token === "string" && HEX.test(token)) return token;
  return null;
}

/** Compact stroke list for the wire. No ids, no floats, flat integer points. */
export function packStrokes(strokes: Stroke[]): unknown[] {
  return strokes.map((stroke) => {
    const packed: Record<string, unknown> = {
      c: colorToken(stroke.color),
      z: Math.round(stroke.size * SIZE_SCALE),
      e: stroke.eraser ? 1 : 0,
      p: stroke.points.flatMap((point) => [
        Math.round(clamp01(point.x) * COORD_SCALE),
        Math.round(clamp01(point.y) * COORD_SCALE),
      ]),
    };
    if (stroke.kind === "fill") packed.f = 1;
    return packed;
  });
}

function readGrid(value: unknown): number | null {
  if (typeof value !== "number" || !Number.isInteger(value) || value < 0 || value > COORD_SCALE) return null;
  return value / COORD_SCALE;
}

function readUnit(value: unknown): number | null {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  if (value > 1 && value <= COORD_SCALE) return quantizeUnit(value / COORD_SCALE);
  if (value >= 0 && value <= 1) return quantizeUnit(value);
  return null;
}

function readPoints(input: unknown, limit: number): Stroke["points"] | null {
  if (!Array.isArray(input)) return null;
  if (input.length === 0) return [];
  if (typeof input[0] === "number") {
    if (input.length % 2 !== 0 || input.length / 2 > limit) return null;
    const points: Stroke["points"] = [];
    for (let i = 0; i < input.length; i += 2) {
      const x = readGrid(input[i]);
      const y = readGrid(input[i + 1]);
      if (x == null || y == null) return null;
      points.push({ x, y });
    }
    return points;
  }
  if (input.length > limit) return null;
  const points: Stroke["points"] = [];
  for (const raw of input) {
    if (Array.isArray(raw) && raw.length === 2) {
      const x = readGrid(raw[0]);
      const y = readGrid(raw[1]);
      if (x == null || y == null) return null;
      points.push({ x, y });
      continue;
    }
    if (!raw || typeof raw !== "object") return null;
    const point = raw as { x?: unknown; y?: unknown };
    const x = readUnit(point.x);
    const y = readUnit(point.y);
    if (x == null || y == null) return null;
    points.push({ x, y });
  }
  return points;
}

/** Accepts the compact wire format and the older `{x,y}` stroke objects. */
export function decodeStrokes(input: unknown): Stroke[] | null {
  if (!Array.isArray(input) || input.length > 400) return null;
  const strokes: Stroke[] = [];
  let fills = 0;
  for (const raw of input) {
    if (!raw || typeof raw !== "object") return null;
    const source = raw as Record<string, unknown>;
    const compact = "p" in source || "c" in source || "z" in source;
    const color = colorFrom(compact ? source.c : source.color);
    if (!color) return null;
    const fill = compact ? source.f === 1 : source.kind === "fill";
    if (!fill && compact && source.f !== undefined && source.f !== 0) return null;
    if (!fill && !compact && source.kind !== undefined && source.kind !== "stroke") return null;
    const points = readPoints(compact ? source.p : source.points, fill ? 1 : 2500);
    if (!points) return null;
    if (fill) {
      if (fills >= MAX_FILLS) continue;
      if (points.length !== 1) return null;
      fills += 1;
      strokes.push({ id: "", kind: "fill", color, size: 0, eraser: false, points });
      continue;
    }
    const sizeRaw = compact ? source.z : source.size;
    const size = typeof sizeRaw === "number" && Number.isFinite(sizeRaw)
      ? compact
        ? sizeRaw / SIZE_SCALE
        : sizeRaw
      : null;
    if (size == null || size <= 0 || size > 0.2) return null;
    const eraser = compact ? source.e === 1 || source.e === true : source.eraser === true;
    if (!compact && typeof source.eraser !== "boolean") return null;
    if (points.length === 0) continue;
    strokes.push({ id: "", color, size, eraser, points });
  }
  if (!inkFitsBudget(strokes)) return null;
  return strokes;
}

function inkFitsBudget(strokes: Stroke[]): boolean {
  const colors = new Set<string>();
  let points = 0;
  for (const stroke of strokes) {
    colors.add(stroke.color.toUpperCase());
    if (colors.size > MAX_INK_COLORS) return false;
    points += stroke.points.length;
    if (points > MAX_INK_POINTS) return false;
  }
  return true;
}

/**
 * Extra checks for ink a person submitted. Bot halves skip this: recipes use
 * brush widths below the player minimum and colors outside the UI palette.
 */
export function playerInkAllowed(strokes: Stroke[]): boolean {
  if (!inkFitsBudget(strokes)) return false;
  for (const stroke of strokes) {
    if (stroke.kind === "fill") continue;
    if (stroke.size < MIN_PLAYER_BRUSH) return false;
  }
  if (looksLikeRebuiltPhoto(strokes)) return false;
  return true;
}
