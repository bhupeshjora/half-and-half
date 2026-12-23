import { flagEmoji } from "../shared/countries";
import { HALF_ASPECT, type Stroke } from "../shared/types";
import { CONTRACT_FOOTER } from "./Support";
import { flagLabel, loadFlag } from "./flags";
import { paintStrokes } from "./strokes";

export const CARD_W = 1200;
export const CARD_H = 1280;

/** Stitched drawing: two halves at HALF_ASPECT, centered on the poster. */
export const FRAME_W = 1080;
export const FRAME_H = Math.round(FRAME_W / 2 / HALF_ASPECT);
export const FRAME_X = (CARD_W - FRAME_W) / 2;
export const FRAME_Y = 348;

export type CardData = {
  prompt: string;
  left: Stroke[];
  right: Stroke[];
  leftCountry: string;
  rightCountry: string;
  leftFlag: CanvasImageSource | null;
  rightFlag: CanvasImageSource | null;
  /** Baked into the downloaded PNG only. Absent when the slot is empty. */
  sponsor?: string;
  /** Baked into the downloaded PNG only, under the drawing. */
  contract?: boolean;
  /** Prompt text direction. The "Draw:" label stays left to right. */
  dir?: "ltr" | "rtl";
  /** Server-marked golden round. Changes the poster treatment only. */
  golden?: boolean;
  /** Secret Santa friend match. Adds a festive frame on the downloaded PNG. */
  secretSanta?: boolean;
};

const PAPER = "#F4EFE4";
const INK = "#1A120B";
const VERM = "#E23A2B";
const GOLD = "#C6A035";
const GOLD_DEEP = "#8A6A12";
const GOLD_WASH = "#F8EFC8";
const HOLLY = "#1F9D55";
const HOLLY_DEEP = "#146C38";
const WRAP_RED = "#C62828";
const WRAP_GREEN = "#1B7A3A";

