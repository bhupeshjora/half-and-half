import { HALF_ASPECT } from "./types.js";

/** Fixed grid so a fill looks the same on every screen and DPR. 4:5, same as a half. */
export const FILL_W = 360;
export const FILL_H = Math.round(FILL_W / HALF_ASPECT);

const PAPER_ALPHA = 28;
const COLOR_TOL = 42;

let seenBuf: Uint8Array | null = null;
let stackBuf: Int32Array | null = null;

function scratch(n: number): { seen: Uint8Array; stack: Int32Array } {
  if (!seenBuf || seenBuf.length < n || !stackBuf) {
    seenBuf = new Uint8Array(n);
    stackBuf = new Int32Array(n * 2);
  } else {
    seenBuf.fill(0, 0, n);
  }
  return { seen: seenBuf, stack: stackBuf };
}

/**
 * Scanline flood fill. Returns false when the seed is already the fill color.
 * Paper (transparent or nearly clear) also absorbs the anti-aliased fringe
 * so outlines don't keep a white halo.
 */
export function floodFillRGBA(
  data: Uint8ClampedArray,
  w: number,
  h: number,
  x: number,
  y: number,
  fill: readonly [number, number, number],
): boolean {
  if (x < 0 || y < 0 || x >= w || y >= h) return false;
  const start = (y * w + x) * 4;
  const tr = data[start] ?? 0;
  const tg = data[start + 1] ?? 0;
  const tb = data[start + 2] ?? 0;
  const ta = data[start + 3] ?? 0;
  const fr = fill[0];
  const fg = fill[1];
  const fb = fill[2];
  if (ta > 240 && Math.abs(tr - fr) < 8 && Math.abs(tg - fg) < 8 && Math.abs(tb - fb) < 8) return false;

  const paper = ta <= PAPER_ALPHA;
  const match = (px: number, py: number): boolean => {
    if (px < 0 || py < 0 || px >= w || py >= h) return false;
    const o = (py * w + px) * 4;
    const a = data[o + 3] ?? 0;
    if (paper) return a <= PAPER_ALPHA;
    if (a < 200) return false;
    return (
      Math.abs((data[o] ?? 0) - tr) <= COLOR_TOL &&
      Math.abs((data[o + 1] ?? 0) - tg) <= COLOR_TOL &&
      Math.abs((data[o + 2] ?? 0) - tb) <= COLOR_TOL
    );
  };

  const n = w * h;
  const { seen, stack } = scratch(n);
  let sp = 0;
  stack[sp++] = x;
  stack[sp++] = y;
  let painted = 0;

  while (sp > 0) {
    const sy = stack[--sp] ?? 0;
    const sx = stack[--sp] ?? 0;
    let left = sx;
    while (left > 0 && match(left - 1, sy)) left--;
    let spanUp = false;
    let spanDown = false;
    for (let i = left; i < w && match(i, sy); i++) {
      const p = sy * w + i;
      if (seen[p]) break;
      seen[p] = 1;
      const o = p * 4;
      data[o] = fr;
      data[o + 1] = fg;
      data[o + 2] = fb;
      data[o + 3] = 255;
      painted++;
      if (sy > 0) {
        if (!spanUp && match(i, sy - 1) && !seen[(sy - 1) * w + i]) {
          stack[sp++] = i;
          stack[sp++] = sy - 1;
          spanUp = true;
        } else if (spanUp && !match(i, sy - 1)) {
          spanUp = false;
        }
      }
      if (sy < h - 1) {
        if (!spanDown && match(i, sy + 1) && !seen[(sy + 1) * w + i]) {
          stack[sp++] = i;
          stack[sp++] = sy + 1;
          spanDown = true;
        } else if (spanDown && !match(i, sy + 1)) {
          spanDown = false;
        }
      }
    }
  }

  if (painted === 0) return false;
  if (paper) blendFringe(data, seen, w, h, fr, fg, fb);
  return true;
}

function blendFringe(
  data: Uint8ClampedArray,
  seen: Uint8Array,
  w: number,
  h: number,
  fr: number,
  fg: number,
  fb: number,
): void {
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const p = y * w + x;
      if (seen[p]) continue;
      const o = p * 4;
      const a = data[o + 3] ?? 0;
      if (a < 8 || a > 246) continue;
      let touch = false;
      if (x > 0 && seen[p - 1]) touch = true;
      else if (x + 1 < w && seen[p + 1]) touch = true;
      else if (y > 0 && seen[p - w]) touch = true;
      else if (y + 1 < h && seen[p + w]) touch = true;
      if (!touch) continue;
      const keep = a / 255;
      data[o] = Math.round((data[o] ?? 0) * keep + fr * (1 - keep));
      data[o + 1] = Math.round((data[o + 1] ?? 0) * keep + fg * (1 - keep));
      data[o + 2] = Math.round((data[o + 2] ?? 0) * keep + fb * (1 - keep));
      data[o + 3] = 255;
    }
  }
}
