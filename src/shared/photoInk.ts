import { floodFillRGBA } from "./fill.js";
import type { Stroke } from "./types.js";

/** Coarse grid: enough to keep a 4-color photo's regions, cheap enough for reveal. */
export const GUARD_W = 72;
export const GUARD_H = 90;
const PAPER_ALPHA = 28;
const REGION_TOL = 16;
const FAT_AREA = 6;
/** A full-half 2-color trace still fills the canvas. */
export const PHOTO_FULL_PAINT_MIN = 0.85;
export const PHOTO_FULL_COLOR_MIN = 2;
export const PHOTO_FULL_FAT_MIN = 14;
/**
 * A 40% copy of the photo covers about 0.17 of the half and still forms
 * many chunky regions. Ordinary sketches stay below this region count.
 */
export const PHOTO_COPY_PAINT_MIN = 0.15;
export const PHOTO_COPY_COLOR_MIN = 4;
export const PHOTO_COPY_FAT_MIN = 36;

const pixels = new Uint8ClampedArray(GUARD_W * GUARD_H * 4);
const seen = new Uint8Array(GUARD_W * GUARD_H);
const stack = new Int32Array(GUARD_W * GUARD_H);

function hexToRgb(color: string): [number, number, number] {
  const n = Number.parseInt(color.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function paintCell(x: number, y: number, r: number, g: number, b: number, erase: boolean): void {
  if (x < 0 || y < 0 || x >= GUARD_W || y >= GUARD_H) return;
  const o = (y * GUARD_W + x) * 4;
  if (erase) {
    pixels[o] = 0;
    pixels[o + 1] = 0;
    pixels[o + 2] = 0;
    pixels[o + 3] = 0;
  } else {
    pixels[o] = r;
    pixels[o + 1] = g;
    pixels[o + 2] = b;
    pixels[o + 3] = 255;
  }
}

function mark(x: number, y: number, r: number, g: number, b: number, erase: boolean, rad: number): void {
  const cx = x | 0;
  const cy = y | 0;
  paintCell(cx, cy, r, g, b, erase);
  if (rad < 1) return;
  paintCell(cx - 1, cy, r, g, b, erase);
  paintCell(cx + 1, cy, r, g, b, erase);
  paintCell(cx, cy - 1, r, g, b, erase);
  paintCell(cx, cy + 1, r, g, b, erase);
}

function strokeLine(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  r: number,
  g: number,
  b: number,
  erase: boolean,
  rad: number,
): void {
  let x = x0 | 0;
  let y = y0 | 0;
  const xEnd = x1 | 0;
  const yEnd = y1 | 0;
  const dx = Math.abs(xEnd - x);
  const dy = Math.abs(yEnd - y);
  const sx = x < xEnd ? 1 : -1;
  const sy = y < yEnd ? 1 : -1;
  let err = dx - dy;
  for (;;) {
    mark(x, y, r, g, b, erase, rad);
    if (x === xEnd && y === yEnd) break;
    const e2 = err * 2;
    if (e2 > -dy) {
      err -= dy;
      x += sx;
    }
    if (e2 < dx) {
      err += dx;
      y += sy;
    }
  }
}

function raster(strokes: Stroke[]): void {
  pixels.fill(0);
  for (const stroke of strokes) {
    if (stroke.kind === "fill") {
      const point = stroke.points[0];
      if (!point) continue;
      const x = Math.max(0, Math.min(GUARD_W - 1, (point.x * GUARD_W) | 0));
      const y = Math.max(0, Math.min(GUARD_H - 1, (point.y * GUARD_H) | 0));
      floodFillRGBA(pixels, GUARD_W, GUARD_H, x, y, hexToRgb(stroke.color));
      continue;
    }
    const [r, g, b] = hexToRgb(stroke.color);
    const rad = Math.max(0.7, (stroke.size * GUARD_W) / 2);
    const pts = stroke.points;
    if (pts.length === 1) {
      const point = pts[0];
      if (point) mark(point.x * GUARD_W, point.y * GUARD_H, r, g, b, stroke.eraser, rad);
      continue;
    }
    for (let i = 1; i < pts.length; i++) {
      const prev = pts[i - 1];
      const next = pts[i];
      if (!prev || !next) continue;
      strokeLine(prev.x * GUARD_W, prev.y * GUARD_H, next.x * GUARD_W, next.y * GUARD_H, r, g, b, stroke.eraser, rad);
    }
  }
}

function similar(i: number, j: number): boolean {
  const a = i * 4;
  const b = j * 4;
  const paperA = (pixels[a + 3] ?? 0) < PAPER_ALPHA;
  const paperB = (pixels[b + 3] ?? 0) < PAPER_ALPHA;
  if (paperA || paperB) return paperA && paperB;
  return (
    Math.abs((pixels[a] ?? 0) - (pixels[b] ?? 0)) +
      Math.abs((pixels[a + 1] ?? 0) - (pixels[b + 1] ?? 0)) +
      Math.abs((pixels[a + 2] ?? 0) - (pixels[b + 2] ?? 0)) <=
    REGION_TOL
  );
}

export function inkCoverage(): { painted: number; fat: number; colors: number } {
  const n = GUARD_W * GUARD_H;
  seen.fill(0);
  let painted = 0;
  let fat = 0;
  const colors = new Set<number>();
  for (let i = 0; i < n; i++) {
    if ((pixels[i * 4 + 3] ?? 0) >= PAPER_ALPHA) {
      painted += 1;
      colors.add(((pixels[i * 4] ?? 0) << 16) | ((pixels[i * 4 + 1] ?? 0) << 8) | (pixels[i * 4 + 2] ?? 0));
    }
    if (seen[i]) continue;
    let sp = 0;
    let size = 0;
    const isPaint = (pixels[i * 4 + 3] ?? 0) >= PAPER_ALPHA;
    stack[sp++] = i;
    seen[i] = 1;
    while (sp > 0) {
      const cur = stack[--sp] ?? 0;
      size += 1;
      const x = cur % GUARD_W;
      const y = (cur / GUARD_W) | 0;
      if (x > 0 && !seen[cur - 1] && similar(cur, cur - 1)) {
        seen[cur - 1] = 1;
        stack[sp++] = cur - 1;
      }
      if (x + 1 < GUARD_W && !seen[cur + 1] && similar(cur, cur + 1)) {
        seen[cur + 1] = 1;
        stack[sp++] = cur + 1;
      }
      if (y > 0 && !seen[cur - GUARD_W] && similar(cur, cur - GUARD_W)) {
        seen[cur - GUARD_W] = 1;
        stack[sp++] = cur - GUARD_W;
      }
      if (y + 1 < GUARD_H && !seen[cur + GUARD_W] && similar(cur, cur + GUARD_W)) {
        seen[cur + GUARD_W] = 1;
        stack[sp++] = cur + GUARD_W;
      }
    }
    if (isPaint && size >= FAT_AREA) fat += 1;
  }
  return { painted: painted / n, fat, colors: colors.size };
}

/** Rasterize player ink and measure coverage, chunky regions, and colors. */
export function measurePlayerInk(strokes: Stroke[]): { painted: number; fat: number; colors: number } {
  raster(strokes);
  return inkCoverage();
}

/**
 * True when player ink paints a photo-like half. A nearly full canvas with
 * two or more inks and many chunky regions catches 2- and 3-color traces.
 * A smaller copy is caught by a lower coverage floor and a higher region count.
 */
export function looksLikeRebuiltPhoto(strokes: Stroke[]): boolean {
  const stats = measurePlayerInk(strokes);
  if (stats.painted >= PHOTO_FULL_PAINT_MIN && stats.colors >= PHOTO_FULL_COLOR_MIN && stats.fat >= PHOTO_FULL_FAT_MIN) {
    return true;
  }
  return stats.painted >= PHOTO_COPY_PAINT_MIN && stats.colors >= PHOTO_COPY_COLOR_MIN && stats.fat >= PHOTO_COPY_FAT_MIN;
}
