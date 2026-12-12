import { FILL_H, FILL_W, floodFillRGBA } from "../shared/fill";
import type { Stroke } from "../shared/types";

let buffer: HTMLCanvasElement | null = null;

function hexToRgb(color: string): [number, number, number] {
  const n = Number.parseInt(color.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function drawingBuffer(): CanvasRenderingContext2D | null {
  if (typeof document === "undefined") return null;
  if (!buffer) buffer = document.createElement("canvas");
  if (buffer.width !== FILL_W || buffer.height !== FILL_H) {
    buffer.width = FILL_W;
    buffer.height = FILL_H;
  }
  return buffer.getContext("2d", { willReadFrequently: true });
}

/** Paints strokes and fills. Returns false when the last op was a fill that changed nothing. */
export function paintStrokes(
  ctx: CanvasRenderingContext2D,
  strokes: Stroke[],
  width: number,
  height: number,
): boolean {
  const bctx = drawingBuffer();
  if (!bctx || !buffer || width === 0 || height === 0) return true;
  bctx.setTransform(1, 0, 0, 1, 0, 0);
  bctx.clearRect(0, 0, FILL_W, FILL_H);
  let lastFillChanged = true;
  for (const stroke of strokes) {
    if (stroke.kind === "fill") lastFillChanged = applyFill(bctx, stroke);
    else {
      drawStroke(bctx, stroke, FILL_W, FILL_H);
      lastFillChanged = true;
    }
  }
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(buffer, 0, 0, width, height);
  return lastFillChanged;
}

function applyFill(ctx: CanvasRenderingContext2D, stroke: Stroke): boolean {
  const point = stroke.points[0];
  if (!point) return false;
  const x = Math.max(0, Math.min(FILL_W - 1, Math.floor(point.x * FILL_W)));
  const y = Math.max(0, Math.min(FILL_H - 1, Math.floor(point.y * FILL_H)));
  const image = ctx.getImageData(0, 0, FILL_W, FILL_H);
  const changed = floodFillRGBA(image.data, FILL_W, FILL_H, x, y, hexToRgb(stroke.color));
  if (changed) ctx.putImageData(image, 0, 0);
  return changed;
}

function drawStroke(ctx: CanvasRenderingContext2D, stroke: Stroke, width: number, height: number): void {
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.lineWidth = Math.max(1.25, stroke.size * width);
  if (stroke.eraser) {
    ctx.globalCompositeOperation = "destination-out";
    ctx.strokeStyle = "#000";
    ctx.fillStyle = "#000";
  } else {
    ctx.globalCompositeOperation = "source-over";
    ctx.strokeStyle = stroke.color;
    ctx.fillStyle = stroke.color;
  }
  trace(ctx, stroke.points, width, height);
  ctx.restore();
}

function trace(
  ctx: CanvasRenderingContext2D,
  points: Stroke["points"],
  width: number,
  height: number,
): void {
  if (points.length === 0) return;
  const pts = points.map((point) => ({ x: point.x * width, y: point.y * height }));
  if (pts.length === 1) {
    ctx.beginPath();
    ctx.arc(pts[0].x, pts[0].y, Math.max(0.8, ctx.lineWidth / 2), 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  if (pts.length === 2) {
    ctx.lineTo(pts[1].x, pts[1].y);
    ctx.stroke();
    return;
  }
  for (let i = 1; i < pts.length - 1; i++) {
    const mx = (pts[i].x + pts[i + 1].x) / 2;
    const my = (pts[i].y + pts[i + 1].y) / 2;
    ctx.quadraticCurveTo(pts[i].x, pts[i].y, mx, my);
  }
  const last = pts[pts.length - 1];
  ctx.lineTo(last.x, last.y);
  ctx.stroke();
}