export function paintCard(ctx: CanvasRenderingContext2D, data: CardData, gap: number): void {
  const device = ctx.getTransform().a || 1;
  ctx.save();
  ctx.fillStyle = data.golden ? GOLD_WASH : PAPER;
  ctx.fillRect(0, 0, CARD_W, CARD_H);

  if (data.secretSanta) {
    paintSantaWrap(ctx);
    ctx.fillStyle = PAPER;
    roundRect(ctx, 28, 28, CARD_W - 56, CARD_H - 56, 36);
    ctx.fill();
  }

  roundRect(ctx, 28, 28, CARD_W - 56, CARD_H - 56, 36);
  ctx.lineWidth = data.golden ? 10 : data.secretSanta ? 8 : 6;
  ctx.strokeStyle = data.golden ? GOLD : data.secretSanta ? HOLLY_DEEP : INK;
  ctx.stroke();
  if (data.golden) {
    roundRect(ctx, 42, 42, CARD_W - 84, CARD_H - 84, 28);
    ctx.lineWidth = 3;
    ctx.strokeStyle = INK;
    ctx.stroke();
  }
  if (data.secretSanta) paintSantaHolly(ctx);

  ctx.textBaseline = "top";
  ctx.textAlign = "left";
  ctx.fillStyle = data.golden ? GOLD_DEEP : data.secretSanta ? HOLLY_DEEP : VERM;
  ctx.font = "600 34px Outfit, sans-serif";
  ctx.fillText(data.secretSanta ? "Secret Santa:" : data.golden ? "Golden:" : "Draw:", 88, 92);

  ctx.fillStyle = INK;
  const promptMaxW = CARD_W - 176;
  const rtl = data.dir === "rtl";
  ctx.direction = rtl ? "rtl" : "ltr";
  ctx.textAlign = rtl ? "right" : "left";
  const promptX = rtl ? CARD_W - 88 : 88;
  let promptSize = 78;
  ctx.font = `700 ${promptSize}px Fraunces, Georgia, serif`;
  let lines = wrap(ctx, data.prompt, promptMaxW);
  while (lines.length > 2 && promptSize > 40) {
    promptSize -= 2;
    ctx.font = `700 ${promptSize}px Fraunces, Georgia, serif`;
    lines = wrap(ctx, data.prompt, promptMaxW);
  }
  lines.forEach((line, index) => {
    ctx.fillText(line, promptX, 148 + index * (promptSize + 6));
  });
  ctx.direction = "ltr";
  ctx.textAlign = "left";

  const frameX = FRAME_X;
  const frameY = FRAME_Y;
  const frameW = FRAME_W;
  const frameH = FRAME_H;
  const halfW = frameW / 2;

  ctx.save();
  roundRect(ctx, frameX, frameY, frameW, frameH, 28);
  ctx.clip();
  ctx.fillStyle = "#FFFEFB";
  ctx.fillRect(frameX, frameY, frameW, frameH);

  const leftBmp = renderHalf(data.left, halfW, frameH, device);
  const rightBmp = renderHalf(data.right, halfW, frameH, device);
  ctx.save();
  ctx.beginPath();
  ctx.rect(frameX, frameY, halfW, frameH);
  ctx.clip();
  ctx.drawImage(leftBmp, frameX - gap, frameY, halfW, frameH);
  ctx.restore();
  ctx.save();
  ctx.beginPath();
  ctx.rect(frameX + halfW, frameY, halfW, frameH);
  ctx.clip();
  ctx.drawImage(rightBmp, frameX + halfW + gap, frameY, halfW, frameH);
  ctx.restore();
  ctx.restore();

  ctx.lineWidth = data.golden ? 7 : data.secretSanta ? 6 : 5;
  ctx.strokeStyle = data.golden ? GOLD_DEEP : data.secretSanta ? HOLLY_DEEP : INK;
  roundRect(ctx, frameX, frameY, frameW, frameH, 28);
  ctx.stroke();

  drawFlagRow(ctx, data, data.contract ? 1096 : 1120);
  ctx.textBaseline = "alphabetic";
  if (data.contract) {
    ctx.textAlign = "center";
    ctx.fillStyle = INK;
    ctx.font = "600 26px Outfit, sans-serif";
    ctx.fillText(CONTRACT_FOOTER, CARD_W / 2, 1176);
  }
  ctx.font = "500 28px Outfit, sans-serif";
  ctx.fillStyle = "rgba(26, 18, 11, 0.48)";
  if (data.golden) {
    ctx.textAlign = "center";
    ctx.fillStyle = GOLD_DEEP;
    ctx.font = "600 22px Outfit, sans-serif";
    ctx.fillText("Post on X and tag @halfandhalfart · chance at $HALF", CARD_W / 2, 1228);
  } else if (data.secretSanta) {
    ctx.textAlign = "center";
    ctx.fillStyle = HOLLY_DEEP;
    ctx.font = "600 22px Outfit, sans-serif";
    ctx.fillText("Secret Santa · halfandhalf.art", CARD_W / 2, 1228);
  } else if (data.sponsor) {
    ctx.textAlign = "center";
    ctx.fillText(`halfandhalf.art · sponsored by ${data.sponsor}`, CARD_W / 2, 1228);
  } else {
    ctx.textAlign = "right";
    ctx.fillText("half & half", CARD_W - 88, 1228);
  }
  ctx.restore();
}

/** On-screen drawing only: the two halves, a dashed seam, and a thin frame. */
export function paintFrame(ctx: CanvasRenderingContext2D, data: CardData, gap: number): void {
  const device = ctx.getTransform().a || 1;
  const w = FRAME_W;
  const h = FRAME_H;
  const halfW = w / 2;
  ctx.save();
  ctx.fillStyle = "#FFFEFB";
  roundRect(ctx, 0, 0, w, h, 32);
  ctx.clip();
  ctx.fillRect(0, 0, w, h);
  const leftBmp = renderHalf(data.left, halfW, h, device);
  const rightBmp = renderHalf(data.right, halfW, h, device);
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, halfW, h);
  ctx.clip();
  ctx.drawImage(leftBmp, -gap, 0, halfW, h);
  ctx.restore();
  ctx.save();
  ctx.beginPath();
  ctx.rect(halfW, 0, halfW, h);
  ctx.clip();
  ctx.drawImage(rightBmp, halfW + gap, 0, halfW, h);
  ctx.restore();
  ctx.restore();
  ctx.save();
  ctx.strokeStyle = data.golden ? GOLD_DEEP : data.secretSanta ? HOLLY_DEEP : INK;
  ctx.setLineDash([12, 10]);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(halfW, 18);
  ctx.lineTo(halfW, h - 18);
  ctx.stroke();
  ctx.restore();
}

