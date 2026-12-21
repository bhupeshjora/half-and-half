import { floodFillRGBA, FILL_H, FILL_W } from "./fill.js";
import type { Stroke } from "./types.js";

/** Unpainted paper, same cutoff the flood fill uses. */
const PAPER_ALPHA = 28;
/** Neighboring pixels closer than this count as one region. */
const REGION_TOL = 16;
/**
 * A rebuilt photo fills most of the half. Line drawings, including bot
 * recipes, leave more paper than this.
 */
export const PHOTO_PAINT_MIN = 0.58;
/**
 * Quantized photos break into many separate color regions. A fill plus
 * ordinary strokes stays far below this.
 */
export const PHOTO_REGION_MIN = 48;

function hexToRgb(color: string): [number, number, number] {
  const n = Number.parseInt(color.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function stamp(
  data: Uint8ClampedArray,
  cx: number,
  cy: number,
  radius: number,
  rgb: readonly [number, number, number],
  erase: boolean,
): void {
  const rad = Math.max(1, radius);
  const x0 = Math.max(0, Math.floor(cx - rad));
  const x1 = Math.min(FILL_W - 1, Math.ceil(cx + rad));
  const y0 = Math.max(0, Math.floor(cy - rad));
  const y1 = Math.min(FILL_H - 1, Math.ceil(cy + rad));
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      if ((x - cx) ** 2 + (y - cy) ** 2 > rad * rad) continue;
      const o = (y * FILL_W + x) * 4;
      if (erase) {
        data[o] = 0;
        data[o + 1] = 0;
        data[o + 2] = 0;
        data[o + 3] = 0;
      } else {
        data[o] = rgb[0];
        data[o + 1] = rgb[1];
        data[o + 2] = rgb[2];
        data[o + 3] = 255;
      }
    }
  }
}

function line(
  data: Uint8ClampedArray,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  radius: number,
  rgb: readonly [number, number, number],
  erase: boolean,
): void {
  const steps = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0)));
  for (let t = 0; t <= steps; t++) {
    stamp(data, x0 + ((x1 - x0) * t) / steps, y0 + ((y1 - y0) * t) / steps, radius, rgb, erase);
  }
}

/** Paint player ink onto the same 360×450 grid the client uses for fills. */
export function rasterPlayerInk(strokes: Stroke[]): Uint8ClampedArray {
  const data = new Uint8ClampedArray(FILL_W * FILL_H * 4);
  for (const stroke of strokes) {
    if (stroke.kind === "fill") {
      const point = stroke.points[0];
      if (!point) continue;
      const x = Math.max(0, Math.min(FILL_W - 1, Math.floor(point.x * FILL_W)));
      const y = Math.max(0, Math.min(FILL_H - 1, Math.floor(point.y * FILL_H)));
      floodFillRGBA(data, FILL_W, FILL_H, x, y, hexToRgb(stroke.color));
      continue;
    }
    const rgb = hexToRgb(stroke.color);
    const radius = Math.max(1.25, stroke.size * FILL_W) / 2;
    if (stroke.points.length === 1) {
      const point = stroke.points[0];
      if (point) stamp(data, point.x * FILL_W, point.y * FILL_H, radius, rgb, stroke.eraser);
      continue;
    }
    for (let i = 1; i < stroke.points.length; i++) {
      const prev = stroke.points[i - 1];
      const next = stroke.points[i];
      if (!prev || !next) continue;
      line(data, prev.x * FILL_W, prev.y * FILL_H, next.x * FILL_W, next.y * FILL_H, radius, rgb, stroke.eraser);
    }
  }
  return data;
}

function similar(data: Uint8ClampedArray, i: number, j: number): boolean {
  const a = i * 4;
  const b = j * 4;
  const paperA = (data[a + 3] ?? 0) < PAPER_ALPHA;
  const paperB = (data[b + 3] ?? 0) < PAPER_ALPHA;
  if (paperA || paperB) return paperA && paperB;
  return (
    Math.abs((data[a] ?? 0) - (data[b] ?? 0)) +
      Math.abs((data[a + 1] ?? 0) - (data[b + 1] ?? 0)) +
      Math.abs((data[a + 2] ?? 0) - (data[b + 2] ?? 0)) <=
    REGION_TOL
  );
}

export function inkCoverage(data: Uint8ClampedArray): { painted: number; regions: number } {
  const n = FILL_W * FILL_H;
  const seen = new Uint8Array(n);
  const stack = new Int32Array(n);
  let painted = 0;
  let regions = 0;
  for (let i = 0; i < n; i++) {
    if ((data[i * 4 + 3] ?? 0) >= PAPER_ALPHA) painted += 1;
    if (seen[i]) continue;
    regions += 1;
    let sp = 0;
    stack[sp++] = i;
    seen[i] = 1;
    while (sp > 0) {
      const cur = stack[--sp] ?? 0;
      const x = cur % FILL_W;
      const y = (cur / FILL_W) | 0;
      if (x > 0 && !seen[cur - 1] && similar(data, cur, cur - 1)) {
        seen[cur - 1] = 1;
        stack[sp++] = cur - 1;
      }
      if (x + 1 < FILL_W && !seen[cur + 1] && similar(data, cur, cur + 1)) {
        seen[cur + 1] = 1;
        stack[sp++] = cur + 1;
      }
      if (y > 0 && !seen[cur - FILL_W] && similar(data, cur, cur - FILL_W)) {
        seen[cur - FILL_W] = 1;
        stack[sp++] = cur - FILL_W;
      }
      if (y + 1 < FILL_H && !seen[cur + FILL_W] && similar(data, cur, cur + FILL_W)) {
        seen[cur + FILL_W] = 1;
        stack[sp++] = cur + FILL_W;
      }
    }
  }
  return { painted: painted / n, regions };
}

/**
 * True when player ink paints a photo-like half: most of the canvas is
 * covered, and that paint is split into many separate regions.
 */
export function looksLikeRebuiltPhoto(strokes: Stroke[]): boolean {
  const stats = inkCoverage(rasterPlayerInk(strokes));
  return stats.painted >= PHOTO_PAINT_MIN && stats.regions >= PHOTO_REGION_MIN;
}
