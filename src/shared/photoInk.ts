import { floodFillRGBA } from "./fill.js";
import type { Stroke } from "./types.js";

/** Coarse grid: enough to keep a posterized photo's row changes, cheap enough for reveal. */
export const GUARD_W = 72;
export const GUARD_H = 90;
const PAPER_ALPHA = 28;
/**
 * A posterized photo, even a 2-color copy that does not fill the half,
 * paints a compact rectangle whose rows keep changing color. Line drawings
 * leave gaps, and a filled background with details changes color on fewer rows.
 */
export const PHOTO_PAINT_MIN = 0.1;
export const PHOTO_COLOR_MIN = 2;
export const PHOTO_BUSY_ROWS_MIN = 20;
export const PHOTO_BOX_FILL_MIN = 0.7;
const BUSY_ROW_RUNS = 6;

const pixels = new Uint8ClampedArray(GUARD_W * GUARD_H * 4);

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

function cellKey(index: number): number {
  if ((pixels[index * 4 + 3] ?? 0) < PAPER_ALPHA) return -1;
  return ((pixels[index * 4] ?? 0) << 16) | ((pixels[index * 4 + 1] ?? 0) << 8) | (pixels[index * 4 + 2] ?? 0);
}

export function inkCoverage(): { painted: number; colors: number; busyRows: number; boxFill: number } {
  let painted = 0;
  let busyRows = 0;
  let minX = GUARD_W;
  let minY = GUARD_H;
  let maxX = -1;
  let maxY = -1;
  const colors = new Set<number>();
  for (let y = 0; y < GUARD_H; y++) {
    let runs = 0;
    let prev = -2;
    for (let x = 0; x < GUARD_W; x++) {
      const key = cellKey(y * GUARD_W + x);
      if (key >= 0) {
        painted += 1;
        colors.add(key);
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
      if (key !== prev) {
        runs += 1;
        prev = key;
      }
    }
    if (runs >= BUSY_ROW_RUNS) busyRows += 1;
  }
  const box = maxX >= minX ? (maxX - minX + 1) * (maxY - minY + 1) : 1;
  return { painted: painted / (GUARD_W * GUARD_H), colors: colors.size, busyRows, boxFill: painted / box };
}

/** Rasterize player ink and measure coverage, row complexity, and colors. */
export function measurePlayerInk(strokes: Stroke[]): { painted: number; colors: number; busyRows: number; boxFill: number } {
  raster(strokes);
  return inkCoverage();
}

/**
 * True when player ink paints a compact, row-busy picture. This catches
 * posterized photos across color counts and sizes, including copies that
 * do not fill the half.
 */
export function looksLikeRebuiltPhoto(strokes: Stroke[]): boolean {
  const stats = measurePlayerInk(strokes);
  return (
    stats.colors >= PHOTO_COLOR_MIN &&
    stats.painted >= PHOTO_PAINT_MIN &&
    stats.busyRows >= PHOTO_BUSY_ROWS_MIN &&
    stats.boxFill >= PHOTO_BOX_FILL_MIN
  );
}