function paintSantaWrap(ctx: CanvasRenderingContext2D): void {
  ctx.save();
  ctx.fillStyle = "#F7E7C8";
  ctx.fillRect(0, 0, CARD_W, CARD_H);
  ctx.strokeStyle = WRAP_RED;
  ctx.lineWidth = 10;
  for (let x = -CARD_H; x < CARD_W + CARD_H; x += 28) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + CARD_H, CARD_H);
    ctx.stroke();
  }
  ctx.strokeStyle = WRAP_GREEN;
  ctx.lineWidth = 6;
  for (let x = -CARD_H + 14; x < CARD_W + CARD_H; x += 28) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + CARD_H, CARD_H);
    ctx.stroke();
  }
  ctx.restore();
}

function paintSantaHolly(ctx: CanvasRenderingContext2D): void {
  const spots: Array<[number, number, number]> = [
    [54, 54, 0],
    [CARD_W - 54, 54, Math.PI / 2],
    [CARD_W - 54, CARD_H - 54, Math.PI],
    [54, CARD_H - 54, -Math.PI / 2],
  ];
  for (const [x, y, rot] of spots) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.fillStyle = HOLLY;
    ctx.beginPath();
    ctx.ellipse(-10, 0, 12, 6, -0.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(10, 0, 12, 6, 0.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = VERM;
    ctx.beginPath();
    ctx.arc(-3, 4, 3.2, 0, Math.PI * 2);
    ctx.arc(4, 5, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function drawFlagRow(ctx: CanvasRenderingContext2D, data: CardData, y: number): void {
  ctx.save();
  ctx.textBaseline = "middle";
  ctx.font = "600 36px Outfit, sans-serif";
  ctx.fillStyle = INK;
  const flagW = 64;
  const flagH = 44;
  const leftLabel = "Left";
  const rightLabel = "Right";
  const dot = "·";
  const gap = 14;
  const leftW = ctx.measureText(leftLabel).width;
  const rightW = ctx.measureText(rightLabel).width;
  const dotW = ctx.measureText(dot).width;
  const total = leftW + gap + flagW + gap + dotW + gap + rightW + gap + flagW;
  let x = (CARD_W - total) / 2;
  ctx.textAlign = "left";
  ctx.fillText(leftLabel, x, y);
  x += leftW + gap;
  drawFlag(ctx, data.leftFlag, data.leftCountry, x, y - flagH / 2, flagW, flagH);
  x += flagW + gap;
  ctx.fillText(dot, x, y);
  x += dotW + gap;
  ctx.fillText(rightLabel, x, y);
  x += rightW + gap;
  drawFlag(ctx, data.rightFlag, data.rightCountry, x, y - flagH / 2, flagW, flagH);
  ctx.restore();
}

function drawFlag(
  ctx: CanvasRenderingContext2D,
  image: CanvasImageSource | null,
  code: string,
  x: number,
  y: number,
  w: number,
  h: number,
): void {
  ctx.save();
  roundRect(ctx, x, y, w, h, 4);
  ctx.clip();
  if (image) ctx.drawImage(image, x, y, w, h);
  else {
    ctx.fillStyle = "#fff";
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = INK;
    ctx.font = "600 18px Outfit, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(flagLabel(code), x + w / 2, y + h / 2);
  }
  ctx.restore();
  ctx.strokeStyle = "rgba(26,18,11,0.25)";
  ctx.lineWidth = 2;
  roundRect(ctx, x, y, w, h, 4);
  ctx.stroke();
}

function renderHalf(strokes: Stroke[], width: number, height: number, device: number): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  const dpr = Math.max(1, device);
  canvas.width = Math.max(1, Math.round(width * dpr));
  canvas.height = Math.max(1, Math.round(height * dpr));
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  paintStrokes(ctx, strokes, width, height);
  return canvas;
}

function wrap(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (ctx.measureText(next).width > maxWidth && current) {
      lines.push(current);
      current = word;
    } else {
      current = next;
    }
  }
  if (current) lines.push(current);
  return lines.length ? lines : [text];
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

export function xIntent(
  prompt: string,
  leftCountry: string,
  rightCountry: string,
  golden = false,
  secretSanta = false,
): string {
  const text = [
    secretSanta
      ? "Secret Santa. Two friends. One gift."
      : golden
        ? "Golden round. Two strangers. One drawing."
        : "Two strangers. One drawing. 25 seconds.",
    "",
    `${secretSanta ? "Secret Santa" : golden ? "Golden" : "Draw"}: ${prompt}`,
    `Left ${flagEmoji(leftCountry)}  ·  Right ${flagEmoji(rightCountry)}`,
    "",
    "We couldn't see each other's half.",
    ...(golden ? ["", "Tag @halfandhalfart for a chance at $HALF rewards."] : []),
    "",
    window.location.origin,
  ].join("\n");
  return `https://x.com/intent/post?text=${encodeURIComponent(text)}`;
}

async function renderCardBlob(data: {
  prompt: string;
  slug?: string;
  left: Stroke[];
  right: Stroke[];
  leftCountry: string;
  rightCountry: string;
  sponsor?: string;
  golden?: boolean;
  secretSanta?: boolean;
}): Promise<{ blob: Blob; name: string } | null> {
  await document.fonts.ready;
  await Promise.all([
    document.fonts.load("700 76px Fraunces"),
    document.fonts.load("600 34px Outfit"),
    document.fonts.load("500 28px Outfit"),
    document.fonts.load("600 26px Outfit"),
    document.fonts.load("600 22px Outfit"),
  ]);
  const [leftFlag, rightFlag] = await Promise.all([loadFlag(data.leftCountry), loadFlag(data.rightCountry)]);
  const scale = 2;
  const canvas = document.createElement("canvas");
  canvas.width = CARD_W * scale;
  canvas.height = CARD_H * scale;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  paintCard(ctx, { ...data, leftFlag, rightFlag, contract: true }, 0);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  if (!blob) return null;
  const slug = (data.slug || data.prompt)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  const prefix = data.secretSanta ? "half-and-half-secret-santa" : data.golden ? "half-and-half-golden" : "half-and-half";
  return { blob, name: `${prefix}-${slug || "card"}.png` };
}

export async function downloadCard(data: {
  prompt: string;
  slug?: string;
  left: Stroke[];
  right: Stroke[];
  leftCountry: string;
  rightCountry: string;
  sponsor?: string;
  golden?: boolean;
  secretSanta?: boolean;
}): Promise<void> {
  const rendered = await renderCardBlob(data);
  if (!rendered) return;
  const url = URL.createObjectURL(rendered.blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = rendered.name;
  link.click();
  URL.revokeObjectURL(url);
}

/** Small JPEG for the Hall of Fame. Audio and full-size cards stay on the device. */
export async function cardDataUrl(data: {
  prompt: string;
  left: Stroke[];
  right: Stroke[];
  leftCountry: string;
  rightCountry: string;
  golden?: boolean;
  secretSanta?: boolean;
}): Promise<string | null> {
  await document.fonts.ready.catch(() => undefined);
  const [leftFlag, rightFlag] = await Promise.all([loadFlag(data.leftCountry), loadFlag(data.rightCountry)]);
  const width = 480;
  const height = Math.round((CARD_H / CARD_W) * width);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.setTransform(width / CARD_W, 0, 0, height / CARD_H, 0, 0);
  paintCard(ctx, { ...data, leftFlag, rightFlag, contract: true }, 0);
  let url = canvas.toDataURL("image/jpeg", 0.62);
  if (url.length > 170_000) url = canvas.toDataURL("image/jpeg", 0.42);
  return url.length > 170_000 ? null : url;
}

export async function cardFile(data: {
  prompt: string;
  slug?: string;
  left: Stroke[];
  right: Stroke[];
  leftCountry: string;
  rightCountry: string;
  sponsor?: string;
  golden?: boolean;
  secretSanta?: boolean;
}): Promise<File | null> {
  const rendered = await renderCardBlob(data);
  if (!rendered) return null;
  return new File([rendered.blob], rendered.name, { type: "image/png" });
}
