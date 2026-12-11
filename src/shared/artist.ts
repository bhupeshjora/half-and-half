import { HALF_ASPECT, type Role, type Stroke } from "./types.js";

export type Pt = [number, number];

export type RawStroke = {
  color: string;
  /** Width as a fraction of the full square canvas width. */
  size: number;
  points: { x: number; y: number }[];
};

const INK = "#1A120B";

/**
 * Authoring space is a square. x and y both run 0–1.
 * The seam is x = 0.5. Each player only receives their half.
 * fitHalfToAspect then places that half on HALF_ASPECT (wider than 1:2)
 * without stretching, pinned to the seam.
 */
export class Artist {
  strokes: RawStroke[] = [];
  color = INK;
  size = 0.012;

  ink(color: string, size = 0.012): this {
    this.color = color;
    this.size = size;
    return this;
  }

  line(pts: Pt[]): void {
    if (pts.length < 2) return;
    this.strokes.push({
      color: this.color,
      size: this.size,
      points: pts.map(([x, y]) => ({ x, y })),
    });
  }

  shape(cx: number, cy: number, rx: number, ry: number): void {
    this.arc(cx, cy, rx, ry, 0, Math.PI * 2);
  }

  fillShape(cx: number, cy: number, rx: number, ry: number, color: string): void {
    this.fillOval(cx, cy, rx, ry, color);
  }

  arc(cx: number, cy: number, rx: number, ry: number, a0: number, a1: number): void {
    let end = a1;
    if (end < a0) end += Math.PI * 2;
    const steps = Math.max(12, Math.ceil((end - a0) * 16));
    const pts: Pt[] = [];
    for (let i = 0; i <= steps; i++) {
      const t = a0 + ((end - a0) * i) / steps;
      pts.push([cx + Math.cos(t) * rx, cy + Math.sin(t) * ry]);
    }
    this.line(pts);
  }

  box(x: number, y: number, w: number, h: number): void {
    this.line([
      [x, y],
      [x + w, y],
      [x + w, y + h],
      [x, y + h],
      [x, y],
    ]);
  }

  squiggle(x0: number, y0: number, x1: number, y1: number, amp = 0.012, waves = 3): void {
    const pts: Pt[] = [];
    const n = waves * 8;
    const vx = x1 - x0;
    const vy = y1 - y0;
    const len = Math.hypot(vx, vy) || 1;
    const nx = -vy / len;
    const ny = vx / len;
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const off = Math.sin(t * waves * Math.PI * 2) * amp;
      pts.push([x0 + (x1 - x0) * t + nx * off, y0 + (y1 - y0) * t + ny * off]);
    }
    this.line(pts);
  }

  private fillOval(cx: number, cy: number, rx: number, ry: number, color: string): void {
    const prevC = this.color;
    const prevS = this.size;
    this.ink(color, Math.max(0.012, Math.min(rx, ry) * 0.2));
    const gap = Math.max(0.02, ry * 0.14);
    for (let y = cy - ry; y <= cy + ry + 0.0001; y += gap) {
      const dy = ry === 0 ? 0 : (y - cy) / ry;
      const hx = rx * Math.sqrt(Math.max(0, 1 - dy * dy));
      if (hx < 0.004) continue;
      const pts: Pt[] = [];
      const n = 6;
      for (let i = 0; i <= n; i++) {
        const x = cx - hx * 0.9 + ((2 * hx * 0.9) * i) / n;
        const wob = Math.sin(i * 1.4 + y * 36) * gap * 0.1;
        pts.push([x, y + wob]);
      }
      this.line(pts);
    }
    this.ink(prevC, prevS);
  }
}

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

function resample(points: { x: number; y: number }[], spacing: number): { x: number; y: number }[] {
  if (points.length < 2) return points.slice();
  const out = [points[0]];
  let prev = points[0];
  let acc = 0;
  for (let i = 1; i < points.length; i++) {
    let p = points[i];
    let dx = p.x - prev.x;
    let dy = p.y - prev.y;
    let dist = Math.hypot(dx, dy);
    if (dist === 0) continue;
    while (acc + dist >= spacing) {
      const t = (spacing - acc) / dist;
      const nx = prev.x + dx * t;
      const ny = prev.y + dy * t;
      out.push({ x: nx, y: ny });
      prev = { x: nx, y: ny };
      dx = p.x - prev.x;
      dy = p.y - prev.y;
      dist = Math.hypot(dx * 2, dy);
      acc = 0;
    }
    acc += dist;
    prev = p;
  }
  const last = points[points.length - 1];
  const tail = out[out.length - 1];
  if (Math.hypot(tail.x - last.x, tail.y - last.y) > spacing * 0.35) out.push(last);
  return out;
}

export function wobbleStrokes(strokes: RawStroke[], rand: () => number): RawStroke[] {
  const ampY = 0.005 + rand() * 0.004;
  return strokes.map((stroke) => {
    const phase = rand() * Math.PI * 2;
    const sizeJitter = 0.92 + rand() * 0.16;
    const pts = resample(stroke.points, 0.018);
    const out = pts.map((p, i) => {
      const prev = pts[Math.max(0, i - 1)];
      const next = pts[Math.min(pts.length - 1, i + 1)];
      const vx = next.x - prev.x;
      const vy = next.y - prev.y;
      let nx = -vy;
      let ny = vx;
      const len = Math.hypot(nx, ny) || 1;
      nx /= len;
      ny /= len;
      const mag = Math.sin(i * 0.72 + phase) * ampY;
      return {
        x: clamp(p.x + nx * mag, -0.02, 1.02),
        y: clamp(p.y + ny * mag, -0.02, 1.02),
      };
    });
    return { color: stroke.color, size: stroke.size * sizeJitter, points: out };
  });
}

function crossing(x0: number, x1: number, minX: number, maxX: number): number | null {
  const lo = Math.min(x0, x1);
  const hi = Math.max(x0, x1);
  if (minX > lo && minX < hi) return minX;
  if (maxX > lo && maxX < hi) return maxX;
  return null;
}

export function clipToRole(strokes: RawStroke[], role: Role): Stroke[] {
  const minX = role === "left" ? 0 : 0.5;
  const maxX = role === "left" ? 0.5 : 1;
  const out: Stroke[] = [];
  let n = 0;
  const inside = (x: number) => x >= minX - 1e-4 && x <= maxX + 1e-4;

  const push = (color: string, size: number, pts: { x: number; y: number }[]) => {
    if (pts.length < 2) return;
    out.push({
      id: `b${role[0]}${n++}`,
      color,
      eraser: false,
      size: clamp(size * 2, 0.008, 0.14),
      points: pts.map((p) => ({
        x: clamp((p.x - minX) / 0.5, 0, 1),
        y: clamp(p.y, 0, 1),
      })),
    });
  };

  for (const stroke of strokes) {
    let current: { x: number; y: number }[] = [];
    const flush = () => {
      push(stroke.color, stroke.size, current);
      current = [];
    };
    for (let i = 0; i < stroke.points.length; i++) {
      const p = stroke.points[i];
      const inn = inside(p.x);
      if (i > 0) {
        const prev = stroke.points[i - 1];
        const prevIn = inside(prev.x);
        if (prevIn !== inn) {
          const boundary = crossing(prev.x, p.x, minX, maxX);
          if (boundary !== null && p.x !== prev.x) {
            const t = (boundary - prev.x) / (p.x - prev.x);
            const bp = { x: boundary, y: prev.y + (p.y - prev.y) * t };
            if (prevIn) {
              current.push(bp);
              flush();
            } else {
              flush();
              current = [bp];
            }
          }
        }
      }
      if (inn) current.push({ x: clamp(p.x, minX, maxX), y: p.y });
    }
    flush();
  }
  return out;
}

/** Native half of the square authoring canvas: width ÷ height = 1/2. */
const NATIVE_HALF_ASPECT = 1 / 2;

/**
 * Map square-authored half strokes onto HALF_ASPECT.
 * Equal pixel steps stay equal (no squash or stretch). Content stays flush
 * with the seam; the added width is blank paper on the outer edge.
 */
export function fitHalfToAspect(strokes: Stroke[], role: Role): Stroke[] {
  const scale = NATIVE_HALF_ASPECT / HALF_ASPECT;
  if (scale >= 0.999) return strokes;
  return strokes.map((stroke) => ({
    ...stroke,
    size: clamp(stroke.size * scale, 0.008, 0.14),
    points: stroke.points.map((point) => ({
      x: clamp(role === "left" ? 1 - (1 - point.x) * scale : point.x * scale, 0, 1),
      y: clamp(point.y, 0, 1),
    })),
  }));
}
