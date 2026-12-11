import { Artist, type Pt } from "./artist.js";

const INK = "#1A120B";
const RED = "#E23A2B";
const ORANGE = "#F08A12";
const YELLOW = "#F0C000";
const GREEN = "#1F9D55";
const BLUE = "#2457E6";
const PINK = "#FF4F8B";
const PURPLE = "#7A3FF2";
const BROWN = "#8A5430";
const SKIN = "#F0C3A0";
const DARK = "#241C16";
const WHITE = "#FFFCFA";
const PIKA = "#F6C700";

function fillRect(a: Artist, x: number, y: number, w: number, h: number, color: string): void {
  a.ink(color, Math.max(0.014, h * 0.11));
  const gap = Math.max(0.018, h * 0.09);
  for (let yy = y + gap * 0.35; yy < y + h - 0.004; yy += gap) {
    a.line([
      [x + 0.008, yy],
      [x + w - 0.008, yy],
    ]);
  }
}

function ground(a: Artist, y = 0.88): void {
  a.ink(INK, 0.008);
  a.line([
    [0.08, y],
    [0.92, y],
  ]);
}

type PortraitOpts = {
  skin?: string;
  hair?: "long" | "short" | "bald" | "spiky" | "bob" | "curly" | "hood" | "none";
  hairColor?: string;
  ears?: "human" | "round" | "pointy" | "ogre" | "none";
  eyes?: "normal" | "big" | "sleepy" | "angry" | "wink" | "dot";
  mouth?: "smile" | "flat" | "open" | "frown" | "smirk" | "teeth";
  brows?: "soft" | "thick" | "angry" | "none";
  blush?: boolean;
  shoulders?: boolean;
  shirt?: string;
  extra?: (a: Artist) => void;
};

function portrait(a: Artist, o: PortraitOpts = {}): void {
  const skin = o.skin ?? SKIN;
  const hair = o.hairColor ?? DARK;

  if (o.hair === "long") {
    a.fillShape(0.5, 0.52, 0.32, 0.4, hair);
  }

  if (o.ears === "ogre") {
    a.ink(INK, 0.012);
    a.line([
      [0.34, 0.32],
      [0.2, 0.12],
      [0.36, 0.38],
    ]);
    a.line([
      [0.66, 0.32],
      [0.8, 0.12],
      [0.64, 0.38],
    ]);
  } else if (o.ears === "pointy") {
    a.ink(INK, 0.011);
    a.line([
      [0.34, 0.34],
      [0.26, 0.14],
      [0.38, 0.38],
    ]);
    a.line([
      [0.66, 0.34],
      [0.74, 0.14],
      [0.62, 0.38],
    ]);
  } else if (o.ears === "round") {
    a.ink(INK, 0.011);
    a.shape(0.28, 0.44, 0.06, 0.07);
    a.shape(0.72, 0.44, 0.06, 0.07);
  } else if (o.ears !== "none") {
    a.ink(INK, 0.01);
    a.shape(0.28, 0.46, 0.035, 0.05);
    a.shape(0.72, 0.46, 0.035, 0.05);
  }

  a.fillShape(0.5, 0.44, 0.22, 0.24, skin);
  a.ink(INK, 0.013);
  a.shape(0.5, 0.44, 0.22, 0.24);

  const eye = (x: number, wink = false) => {
    if (wink) {
      a.ink(INK, 0.01);
      a.line([
        [x - 0.04, 0.43],
        [x, 0.415],
        [x + 0.04, 0.43],
      ]);
      return;
    }
    if (o.eyes === "dot") {
      a.fillShape(x, 0.43, 0.018, 0.022, INK);
      return;
    }
    const big = o.eyes === "big";
    const rx = big ? 0.045 : 0.034;
    const ry = big ? 0.05 : 0.038;
    a.fillShape(x, 0.43, rx, ry, WHITE);
    a.ink(INK, 0.01);
    a.shape(x, 0.43, rx, ry);
    a.fillShape(x + 0.008, 0.438, big ? 0.018 : 0.014, big ? 0.02 : 0.016, INK);
    if (o.eyes === "sleepy") {
      a.ink(INK, 0.01);
      a.line([
        [x - rx, 0.41],
        [x + rx, 0.425],
      ]);
    }
    if (o.eyes === "angry") {
      a.ink(INK, 0.011);
      a.line([
        [x - rx - 0.01, 0.39],
        [x + rx, 0.41],
      ]);
    }
  };
  eye(0.41, o.eyes === "wink");
  eye(0.59, false);

  a.ink(INK, 0.011);
  if (o.brows === "angry") {
    a.line([
      [0.36, 0.36],
      [0.46, 0.39],
    ]);
    a.line([
      [0.64, 0.36],
      [0.54, 0.39],
    ]);
  } else if (o.brows === "thick") {
    a.line([
      [0.35, 0.365],
      [0.47, 0.355],
    ]);
    a.line([
      [0.35, 0.38],
      [0.47, 0.37],
    ]);
    a.line([
      [0.53, 0.355],
      [0.65, 0.365],
    ]);
    a.line([
      [0.53, 0.37],
      [0.65, 0.38],
    ]);
  } else if (o.brows !== "none") {
    a.line([
      [0.36, 0.37],
      [0.46, 0.36],
    ]);
    a.line([
      [0.54, 0.36],
      [0.64, 0.37],
    ]);
  }

  a.ink(INK, 0.009);
  a.line([
    [0.5, 0.45],
    [0.5, 0.52],
    [0.53, 0.53],
  ]);

  a.ink(INK, 0.011);
  if (o.mouth === "frown") a.arc(0.5, 0.58, 0.07, 0.04, Math.PI, Math.PI * 2);
  else if (o.mouth === "flat")
    a.line([
      [0.43, 0.57],
      [0.57, 0.57],
    ]);
  else if (o.mouth === "open") {
    a.fillShape(0.5, 0.58, 0.055, 0.04, "#4A2C28");
    a.ink(INK, 0.01);
    a.shape(0.5, 0.58, 0.055, 0.04);
  } else if (o.mouth === "teeth") {
    a.line([
      [0.42, 0.55],
      [0.58, 0.55],
    ]);
    a.line([
      [0.42, 0.59],
      [0.58, 0.59],
    ]);
    for (let x = 0.45; x < 0.58; x += 0.03) {
      a.line([
        [x, 0.55],
        [x, 0.59],
      ]);
    }
  } else if (o.mouth === "smirk") {
    a.line([
      [0.44, 0.57],
      [0.5, 0.565],
      [0.58, 0.54],
    ]);
  } else a.arc(0.5, 0.55, 0.07, 0.045, 0.2, Math.PI - 0.2);

  if (o.blush) {
    a.ink(PINK, 0.009);
    a.line([
      [0.33, 0.51],
      [0.38, 0.505],
    ]);
    a.line([
      [0.33, 0.525],
      [0.38, 0.52],
    ]);
    a.line([
      [0.62, 0.505],
      [0.67, 0.51],
    ]);
    a.line([
      [0.62, 0.52],
      [0.67, 0.525],
    ]);
  }

  if (o.shoulders !== false) {
    if (o.shirt) a.fillShape(0.5, 0.86, 0.34, 0.16, o.shirt);
    a.ink(INK, 0.012);
    a.arc(0.5, 0.96, 0.34, 0.18, Math.PI, Math.PI * 2);
    a.line([
      [0.18, 0.84],
      [0.16, 0.98],
    ]);
    a.line([
      [0.82, 0.84],
      [0.84, 0.98],
    ]);
  }

  a.ink(hair, 0.013);
  if (o.hair === "short") {
    a.arc(0.5, 0.42, 0.23, 0.24, Math.PI * 1.02, Math.PI * 1.98);
    a.line([
      [0.3, 0.36],
      [0.27, 0.5],
    ]);
    a.line([
      [0.7, 0.36],
      [0.73, 0.5],
    ]);
  } else if (o.hair === "bob") {
    a.arc(0.5, 0.46, 0.26, 0.28, Math.PI * 0.85, Math.PI * 2.15);
    a.line([
      [0.26, 0.4],
      [0.22, 0.68],
    ]);
    a.line([
      [0.74, 0.4],
      [0.78, 0.68],
    ]);
  } else if (o.hair === "spiky") {
    for (let i = 0; i < 7; i++) {
      const x = 0.3 + i * 0.065;
      a.line([
        [x, 0.28],
        [x + (i % 2 ? 0.02 : -0.015), 0.1],
        [x + 0.03, 0.26],
      ]);
    }
  } else if (o.hair === "curly") {
    for (let i = 0; i < 8; i++) a.shape(0.28 + i * 0.06, 0.24, 0.035, 0.035);
  } else if (o.hair === "hood") {
    a.ink(DARK, 0.014);
    a.arc(0.5, 0.48, 0.3, 0.32, Math.PI, Math.PI * 2);
    a.line([
      [0.22, 0.48],
      [0.16, 0.82],
    ]);
    a.line([
      [0.78, 0.48],
      [0.84, 0.82],
    ]);
  } else if (o.hair === "long") {
    a.arc(0.5, 0.38, 0.24, 0.18, Math.PI, Math.PI * 2);
    a.line([
      [0.2, 0.4],
      [0.16, 0.78],
    ]);
    a.line([
      [0.8, 0.4],
      [0.84, 0.78],
    ]);
  }

  o.extra?.(a);
}

type BeastOpts = {
  fill?: string;
  body?: [number, number, number, number];
  head?: [number, number, number, number];
  legs?: number[];
  tail?: Pt[] | false;
  ears?: "pointy" | "floppy" | "horn" | "none";
  mane?: boolean;
  snout?: boolean;
  hat?: boolean;
  sunglasses?: boolean;
  tutu?: boolean;
  extra?: (a: Artist) => void;
};

function beast(a: Artist, o: BeastOpts = {}): void {
  const [bx, by, brx, bry] = o.body ?? [0.46, 0.56, 0.18, 0.12];
  const [hx, hy, hrx, hry] = o.head ?? [0.76, 0.4, 0.09, 0.08];
  if (o.fill) {
    a.fillShape(bx, by, brx, bry, o.fill);
    a.fillShape(hx, hy, hrx, hry, o.fill);
  }
  a.ink(INK, 0.013);
  if (o.tail !== false) {
    if (Array.isArray(o.tail)) a.line(o.tail);
    else
      a.line([
        [bx - brx, by - 0.02],
        [bx - brx - 0.1, by - 0.1],
        [bx - brx - 0.12, by + 0.02],
      ]);
  }
  a.shape(bx, by, brx, bry);
  a.line([
    [bx + brx * 0.55, by - bry * 0.3],
    [hx - hrx * 0.4, hy + hry * 0.5],
  ]);
  a.line([
    [bx + brx * 0.7, by + bry * 0.35],
    [hx - hrx * 0.2, hy + hry],
  ]);
  a.shape(hx, hy, hrx, hry);
  a.fillShape(hx + hrx * 0.25, hy - hry * 0.1, 0.012, 0.014, INK);
  if (o.snout !== false) {
    a.line([
      [hx + hrx * 0.7, hy + hry * 0.1],
      [hx + hrx + 0.05, hy + hry * 0.35],
    ]);
  }
  if (o.ears === "floppy") {
    a.line([
      [hx - hrx * 0.2, hy - hry],
      [hx - hrx - 0.04, hy + 0.02],
    ]);
    a.line([
      [hx + hrx * 0.2, hy - hry],
      [hx + 0.01, hy - hry - 0.06],
    ]);
  } else if (o.ears === "horn") {
    a.line([
      [hx - 0.01, hy - hry],
      [hx, hy - hry - 0.09],
    ]);
    a.line([
      [hx + 0.03, hy - hry],
      [hx + 0.05, hy - hry - 0.07],
    ]);
  } else if (o.ears !== "none") {
    a.line([
      [hx - 0.02, hy - hry],
      [hx, hy - hry - 0.07],
      [hx + 0.03, hy - hry],
    ]);
  }
  const legs = o.legs ?? [bx - brx * 0.55, bx - brx * 0.1, bx + brx * 0.35, bx + brx * 0.75];
  for (const x of legs) {
    a.line([
      [x, by + bry * 0.8],
      [x + 0.01, 0.86],
    ]);
  }
  if (o.mane) {
    for (let i = 0; i < 4; i++) {
      const x = bx + brx * 0.4 + i * 0.03;
      a.line([
        [x, by - bry],
        [x - 0.03, by - bry - 0.07],
      ]);
    }
  }
  if (o.hat) {
    a.line([
      [hx - hrx, hy - hry * 0.15],
      [hx + hrx + 0.02, hy - hry * 0.15],
    ]);
    a.line([
      [hx - hrx * 0.45, hy - hry * 0.15],
      [hx - hrx * 0.35, hy - hry - 0.09],
      [hx + hrx * 0.5, hy - hry - 0.09],
      [hx + hrx * 0.6, hy - hry * 0.15],
    ]);
  }
  if (o.sunglasses) {
    a.line([
      [hx - hrx * 0.4, hy],
      [hx + hrx * 0.9, hy],
    ]);
    a.shape(hx, hy + 0.015, 0.028, 0.02);
    a.shape(hx + hrx * 0.55, hy + 0.015, 0.028, 0.02);
  }
  if (o.tutu) {
    a.ink(PINK, 0.012);
    a.arc(bx, by + bry * 0.15, brx * 0.85, 0.05, 0.15, Math.PI - 0.15);
  }
  o.extra?.(a);
}

function heart(a: Artist, cx: number, cy: number, s: number): void {
  const pts: Pt[] = [];
  for (let i = 0; i <= 42; i++) {
    const t = (i / 42) * Math.PI * 2;
    const x = 16 * Math.sin(t) ** 3;
    const y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
    pts.push([cx + (x / 18) * s, cy - (y / 18) * s]);
  }
  a.line(pts);
}

function pikachu(a: Artist): void {
  a.fillShape(0.36, 0.22, 0.045, 0.12, PIKA);
  a.fillShape(0.64, 0.22, 0.045, 0.12, PIKA);
  a.fillShape(0.36, 0.14, 0.028, 0.05, DARK);
  a.fillShape(0.64, 0.14, 0.028, 0.05, DARK);
  a.ink(INK, 0.012);
  a.shape(0.36, 0.22, 0.045, 0.12);
  a.shape(0.64, 0.22, 0.045, 0.12);
  a.fillShape(0.5, 0.52, 0.24, 0.22, PIKA);
  a.ink(INK, 0.013);
  a.shape(0.5, 0.52, 0.24, 0.22);
  a.fillShape(0.42, 0.5, 0.02, 0.028, INK);
  a.fillShape(0.58, 0.5, 0.02, 0.028, INK);
  a.fillShape(0.34, 0.58, 0.035, 0.025, RED);
  a.fillShape(0.66, 0.58, 0.035, 0.025, RED);
  a.ink(INK, 0.01);
  a.fillShape(0.5, 0.56, 0.01, 0.008, INK);
  a.line([
    [0.46, 0.62],
    [0.5, 0.65],
    [0.54, 0.62],
  ]);
}

function spongebob(a: Artist): void {
  fillRect(a, 0.3, 0.22, 0.4, 0.42, PIKA);
  a.ink(INK, 0.013);
  a.box(0.3, 0.22, 0.4, 0.42);
  a.fillShape(0.42, 0.36, 0.055, 0.06, WHITE);
  a.fillShape(0.58, 0.36, 0.055, 0.06, WHITE);
  a.ink(INK, 0.01);
  a.shape(0.42, 0.36, 0.055, 0.06);
  a.shape(0.58, 0.36, 0.055, 0.06);
  a.fillShape(0.43, 0.37, 0.02, 0.024, BLUE);
  a.fillShape(0.59, 0.37, 0.02, 0.024, BLUE);
  a.ink(INK, 0.009);
  a.line([
    [0.39, 0.3],
    [0.38, 0.26],
  ]);
  a.line([
    [0.42, 0.29],
    [0.42, 0.25],
  ]);
  a.line([
    [0.58, 0.29],
    [0.58, 0.25],
  ]);
  a.line([
    [0.61, 0.3],
    [0.62, 0.26],
  ]);
  a.arc(0.5, 0.48, 0.08, 0.05, 0.25, Math.PI - 0.25);
  a.line([
    [0.46, 0.52],
    [0.46, 0.58],
    [0.5, 0.58],
    [0.5, 0.52],
  ]);
  a.line([
    [0.5, 0.52],
    [0.5, 0.58],
    [0.54, 0.58],
    [0.54, 0.52],
  ]);
  fillRect(a, 0.3, 0.6, 0.4, 0.1, BROWN);
  a.ink(INK, 0.011);
  a.box(0.3, 0.6, 0.4, 0.1);
  a.fillShape(0.5, 0.66, 0.03, 0.035, RED);
  a.line([
    [0.4, 0.7],
    [0.4, 0.86],
  ]);
  a.line([
    [0.6, 0.7],
    [0.6, 0.86],
  ]);
  a.line([
    [0.34, 0.86],
    [0.46, 0.86],
  ]);
  a.line([
    [0.54, 0.86],
    [0.66, 0.86],
  ]);
}

function spider(a: Artist): void {
  a.fillShape(0.5, 0.46, 0.07, 0.08, DARK);
  a.fillShape(0.5, 0.6, 0.09, 0.1, DARK);
  a.ink(INK, 0.012);
  a.shape(0.5, 0.46, 0.07, 0.08);
  a.shape(0.5, 0.6, 0.09, 0.1);
  const legs: Pt[][] = [
    [
      [0.44, 0.44],
      [0.28, 0.3],
      [0.12, 0.34],
    ],
    [
      [0.43, 0.5],
      [0.24, 0.5],
      [0.1, 0.58],
    ],
    [
      [0.44, 0.56],
      [0.26, 0.66],
      [0.12, 0.78],
    ],
    [
      [0.46, 0.62],
      [0.3, 0.78],
      [0.18, 0.9],
    ],
    [
      [0.56, 0.44],
      [0.72, 0.3],
      [0.88, 0.34],
    ],
    [
      [0.57, 0.5],
      [0.76, 0.5],
      [0.9, 0.58],
    ],
    [
      [0.56, 0.56],
      [0.74, 0.66],
      [0.88, 0.78],
    ],
    [
      [0.54, 0.62],
      [0.7, 0.78],
      [0.82, 0.9],
    ],
  ];
  for (const leg of legs) a.line(leg);
  a.fillShape(0.47, 0.45, 0.012, 0.014, RED);
  a.fillShape(0.53, 0.45, 0.012, 0.014, RED);
}

function trex(a: Artist): void {
  a.fillShape(0.4, 0.5, 0.16, 0.12, "#6FAF4A");
  a.fillShape(0.72, 0.36, 0.11, 0.08, "#6FAF4A");
  a.ink(INK, 0.013);
  a.line([
    [0.08, 0.58],
    [0.18, 0.48],
    [0.26, 0.5],
  ]);
  a.shape(0.4, 0.5, 0.16, 0.12);
  a.line([
    [0.54, 0.44],
    [0.64, 0.36],
  ]);
  a.shape(0.72, 0.36, 0.11, 0.08);
  a.line([
    [0.64, 0.4],
    [0.84, 0.42],
    [0.66, 0.44],
  ]);
  a.line([
    [0.74, 0.4],
    [0.75, 0.44],
  ]);
  a.line([
    [0.78, 0.405],
    [0.79, 0.445],
  ]);
  a.fillShape(0.78, 0.34, 0.012, 0.014, INK);
  a.line([
    [0.56, 0.48],
    [0.64, 0.44],
    [0.62, 0.5],
  ]);
  a.line([
    [0.32, 0.6],
    [0.3, 0.76],
  ]);
  a.line([
    [0.58, 0.58],
    [0.62, 0.76],
  ]);
  a.ink(BROWN, 0.014);
  a.line([
    [0.16, 0.8],
    [0.84, 0.8],
  ]);
  a.ink(INK, 0.011);
  a.shape(0.28, 0.86, 0.03, 0.03);
  a.shape(0.72, 0.86, 0.03, 0.03);
}

function duckKnife(a: Artist): void {
  a.fillShape(0.4, 0.55, 0.14, 0.1, YELLOW);
  a.fillShape(0.68, 0.4, 0.07, 0.06, YELLOW);
  a.ink(INK, 0.012);
  a.shape(0.4, 0.55, 0.14, 0.1);
  a.line([
    [0.52, 0.5],
    [0.62, 0.42],
  ]);
  a.shape(0.68, 0.4, 0.07, 0.06);
  a.ink(ORANGE, 0.013);
  a.line([
    [0.74, 0.39],
    [0.88, 0.4],
    [0.74, 0.43],
  ]);
  a.ink(INK, 0.01);
  a.fillShape(0.7, 0.38, 0.01, 0.012, INK);
  a.ink(BROWN, 0.016);
  a.line([
    [0.22, 0.66],
    [0.48, 0.5],
  ]);
  a.ink("#C5CAD1", 0.016);
  a.line([
    [0.48, 0.5],
    [0.72, 0.28],
  ]);
  a.ink(INK, 0.008);
  a.line([
    [0.5, 0.52],
    [0.68, 0.34],
  ]);
  a.ink(ORANGE, 0.012);
  a.line([
    [0.32, 0.64],
    [0.3, 0.78],
    [0.24, 0.8],
    [0.36, 0.8],
  ]);
  a.line([
    [0.55, 0.62],
    [0.6, 0.78],
    [0.54, 0.8],
    [0.66, 0.8],
  ]);
}

function batman(a: Artist): void {
  a.fillShape(0.5, 0.7, 0.36, 0.28, DARK);
  a.ink(INK, 0.012);
  a.line([
    [0.18, 0.52],
    [0.08, 0.94],
  ]);
  a.line([
    [0.82, 0.52],
    [0.92, 0.94],
  ]);
  a.fillShape(0.5, 0.4, 0.2, 0.22, "#14110F");
  a.ink(INK, 0.012);
  a.shape(0.5, 0.4, 0.2, 0.22);
  a.line([
    [0.38, 0.24],
    [0.34, 0.08],
    [0.44, 0.22],
  ]);
  a.line([
    [0.62, 0.24],
    [0.66, 0.08],
    [0.56, 0.22],
  ]);
  a.fillShape(0.42, 0.4, 0.055, 0.028, WHITE);
  a.fillShape(0.58, 0.4, 0.055, 0.028, WHITE);
  a.ink(INK, 0.01);
  a.line([
    [0.46, 0.5],
    [0.5, 0.54],
    [0.54, 0.5],
  ]);
}

function demon(a: Artist): void {
  a.fillShape(0.5, 0.48, 0.26, 0.28, "#2A1630");
  a.ink(PURPLE, 0.014);
  a.line([
    [0.32, 0.28],
    [0.18, 0.06],
    [0.36, 0.24],
  ]);
  a.line([
    [0.68, 0.28],
    [0.82, 0.06],
    [0.64, 0.24],
  ]);
  for (let i = 0; i < 6; i++) {
    const x = 0.28 + i * 0.09;
    a.line([
      [x, 0.26],
      [x + 0.02, 0.12],
      [x + 0.05, 0.26],
    ]);
  }
  a.ink(INK, 0.013);
  a.shape(0.5, 0.48, 0.26, 0.28);
  a.fillShape(0.4, 0.46, 0.05, 0.04, YELLOW);
  a.fillShape(0.6, 0.46, 0.05, 0.04, YELLOW);
  a.fillShape(0.4, 0.46, 0.02, 0.028, INK);
  a.fillShape(0.6, 0.46, 0.02, 0.028, INK);
  a.ink(INK, 0.012);
  a.line([
    [0.36, 0.62],
    [0.64, 0.62],
  ]);
  a.line([
    [0.36, 0.67],
    [0.64, 0.67],
  ]);
  for (let x = 0.4; x < 0.64; x += 0.04) {
    a.line([
      [x, 0.62],
      [x, 0.67],
    ]);
  }
  a.line([
    [0.2, 0.78],
    [0.36, 0.74],
  ]);
  a.line([
    [0.8, 0.78],
    [0.64, 0.74],
  ]);
}

function onion(a: Artist): void {
  a.fillShape(0.5, 0.52, 0.2, 0.24, "#F3E2A0");
  a.ink("#C4A15A", 0.01);
  a.arc(0.5, 0.52, 0.14, 0.2, 0.4, Math.PI - 0.4);
  a.arc(0.5, 0.52, 0.08, 0.16, 0.5, Math.PI - 0.5);
  a.ink(INK, 0.012);
  a.shape(0.5, 0.52, 0.2, 0.24);
  a.line([
    [0.46, 0.3],
    [0.42, 0.16],
  ]);
  a.line([
    [0.54, 0.3],
    [0.58, 0.16],
  ]);
  a.ink(GREEN, 0.012);
  a.line([
    [0.48, 0.3],
    [0.36, 0.12],
  ]);
  a.line([
    [0.52, 0.3],
    [0.66, 0.14],
  ]);
  a.fillShape(0.42, 0.48, 0.03, 0.034, WHITE);
  a.fillShape(0.58, 0.48, 0.03, 0.034, WHITE);
  a.ink(INK, 0.01);
  a.shape(0.42, 0.48, 0.03, 0.034);
  a.shape(0.58, 0.48, 0.03, 0.034);
  a.arc(0.5, 0.6, 0.05, 0.03, Math.PI, Math.PI * 2);
  a.ink(BLUE, 0.01);
  a.line([
    [0.4, 0.52],
    [0.36, 0.7],
  ]);
  a.line([
    [0.6, 0.52],
    [0.66, 0.72],
  ]);
}

function moon(a: Artist): void {
  a.fillShape(0.5, 0.48, 0.28, 0.28, "#F6E7A8");
  a.ink(INK, 0.013);
  a.shape(0.5, 0.48, 0.28, 0.28);
  a.fillShape(0.4, 0.44, 0.04, 0.05, INK);
  a.fillShape(0.6, 0.44, 0.04, 0.05, INK);
  a.arc(0.5, 0.54, 0.1, 0.07, 0.2, Math.PI - 0.2);
  a.ink("#E7D48A", 0.01);
  a.shape(0.22, 0.22, 0.015, 0.015);
  a.shape(0.8, 0.2, 0.012, 0.012);
  a.shape(0.16, 0.7, 0.01, 0.01);
  a.shape(0.84, 0.72, 0.014, 0.014);
}

function robot(a: Artist, dance = false): void {
  a.fillShape(0.5, 0.28, 0.16, 0.14, "#D5D8DE");
  a.ink(INK, 0.013);
  a.shape(0.5, 0.28, 0.16, 0.14);
  a.line([
    [0.5, 0.14],
    [0.5, 0.06],
  ]);
  a.shape(0.5, 0.05, 0.02, 0.02);
  a.fillShape(0.43, 0.28, 0.035, 0.03, BLUE);
  a.fillShape(0.57, 0.28, 0.035, 0.03, BLUE);
  a.line([
    [0.44, 0.36],
    [0.56, 0.36],
  ]);
  a.fillShape(0.5, 0.56, 0.16, 0.16, dance ? PINK : "#C5CAD3");
  a.ink(INK, 0.013);
  a.box(0.34, 0.42, 0.32, 0.28);
  if (dance) {
    a.line([
      [0.34, 0.48],
      [0.16, 0.28],
    ]);
    a.line([
      [0.66, 0.5],
      [0.86, 0.32],
    ]);
    a.line([
      [0.42, 0.7],
      [0.3, 0.9],
    ]);
    a.line([
      [0.58, 0.7],
      [0.72, 0.9],
    ]);
  } else {
    a.line([
      [0.34, 0.5],
      [0.16, 0.62],
    ]);
    a.line([
      [0.66, 0.5],
      [0.84, 0.62],
    ]);
    a.line([
      [0.42, 0.7],
      [0.4, 0.9],
    ]);
    a.line([
      [0.58, 0.7],
      [0.6, 0.9],
    ]);
    a.arc(0.5, 0.34, 0.04, 0.02, Math.PI * 0.1, Math.PI * 0.9);
  }
}

function penguin(a: Artist): void {
  a.fillShape(0.5, 0.55, 0.18, 0.26, DARK);
  a.fillShape(0.5, 0.58, 0.1, 0.16, WHITE);
  a.ink(INK, 0.013);
  a.shape(0.5, 0.55, 0.18, 0.26);
  a.shape(0.5, 0.36, 0.1, 0.1);
  a.fillShape(0.46, 0.35, 0.018, 0.02, WHITE);
  a.fillShape(0.54, 0.35, 0.018, 0.02, WHITE);
  a.ink(ORANGE, 0.012);
  a.line([
    [0.48, 0.38],
    [0.52, 0.4],
    [0.48, 0.42],
  ]);
  a.ink(INK, 0.011);
  a.line([
    [0.38, 0.34],
    [0.5, 0.3],
    [0.62, 0.34],
  ]);
  a.shape(0.44, 0.33, 0.03, 0.02);
  a.shape(0.56, 0.33, 0.03, 0.02);
  a.line([
    [0.34, 0.52],
    [0.2, 0.6],
  ]);
  a.line([
    [0.66, 0.52],
    [0.8, 0.6],
  ]);
  a.ink(ORANGE, 0.012);
  a.line([
    [0.44, 0.8],
    [0.38, 0.9],
    [0.48, 0.9],
  ]);
  a.line([
    [0.56, 0.8],
    [0.52, 0.9],
    [0.64, 0.9],
  ]);
}

function guitar(a: Artist): void {
  a.ink(BROWN, 0.016);
  a.line([
    [0.62, 0.58],
    [0.78, 0.16],
  ]);
  a.fillShape(0.42, 0.62, 0.16, 0.18, ORANGE);
  a.fillShape(0.55, 0.5, 0.08, 0.07, ORANGE);
  a.ink(INK, 0.012);
  a.shape(0.42, 0.62, 0.16, 0.18);
  a.shape(0.55, 0.5, 0.08, 0.07);
  a.shape(0.4, 0.64, 0.04, 0.04);
  a.line([
    [0.74, 0.22],
    [0.84, 0.18],
  ]);
  a.ink(RED, 0.012);
  a.squiggle(0.3, 0.4, 0.36, 0.2, 0.02, 3);
  a.squiggle(0.55, 0.36, 0.62, 0.14, 0.018, 3);
  a.ink(YELLOW, 0.01);
  a.line([
    [0.28, 0.48],
    [0.24, 0.28],
  ]);
  a.line([
    [0.66, 0.42],
    [0.7, 0.22],
  ]);
}

function house(a: Artist): void {
  fillRect(a, 0.24, 0.46, 0.52, 0.36, "#F4D7B5");
  a.ink(INK, 0.013);
  a.box(0.24, 0.46, 0.52, 0.36);
  a.line([
    [0.16, 0.48],
    [0.5, 0.22],
    [0.84, 0.48],
  ]);
  a.line([
    [0.46, 0.82],
    [0.46, 0.64],
    [0.56, 0.64],
    [0.56, 0.82],
  ]);
  a.box(0.3, 0.54, 0.1, 0.1);
  a.box(0.6, 0.54, 0.1, 0.1);
  a.line([
    [0.35, 0.54],
    [0.35, 0.64],
  ]);
  a.line([
    [0.65, 0.54],
    [0.65, 0.64],
  ]);
  a.ink(ORANGE, 0.012);
  a.line([
    [0.3, 0.44],
    [0.26, 0.28],
    [0.34, 0.34],
    [0.3, 0.18],
  ]);
  a.ink(RED, 0.012);
  a.line([
    [0.68, 0.42],
    [0.74, 0.26],
    [0.64, 0.24],
  ]);
  a.ink(YELLOW, 0.011);
  a.line([
    [0.48, 0.28],
    [0.5, 0.14],
    [0.56, 0.26],
  ]);
  ground(a, 0.84);
}

function astronaut(a: Artist): void {
  a.fillShape(0.5, 0.32, 0.16, 0.16, "#E8EEF2");
  a.ink(INK, 0.012);
  a.shape(0.5, 0.32, 0.16, 0.16);
  a.shape(0.5, 0.32, 0.1, 0.1);
  a.fillShape(0.46, 0.31, 0.015, 0.018, INK);
  a.fillShape(0.54, 0.31, 0.015, 0.018, INK);
  a.fillShape(0.5, 0.58, 0.16, 0.18, WHITE);
  a.ink(INK, 0.012);
  a.shape(0.5, 0.58, 0.16, 0.18);
  a.box(0.44, 0.5, 0.12, 0.08);
  a.ink(ORANGE, 0.01);
  a.squiggle(0.58, 0.36, 0.82, 0.42, 0.012, 4);
  a.ink(YELLOW, 0.012);
  a.line([
    [0.2, 0.48],
    [0.36, 0.52],
  ]);
  a.shape(0.18, 0.46, 0.04, 0.035);
  a.line([
    [0.4, 0.76],
    [0.36, 0.92],
  ]);
  a.line([
    [0.6, 0.76],
    [0.66, 0.92],
  ]);
}

function bananaPhone(a: Artist): void {
  a.ink(YELLOW, 0.02);
  a.arc(0.5, 0.5, 0.22, 0.28, 0.6, Math.PI * 2 - 0.4);
  a.ink(INK, 0.012);
  a.arc(0.5, 0.5, 0.22, 0.28, 0.55, Math.PI * 2 - 0.35);
  a.line([
    [0.38, 0.28],
    [0.34, 0.18],
  ]);
  a.line([
    [0.66, 0.7],
    [0.74, 0.78],
  ]);
  a.box(0.4, 0.4, 0.08, 0.06);
  a.box(0.52, 0.46, 0.08, 0.06);
  a.fillShape(0.44, 0.56, 0.012, 0.012, INK);
  a.fillShape(0.56, 0.6, 0.012, 0.012, INK);
  a.line([
    [0.18, 0.42],
    [0.3, 0.38],
  ]);
  a.line([
    [0.78, 0.62],
    [0.9, 0.66],
  ]);
}

function bicycle(a: Artist): void {
  a.ink(INK, 0.012);
  a.shape(0.28, 0.7, 0.12, 0.12);
  a.shape(0.74, 0.7, 0.12, 0.12);
  a.line([
    [0.28, 0.7],
    [0.42, 0.48],
    [0.62, 0.48],
    [0.74, 0.7],
  ]);
  a.line([
    [0.42, 0.48],
    [0.46, 0.7],
    [0.6, 0.7],
    [0.5, 0.48],
  ]);
  a.line([
    [0.28, 0.58],
    [0.22, 0.42],
  ]);
  a.line([
    [0.74, 0.58],
    [0.8, 0.46],
  ]);
  a.line([
    [0.18, 0.42],
    [0.28, 0.42],
  ]);
  a.line([
    [0.74, 0.46],
    [0.88, 0.46],
  ]);
  a.line([
    [0.36, 0.56],
    [0.4, 0.56],
  ]);
  a.line([
    [0.58, 0.52],
    [0.66, 0.52],
  ]);
  ground(a, 0.84);
}

function ghost(a: Artist): void {
  a.fillShape(0.5, 0.42, 0.2, 0.18, "#F7F4EE");
  a.ink(INK, 0.013);
  a.arc(0.5, 0.46, 0.2, 0.22, Math.PI, Math.PI * 2);
  a.line([
    [0.3, 0.46],
    [0.3, 0.72],
    [0.38, 0.64],
    [0.46, 0.76],
    [0.54, 0.64],
    [0.62, 0.76],
    [0.7, 0.66],
    [0.7, 0.46],
  ]);
  a.fillShape(0.42, 0.42, 0.03, 0.04, INK);
  a.fillShape(0.58, 0.42, 0.03, 0.04, INK);
  a.arc(0.5, 0.52, 0.04, 0.02, 0.2, Math.PI - 0.2);
  a.ink(PINK, 0.009);
  a.line([
    [0.34, 0.5],
    [0.38, 0.5],
  ]);
  a.line([
    [0.62, 0.5],
    [0.66, 0.5],
  ]);
}

function pizza(a: Artist): void {
  a.fillShape(0.5, 0.48, 0.2, 0.22, "#F0B429");
  a.ink(INK, 0.013);
  a.line([
    [0.5, 0.22],
    [0.28, 0.7],
    [0.72, 0.7],
    [0.5, 0.22],
  ]);
  a.ink(RED, 0.01);
  a.shape(0.42, 0.5, 0.03, 0.03);
  a.shape(0.58, 0.48, 0.03, 0.03);
  a.shape(0.48, 0.6, 0.025, 0.025);
  a.shape(0.6, 0.58, 0.022, 0.022);
  a.ink(INK, 0.012);
  a.line([
    [0.4, 0.7],
    [0.36, 0.88],
  ]);
  a.line([
    [0.6, 0.7],
    [0.66, 0.88],
  ]);
  a.line([
    [0.34, 0.88],
    [0.42, 0.9],
  ]);
  a.line([
    [0.62, 0.88],
    [0.72, 0.9],
  ]);
}

function shark(a: Artist): void {
  a.fillShape(0.48, 0.48, 0.28, 0.1, "#7E8B99");
  a.ink(INK, 0.012);
  a.line([
    [0.18, 0.48],
    [0.28, 0.4],
    [0.7, 0.4],
    [0.86, 0.48],
    [0.7, 0.56],
    [0.28, 0.56],
    [0.18, 0.48],
  ]);
  a.line([
    [0.34, 0.4],
    [0.4, 0.26],
    [0.48, 0.4],
  ]);
  a.fillShape(0.7, 0.46, 0.012, 0.014, INK);
  a.line([
    [0.78, 0.48],
    [0.92, 0.44],
    [0.8, 0.5],
  ]);
  a.ink(BLUE, 0.012);
  a.line([
    [0.4, 0.56],
    [0.36, 0.74],
    [0.5, 0.74],
    [0.48, 0.56],
  ]);
  a.line([
    [0.52, 0.58],
    [0.62, 0.74],
  ]);
  a.ink(RED, 0.009);
  a.line([
    [0.46, 0.66],
    [0.5, 0.66],
  ]);
}

function cactus(a: Artist): void {
  a.fillShape(0.32, 0.55, 0.08, 0.28, GREEN);
  a.ink(INK, 0.012);
  a.shape(0.32, 0.55, 0.08, 0.28);
  a.line([
    [0.32, 0.4],
    [0.18, 0.36],
    [0.18, 0.5],
  ]);
  a.line([
    [0.32, 0.48],
    [0.46, 0.42],
    [0.48, 0.52],
  ]);
  portrait(a, {
    skin: SKIN,
    hair: "short",
    shoulders: true,
    shirt: BLUE,
    mouth: "smile",
    extra: (p) => {
      p.ink(INK, 0.012);
      p.line([
        [0.34, 0.7],
        [0.46, 0.5],
      ]);
    },
  });
}

function cup(a: Artist): void {
  fillRect(a, 0.32, 0.38, 0.36, 0.32, "#F7F1E8");
  a.ink(INK, 0.013);
  a.line([
    [0.32, 0.38],
    [0.3, 0.7],
    [0.7, 0.7],
    [0.68, 0.38],
  ]);
  a.arc(0.5, 0.38, 0.18, 0.06, 0, Math.PI);
  a.arc(0.7, 0.52, 0.08, 0.08, -1, 1);
  a.fillShape(0.42, 0.5, 0.03, 0.034, INK);
  a.fillShape(0.58, 0.5, 0.03, 0.034, INK);
  a.arc(0.5, 0.58, 0.05, 0.03, 0.2, Math.PI - 0.2);
  a.ink(BROWN, 0.012);
  a.arc(0.5, 0.4, 0.1, 0.035, Math.PI, Math.PI * 2);
  a.squiggle(0.4, 0.28, 0.36, 0.16, 0.01, 2);
  a.squiggle(0.6, 0.28, 0.66, 0.14, 0.01, 2);
}

function crown(a: Artist): void {
  a.ink(YELLOW, 0.016);
  a.line([
    [0.22, 0.62],
    [0.22, 0.38],
    [0.34, 0.5],
    [0.5, 0.28],
    [0.66, 0.5],
    [0.78, 0.38],
    [0.78, 0.62],
    [0.22, 0.62],
  ]);
  a.fillShape(0.34, 0.48, 0.02, 0.02, RED);
  a.fillShape(0.5, 0.42, 0.022, 0.022, BLUE);
  a.fillShape(0.66, 0.48, 0.02, 0.02, GREEN);
  a.ink(PURPLE, 0.01);
  a.squiggle(0.3, 0.7, 0.7, 0.78, 0.015, 3);
  a.line([
    [0.18, 0.8],
    [0.28, 0.7],
  ]);
  a.line([
    [0.82, 0.8],
    [0.72, 0.7],
  ]);
}

function snail(a: Artist): void {
  a.ink(INK, 0.012);
  a.shape(0.42, 0.5, 0.16, 0.16);
  a.shape(0.42, 0.5, 0.08, 0.08);
  a.arc(0.42, 0.5, 0.04, 0.04, 0.4, Math.PI * 2);
  a.fillShape(0.66, 0.48, 0.08, 0.07, "#C4A574");
  a.ink(INK, 0.012);
  a.shape(0.66, 0.48, 0.08, 0.07);
  a.line([
    [0.56, 0.52],
    [0.58, 0.62],
    [0.74, 0.6],
  ]);
  a.fillShape(0.68, 0.46, 0.012, 0.014, INK);
  a.line([
    [0.62, 0.42],
    [0.6, 0.32],
  ]);
  a.line([
    [0.7, 0.42],
    [0.74, 0.3],
  ]);
  a.line([
    [0.28, 0.66],
    [0.86, 0.7],
  ]);
  a.line([
    [0.7, 0.66],
    [0.9, 0.62],
  ]);
}

function rocket(a: Artist): void {
  a.fillShape(0.5, 0.42, 0.1, 0.28, WHITE);
  a.ink(INK, 0.013);
  a.line([
    [0.4, 0.55],
    [0.4, 0.28],
    [0.5, 0.1],
    [0.6, 0.28],
    [0.6, 0.55],
  ]);
  a.fillShape(0.5, 0.34, 0.04, 0.05, BLUE);
  a.ink(RED, 0.012);
  a.line([
    [0.4, 0.48],
    [0.28, 0.66],
    [0.42, 0.58],
  ]);
  a.line([
    [0.6, 0.48],
    [0.72, 0.66],
    [0.58, 0.58],
  ]);
  a.ink(ORANGE, 0.014);
  a.line([
    [0.46, 0.58],
    [0.5, 0.78],
    [0.54, 0.58],
  ]);
  a.ink(YELLOW, 0.012);
  a.line([
    [0.48, 0.6],
    [0.5, 0.7],
    [0.52, 0.6],
  ]);
  a.shape(0.18, 0.24, 0.012, 0.012);
  a.shape(0.84, 0.3, 0.01, 0.01);
}

function fish(a: Artist): void {
  a.fillShape(0.48, 0.48, 0.2, 0.12, ORANGE);
  a.ink(INK, 0.012);
  a.shape(0.48, 0.48, 0.2, 0.12);
  a.line([
    [0.28, 0.48],
    [0.14, 0.34],
    [0.16, 0.48],
    [0.14, 0.62],
    [0.28, 0.48],
  ]);
  a.fillShape(0.6, 0.46, 0.015, 0.018, INK);
  a.line([
    [0.66, 0.48],
    [0.78, 0.42],
  ]);
  a.arc(0.5, 0.55, 0.08, 0.03, 0.2, Math.PI - 0.2);
  a.ink(BLUE, 0.01);
  for (let i = 0; i < 3; i++) a.shape(0.4 + i * 0.06, 0.42, 0.012, 0.016);
  a.line([
    [0.2, 0.78],
    [0.8, 0.82],
  ]);
  a.line([
    [0.7, 0.7],
    [0.78, 0.78],
  ]);
}

function snowman(a: Artist): void {
  a.fillShape(0.5, 0.68, 0.18, 0.16, "#F4F7FA");
  a.fillShape(0.5, 0.44, 0.13, 0.13, "#F4F7FA");
  a.ink(INK, 0.012);
  a.shape(0.5, 0.68, 0.18, 0.16);
  a.shape(0.5, 0.44, 0.13, 0.13);
  a.fillShape(0.45, 0.42, 0.015, 0.018, INK);
  a.fillShape(0.55, 0.42, 0.015, 0.018, INK);
  a.line([
    [0.46, 0.5],
    [0.5, 0.52],
    [0.56, 0.49],
  ]);
  a.ink(ORANGE, 0.011);
  a.line([
    [0.5, 0.45],
    [0.6, 0.47],
  ]);
  a.ink(INK, 0.01);
  a.fillShape(0.5, 0.6, 0.012, 0.012, INK);
  a.fillShape(0.5, 0.68, 0.012, 0.012, INK);
  a.fillShape(0.5, 0.76, 0.012, 0.012, INK);
  a.line([
    [0.32, 0.6],
    [0.16, 0.7],
  ]);
  a.line([
    [0.68, 0.6],
    [0.84, 0.74],
  ]);
  a.ink(BLUE, 0.012);
  a.line([
    [0.38, 0.7],
    [0.36, 0.9],
  ]);
  a.line([
    [0.62, 0.72],
    [0.66, 0.92],
  ]);
}

function frog(a: Artist): void {
  a.fillShape(0.5, 0.55, 0.2, 0.14, "#6FBF4A");
  a.ink(INK, 0.012);
  a.shape(0.5, 0.55, 0.2, 0.14);
  a.fillShape(0.36, 0.4, 0.07, 0.07, "#6FBF4A");
  a.fillShape(0.64, 0.4, 0.07, 0.07, "#6FBF4A");
  a.ink(INK, 0.011);
  a.shape(0.36, 0.4, 0.07, 0.07);
  a.shape(0.64, 0.4, 0.07, 0.07);
  a.fillShape(0.36, 0.4, 0.03, 0.03, WHITE);
  a.fillShape(0.64, 0.4, 0.03, 0.03, WHITE);
  a.fillShape(0.365, 0.4, 0.014, 0.016, INK);
  a.fillShape(0.645, 0.4, 0.014, 0.016, INK);
  a.arc(0.5, 0.58, 0.08, 0.04, 0.15, Math.PI - 0.15);
  a.ink(GREEN, 0.014);
  a.shape(0.5, 0.78, 0.28, 0.06);
  a.line([
    [0.32, 0.68],
    [0.24, 0.8],
  ]);
  a.line([
    [0.68, 0.68],
    [0.78, 0.8],
  ]);
}

function octopus(a: Artist): void {
  a.fillShape(0.5, 0.36, 0.18, 0.16, PURPLE);
  a.ink(INK, 0.012);
  a.shape(0.5, 0.36, 0.18, 0.16);
  a.fillShape(0.44, 0.34, 0.03, 0.034, WHITE);
  a.fillShape(0.56, 0.34, 0.03, 0.034, WHITE);
  a.fillShape(0.445, 0.345, 0.014, 0.016, INK);
  a.fillShape(0.565, 0.345, 0.014, 0.016, INK);
  a.arc(0.5, 0.42, 0.05, 0.03, 0.2, Math.PI - 0.2);
  a.ink("#6C4BD6", 0.014);
  a.squiggle(0.38, 0.5, 0.18, 0.86, 0.03, 3);
  a.squiggle(0.46, 0.5, 0.4, 0.9, 0.025, 3);
  a.squiggle(0.54, 0.5, 0.62, 0.9, 0.025, 3);
  a.squiggle(0.62, 0.5, 0.82, 0.86, 0.03, 3);
  fillRect(a, 0.34, 0.4, 0.32, 0.12, "#F2C14E");
  a.ink(INK, 0.01);
  a.line([
    [0.34, 0.4],
    [0.66, 0.4],
    [0.66, 0.52],
    [0.34, 0.52],
    [0.34, 0.4],
  ]);
}

function castle(a: Artist): void {
  a.ink(INK, 0.012);
  a.box(0.28, 0.4, 0.44, 0.42);
  a.line([
    [0.28, 0.4],
    [0.28, 0.3],
    [0.36, 0.3],
    [0.36, 0.4],
  ]);
  a.line([
    [0.64, 0.4],
    [0.64, 0.28],
    [0.74, 0.28],
    [0.74, 0.4],
  ]);
  a.line([
    [0.46, 0.4],
    [0.46, 0.22],
    [0.56, 0.18],
    [0.56, 0.4],
  ]);
  a.line([
    [0.44, 0.82],
    [0.44, 0.64],
    [0.56, 0.64],
    [0.56, 0.82],
  ]);
  a.box(0.32, 0.5, 0.08, 0.08);
  a.box(0.6, 0.5, 0.08, 0.08);
  a.ink(RED, 0.01);
  a.line([
    [0.56, 0.18],
    [0.56, 0.1],
  ]);
  a.line([
    [0.56, 0.12],
    [0.66, 0.12],
    [0.66, 0.16],
    [0.56, 0.16],
  ]);
  ground(a, 0.84);
}

function donut(a: Artist): void {
  a.fillShape(0.5, 0.5, 0.28, 0.22, "#E7A15A");
  a.ink(PINK, 0.02);
  a.arc(0.5, 0.48, 0.28, 0.2, Math.PI * 0.05, Math.PI * 0.95);
  a.ink(INK, 0.012);
  a.shape(0.5, 0.5, 0.28, 0.22);
  a.shape(0.5, 0.5, 0.1, 0.08);
  const sprinkles: Array<[number, number, string]> = [
    [0.36, 0.4, RED],
    [0.62, 0.38, BLUE],
    [0.42, 0.34, GREEN],
    [0.58, 0.46, YELLOW],
    [0.32, 0.5, PURPLE],
    [0.68, 0.48, ORANGE],
  ];
  for (const [x, y, color] of sprinkles) {
    a.ink(color, 0.012);
    a.line([
      [x - 0.015, y],
      [x + 0.015, y + 0.01],
    ]);
  }
}

function wizard(a: Artist): void {
  portrait(a, {
    skin: SKIN,
    hair: "bald",
    ears: "human",
    brows: "thick",
    mouth: "open",
    shirt: PURPLE,
    extra: (p) => {
      p.ink(BLUE, 0.014);
      p.line([
        [0.3, 0.2],
        [0.5, 0.02],
        [0.7, 0.2],
      ]);
      p.line([
        [0.28, 0.2],
        [0.72, 0.2],
      ]);
      p.ink(BROWN, 0.012);
      p.line([
        [0.78, 0.7],
        [0.9, 0.4],
      ]);
      p.ink(YELLOW, 0.012);
      p.shape(0.16, 0.36, 0.03, 0.03);
      p.line([
        [0.22, 0.4],
        [0.3, 0.48],
      ]);
      p.line([
        [0.84, 0.36],
        [0.74, 0.42],
      ]);
    },
  });
}

function whale(a: Artist): void {
  a.fillShape(0.48, 0.55, 0.28, 0.16, "#5B7C99");
  a.ink(INK, 0.013);
  a.shape(0.48, 0.55, 0.28, 0.16);
  a.line([
    [0.2, 0.5],
    [0.1, 0.38],
    [0.12, 0.55],
    [0.1, 0.68],
    [0.2, 0.58],
  ]);
  a.fillShape(0.66, 0.5, 0.016, 0.02, WHITE);
  a.fillShape(0.665, 0.505, 0.008, 0.01, INK);
  a.line([
    [0.4, 0.4],
    [0.48, 0.28],
    [0.56, 0.42],
  ]);
  a.ink("#7FA0B8", 0.012);
  a.line([
    [0.3, 0.62],
    [0.18, 0.78],
  ]);
  a.line([
    [0.62, 0.66],
    [0.78, 0.8],
  ]);
  a.ink(BLUE, 0.009);
  a.squiggle(0.1, 0.32, 0.9, 0.28, 0.012, 3);
}

function chicken(a: Artist): void {
  a.fillShape(0.48, 0.48, 0.14, 0.12, WHITE);
  a.fillShape(0.66, 0.38, 0.07, 0.06, WHITE);
  a.ink(INK, 0.012);
  a.shape(0.48, 0.48, 0.14, 0.12);
  a.shape(0.66, 0.38, 0.07, 0.06);
  a.ink(RED, 0.011);
  a.line([
    [0.64, 0.32],
    [0.66, 0.26],
    [0.7, 0.32],
  ]);
  a.line([
    [0.62, 0.44],
    [0.7, 0.46],
  ]);
  a.ink(ORANGE, 0.012);
  a.line([
    [0.72, 0.38],
    [0.84, 0.4],
    [0.72, 0.42],
  ]);
  a.fillShape(0.68, 0.36, 0.01, 0.012, INK);
  a.ink(INK, 0.012);
  a.shape(0.48, 0.78, 0.1, 0.1);
  a.line([
    [0.48, 0.68],
    [0.48, 0.6],
  ]);
  a.line([
    [0.4, 0.84],
    [0.36, 0.92],
  ]);
  a.line([
    [0.56, 0.84],
    [0.62, 0.92],
  ]);
  a.line([
    [0.3, 0.5],
    [0.18, 0.46],
  ]);
  a.line([
    [0.2, 0.7],
    [0.36, 0.58],
  ]);
}

function sword(a: Artist): void {
  a.ink("#C5CAD1", 0.018);
  a.line([
    [0.42, 0.18],
    [0.58, 0.18],
    [0.52, 0.62],
    [0.48, 0.62],
    [0.42, 0.18],
  ]);
  a.ink(YELLOW, 0.016);
  a.line([
    [0.28, 0.62],
    [0.72, 0.62],
  ]);
  a.ink(BROWN, 0.014);
  a.line([
    [0.47, 0.64],
    [0.53, 0.64],
    [0.53, 0.78],
    [0.47, 0.78],
    [0.47, 0.64],
  ]);
  a.ink("#9AA3AD", 0.012);
  a.shape(0.5, 0.8, 0.03, 0.02);
  a.ink("#8D97A3", 0.012);
  a.arc(0.5, 0.92, 0.22, 0.1, Math.PI, Math.PI * 2);
  a.line([
    [0.28, 0.92],
    [0.22, 0.98],
  ]);
  a.line([
    [0.72, 0.92],
    [0.8, 0.98],
  ]);
  a.ink(YELLOW, 0.01);
  a.line([
    [0.2, 0.3],
    [0.26, 0.34],
  ]);
  a.line([
    [0.8, 0.36],
    [0.86, 0.3],
  ]);
}

function mushroom(a: Artist): void {
  a.fillShape(0.5, 0.4, 0.32, 0.16, RED);
  a.ink(INK, 0.013);
  a.arc(0.5, 0.46, 0.32, 0.2, Math.PI, Math.PI * 2);
  a.line([
    [0.18, 0.46],
    [0.82, 0.46],
  ]);
  a.fillShape(0.34, 0.36, 0.04, 0.035, WHITE);
  a.fillShape(0.66, 0.34, 0.045, 0.04, WHITE);
  a.fillShape(0.5, 0.3, 0.035, 0.03, WHITE);
  fillRect(a, 0.4, 0.46, 0.2, 0.28, "#F3E2C8");
  a.ink(INK, 0.012);
  a.box(0.4, 0.46, 0.2, 0.28);
  a.line([
    [0.46, 0.74],
    [0.46, 0.6],
    [0.54, 0.6],
    [0.54, 0.74],
  ]);
  a.box(0.42, 0.5, 0.05, 0.05);
  a.box(0.53, 0.52, 0.05, 0.05);
  ground(a, 0.78);
}

function car(a: Artist): void {
  a.fillShape(0.5, 0.58, 0.28, 0.1, RED);
  a.ink(INK, 0.012);
  a.line([
    [0.22, 0.62],
    [0.28, 0.48],
    [0.42, 0.4],
    [0.62, 0.4],
    [0.74, 0.5],
    [0.82, 0.62],
  ]);
  a.line([
    [0.18, 0.62],
    [0.84, 0.62],
  ]);
  a.shape(0.32, 0.7, 0.07, 0.07);
  a.shape(0.7, 0.7, 0.07, 0.07);
  a.ink(BLUE, 0.01);
  a.line([
    [0.4, 0.48],
    [0.46, 0.42],
    [0.58, 0.42],
    [0.64, 0.5],
  ]);
  a.ink(YELLOW, 0.012);
  a.shape(0.8, 0.56, 0.015, 0.015);
  ground(a, 0.8);
}

function tree(a: Artist): void {
  a.ink(BROWN, 0.016);
  a.line([
    [0.46, 0.78],
    [0.54, 0.78],
    [0.52, 0.48],
    [0.48, 0.48],
    [0.46, 0.78],
  ]);
  a.fillShape(0.5, 0.36, 0.22, 0.18, GREEN);
  a.ink(INK, 0.012);
  a.shape(0.5, 0.36, 0.22, 0.18);
  a.fillShape(0.42, 0.34, 0.02, 0.024, INK);
  a.fillShape(0.58, 0.34, 0.02, 0.024, INK);
  a.arc(0.5, 0.42, 0.05, 0.03, 0.2, Math.PI - 0.2);
  a.ink(GREEN, 0.012);
  a.line([
    [0.3, 0.4],
    [0.16, 0.28],
  ]);
  a.line([
    [0.7, 0.4],
    [0.86, 0.3],
  ]);
  a.fillShape(0.16, 0.26, 0.02, 0.02, PINK);
  a.fillShape(0.86, 0.28, 0.018, 0.018, PINK);
  ground(a, 0.82);
}

function skull(a: Artist): void {
  a.fillShape(0.5, 0.42, 0.2, 0.2, "#F4F1EA");
  a.ink(INK, 0.013);
  a.shape(0.5, 0.42, 0.2, 0.2);
  a.fillShape(0.42, 0.4, 0.045, 0.05, DARK);
  a.fillShape(0.58, 0.4, 0.045, 0.05, DARK);
  a.line([
    [0.46, 0.52],
    [0.5, 0.48],
    [0.54, 0.52],
  ]);
  a.line([
    [0.4, 0.58],
    [0.6, 0.58],
  ]);
  for (let x = 0.43; x < 0.6; x += 0.035) {
    a.line([
      [x, 0.58],
      [x, 0.63],
    ]);
  }
  a.ink(PINK, 0.012);
  a.line([
    [0.62, 0.28],
    [0.78, 0.22],
    [0.7, 0.34],
    [0.62, 0.3],
  ]);
  a.shape(0.78, 0.22, 0.02, 0.02);
  a.line([
    [0.18, 0.7],
    [0.32, 0.6],
  ]);
  a.line([
    [0.82, 0.72],
    [0.68, 0.62],
  ]);
}

function giantEye(a: Artist): void {
  a.fillShape(0.5, 0.5, 0.32, 0.22, WHITE);
  a.ink(INK, 0.014);
  a.shape(0.5, 0.5, 0.32, 0.22);
  a.fillShape(0.5, 0.5, 0.12, 0.12, "#4C8DFF");
  a.fillShape(0.5, 0.5, 0.05, 0.05, INK);
  a.fillShape(0.52, 0.47, 0.018, 0.018, WHITE);
  a.ink(INK, 0.01);
  a.arc(0.5, 0.34, 0.2, 0.06, Math.PI * 1.1, Math.PI * 1.9);
  a.line([
    [0.18, 0.4],
    [0.08, 0.32],
  ]);
  a.line([
    [0.82, 0.4],
    [0.92, 0.32],
  ]);
  a.line([
    [0.2, 0.62],
    [0.1, 0.7],
  ]);
  a.line([
    [0.8, 0.62],
    [0.9, 0.72],
  ]);
}

function boat(a: Artist): void {
  a.ink(BLUE, 0.012);
  a.squiggle(0.06, 0.7, 0.94, 0.72, 0.015, 3);
  a.squiggle(0.06, 0.78, 0.94, 0.8, 0.012, 3);
  a.fillShape(0.5, 0.62, 0.28, 0.08, BROWN);
  a.ink(INK, 0.013);
  a.line([
    [0.22, 0.58],
    [0.32, 0.7],
    [0.7, 0.7],
    [0.78, 0.58],
  ]);
  a.line([
    [0.5, 0.58],
    [0.5, 0.22],
  ]);
  a.ink(WHITE, 0.012);
  a.line([
    [0.5, 0.26],
    [0.72, 0.46],
    [0.5, 0.5],
  ]);
  a.ink(RED, 0.01);
  a.line([
    [0.5, 0.22],
    [0.58, 0.22],
    [0.58, 0.28],
    [0.5, 0.28],
  ]);
  a.ink(INK, 0.01);
  a.shape(0.3, 0.52, 0.02, 0.02);
  a.shape(0.4, 0.5, 0.015, 0.015);
}

function cupcake(a: Artist): void {
  a.fillShape(0.5, 0.4, 0.2, 0.14, PINK);
  a.ink(INK, 0.012);
  a.arc(0.5, 0.46, 0.2, 0.16, Math.PI, Math.PI * 2);
  a.line([
    [0.3, 0.46],
    [0.7, 0.46],
  ]);
  a.ink("#F7C6D8", 0.01);
  a.arc(0.4, 0.4, 0.06, 0.05, Math.PI, Math.PI * 2);
  a.arc(0.6, 0.38, 0.07, 0.06, Math.PI, Math.PI * 2);
  fillRect(a, 0.36, 0.46, 0.28, 0.2, "#E7B07A");
  a.ink(INK, 0.011);
  a.line([
    [0.36, 0.46],
    [0.4, 0.68],
    [0.6, 0.68],
    [0.64, 0.46],
  ]);
  a.ink(RED, 0.012);
  a.shape(0.42, 0.36, 0.015, 0.015);
  a.ink(BLUE, 0.01);
  a.shape(0.58, 0.34, 0.012, 0.012);
  a.line([
    [0.28, 0.7],
    [0.22, 0.84],
  ]);
  a.line([
    [0.72, 0.7],
    [0.8, 0.84],
  ]);
}

function snake(a: Artist): void {
  a.ink(GREEN, 0.018);
  a.squiggle(0.16, 0.78, 0.84, 0.7, 0.04, 3);
  a.squiggle(0.2, 0.62, 0.7, 0.55, 0.03, 2);
  a.fillShape(0.74, 0.4, 0.1, 0.08, "#7DDE55");
  a.ink(INK, 0.012);
  a.shape(0.74, 0.4, 0.1, 0.08);
  a.fillShape(0.71, 0.38, 0.015, 0.018, INK);
  a.fillShape(0.78, 0.38, 0.015, 0.018, INK);
  a.line([
    [0.82, 0.42],
    [0.9, 0.44],
  ]);
  a.ink(RED, 0.012);
  a.line([
    [0.68, 0.3],
    [0.74, 0.2],
    [0.8, 0.3],
  ]);
  a.line([
    [0.66, 0.32],
    [0.8, 0.32],
  ]);
}

function flower(a: Artist): void {
  a.ink(PINK, 0.012);
  for (let i = 0; i < 6; i++) {
    const ang = (i / 6) * Math.PI * 2;
    a.fillShape(0.5 + Math.cos(ang) * 0.12, 0.4 + Math.sin(ang) * 0.12, 0.07, 0.05, PINK);
  }
  a.fillShape(0.5, 0.4, 0.06, 0.06, YELLOW);
  a.ink(INK, 0.011);
  a.shape(0.5, 0.4, 0.06, 0.06);
  a.ink(GREEN, 0.014);
  a.line([
    [0.5, 0.5],
    [0.5, 0.86],
  ]);
  a.line([
    [0.5, 0.66],
    [0.32, 0.56],
  ]);
  a.line([
    [0.5, 0.72],
    [0.7, 0.62],
  ]);
  a.fillShape(0.3, 0.54, 0.05, 0.03, GREEN);
  a.fillShape(0.72, 0.6, 0.05, 0.03, GREEN);
}

function burger(a: Artist): void {
  a.fillShape(0.5, 0.32, 0.26, 0.08, "#E0A15A");
  a.ink(INK, 0.012);
  a.arc(0.5, 0.34, 0.26, 0.1, Math.PI, Math.PI * 2);
  a.line([
    [0.24, 0.34],
    [0.76, 0.34],
  ]);
  a.ink(GREEN, 0.016);
  a.squiggle(0.26, 0.4, 0.74, 0.42, 0.012, 3);
  a.fillShape(0.5, 0.5, 0.24, 0.045, BROWN);
  a.ink(INK, 0.01);
  a.shape(0.5, 0.5, 0.24, 0.045);
  a.ink(YELLOW, 0.014);
  a.line([
    [0.28, 0.56],
    [0.72, 0.58],
  ]);
  a.fillShape(0.5, 0.66, 0.26, 0.06, "#C47A3A");
  a.ink(INK, 0.012);
  a.arc(0.5, 0.64, 0.26, 0.08, 0.1, Math.PI - 0.1);
  a.line([
    [0.2, 0.78],
    [0.32, 0.74],
  ]);
  a.line([
    [0.8, 0.78],
    [0.68, 0.74],
  ]);
}

function ufo(a: Artist): void {
  a.fillShape(0.5, 0.28, 0.22, 0.08, "#B7C4D4");
  a.ink(INK, 0.012);
  a.shape(0.5, 0.28, 0.22, 0.08);
  a.arc(0.5, 0.26, 0.1, 0.08, Math.PI, Math.PI * 2);
  a.fillShape(0.44, 0.26, 0.015, 0.018, YELLOW);
  a.fillShape(0.56, 0.26, 0.015, 0.018, GREEN);
  a.ink(YELLOW, 0.01);
  a.line([
    [0.4, 0.36],
    [0.32, 0.7],
  ]);
  a.line([
    [0.6, 0.36],
    [0.68, 0.7],
  ]);
  a.fillShape(0.5, 0.78, 0.12, 0.08, WHITE);
  a.ink(INK, 0.011);
  a.shape(0.5, 0.78, 0.12, 0.08);
  a.fillShape(0.46, 0.76, 0.012, 0.014, INK);
  a.fillShape(0.54, 0.76, 0.012, 0.014, INK);
  a.line([
    [0.4, 0.82],
    [0.36, 0.9],
  ]);
  a.line([
    [0.6, 0.82],
    [0.66, 0.9],
  ]);
  a.shape(0.18, 0.2, 0.01, 0.01);
  a.shape(0.84, 0.18, 0.012, 0.012);
}

function trophy(a: Artist): void {
  a.ink(YELLOW, 0.016);
  a.line([
    [0.38, 0.22],
    [0.34, 0.48],
    [0.66, 0.48],
    [0.62, 0.22],
    [0.38, 0.22],
  ]);
  a.arc(0.34, 0.32, 0.08, 0.08, Math.PI * 0.5, Math.PI * 1.5);
  a.arc(0.66, 0.32, 0.08, 0.08, -Math.PI * 0.5, Math.PI * 0.5);
  a.line([
    [0.46, 0.48],
    [0.46, 0.62],
    [0.54, 0.62],
    [0.54, 0.48],
  ]);
  a.line([
    [0.32, 0.66],
    [0.68, 0.66],
    [0.64, 0.74],
    [0.36, 0.74],
    [0.32, 0.66],
  ]);
  a.fillShape(0.5, 0.34, 0.02, 0.02, RED);
  a.line([
    [0.18, 0.8],
    [0.36, 0.74],
  ]);
  a.line([
    [0.82, 0.8],
    [0.64, 0.74],
  ]);
}

function pineapple(a: Artist): void {
  a.fillShape(0.5, 0.58, 0.16, 0.22, "#E7B423");
  a.ink(INK, 0.011);
  a.shape(0.5, 0.58, 0.16, 0.22);
  for (let i = -2; i <= 2; i++) {
    a.line([
      [0.38, 0.46 + i * 0.06],
      [0.62, 0.5 + i * 0.06],
    ]);
    a.line([
      [0.38, 0.5 + i * 0.06],
      [0.62, 0.46 + i * 0.06],
    ]);
  }
  a.ink(GREEN, 0.013);
  a.line([
    [0.42, 0.38],
    [0.3, 0.16],
  ]);
  a.line([
    [0.5, 0.36],
    [0.5, 0.12],
  ]);
  a.line([
    [0.58, 0.38],
    [0.7, 0.16],
  ]);
  a.line([
    [0.36, 0.82],
    [0.28, 0.94],
  ]);
  a.line([
    [0.64, 0.82],
    [0.74, 0.94],
  ]);
}

function crab(a: Artist): void {
  a.fillShape(0.5, 0.52, 0.2, 0.12, RED);
  a.ink(INK, 0.012);
  a.shape(0.5, 0.52, 0.2, 0.12);
  a.fillShape(0.42, 0.48, 0.02, 0.024, WHITE);
  a.fillShape(0.58, 0.48, 0.02, 0.024, WHITE);
  a.fillShape(0.425, 0.485, 0.01, 0.012, INK);
  a.fillShape(0.585, 0.485, 0.01, 0.012, INK);
  a.ink(RED, 0.014);
  a.line([
    [0.32, 0.48],
    [0.14, 0.32],
    [0.22, 0.28],
  ]);
  a.line([
    [0.68, 0.48],
    [0.86, 0.32],
    [0.78, 0.26],
  ]);
  a.line([
    [0.38, 0.62],
    [0.3, 0.8],
  ]);
  a.line([
    [0.44, 0.64],
    [0.4, 0.84],
  ]);
  a.line([
    [0.56, 0.64],
    [0.6, 0.84],
  ]);
  a.line([
    [0.62, 0.62],
    [0.72, 0.8],
  ]);
}

function volcano(a: Artist): void {
  a.ink(BROWN, 0.014);
  a.line([
    [0.12, 0.78],
    [0.4, 0.4],
    [0.46, 0.48],
    [0.54, 0.48],
    [0.6, 0.4],
    [0.88, 0.78],
  ]);
  a.ink(RED, 0.014);
  a.line([
    [0.46, 0.48],
    [0.42, 0.28],
    [0.5, 0.36],
    [0.56, 0.18],
    [0.6, 0.34],
    [0.54, 0.48],
  ]);
  a.ink(ORANGE, 0.012);
  a.line([
    [0.48, 0.4],
    [0.5, 0.24],
  ]);
  a.ink(YELLOW, 0.01);
  a.line([
    [0.3, 0.22],
    [0.34, 0.3],
  ]);
  a.line([
    [0.7, 0.2],
    [0.66, 0.3],
  ]);
  a.ink("#6E7C68", 0.01);
  a.shape(0.22, 0.7, 0.04, 0.06);
  a.shape(0.8, 0.68, 0.035, 0.05);
  ground(a, 0.8);
}

function teddy(a: Artist): void {
  a.fillShape(0.3, 0.32, 0.07, 0.07, BROWN);
  a.fillShape(0.7, 0.32, 0.07, 0.07, BROWN);
  a.fillShape(0.5, 0.46, 0.2, 0.18, "#C4884A");
  a.ink(INK, 0.012);
  a.shape(0.3, 0.32, 0.07, 0.07);
  a.shape(0.7, 0.32, 0.07, 0.07);
  a.shape(0.5, 0.46, 0.2, 0.18);
  a.fillShape(0.5, 0.52, 0.08, 0.06, "#E7C39A");
  a.fillShape(0.43, 0.44, 0.02, 0.024, INK);
  a.fillShape(0.57, 0.44, 0.02, 0.024, INK);
  a.fillShape(0.5, 0.5, 0.015, 0.012, INK);
  a.arc(0.5, 0.54, 0.04, 0.025, 0.2, Math.PI - 0.2);
  a.fillShape(0.5, 0.74, 0.18, 0.14, "#C4884A");
  a.ink(INK, 0.012);
  a.shape(0.5, 0.74, 0.18, 0.14);
  a.line([
    [0.34, 0.66],
    [0.18, 0.78],
  ]);
  a.line([
    [0.66, 0.66],
    [0.84, 0.76],
  ]);
  a.line([
    [0.42, 0.86],
    [0.38, 0.96],
  ]);
  a.line([
    [0.58, 0.86],
    [0.64, 0.96],
  ]);
}

function bolt(a: Artist): void {
  a.ink(YELLOW, 0.02);
  a.line([
    [0.58, 0.06],
    [0.32, 0.46],
    [0.48, 0.46],
    [0.28, 0.94],
    [0.7, 0.4],
    [0.52, 0.4],
    [0.58, 0.06],
  ]);
  a.ink(INK, 0.01);
  a.line([
    [0.62, 0.08],
    [0.38, 0.44],
    [0.5, 0.44],
    [0.34, 0.9],
  ]);
  a.shape(0.18, 0.2, 0.02, 0.02);
  a.shape(0.84, 0.24, 0.015, 0.015);
  a.shape(0.8, 0.7, 0.018, 0.018);
}

function mermaid(a: Artist): void {
  portrait(a, {
    skin: SKIN,
    hair: "long",
    hairColor: "#C4552A",
    mouth: "smile",
    blush: true,
    shoulders: false,
    ears: "human",
  });
  a.fillShape(0.5, 0.78, 0.1, 0.12, "#3CB7C7");
  a.ink(INK, 0.012);
  a.shape(0.5, 0.72, 0.12, 0.1);
  a.line([
    [0.4, 0.82],
    [0.28, 0.94],
    [0.42, 0.9],
  ]);
  a.line([
    [0.6, 0.82],
    [0.74, 0.94],
    [0.58, 0.9],
  ]);
  a.ink("#2E9AAD", 0.01);
  a.arc(0.5, 0.8, 0.08, 0.05, 0.2, Math.PI - 0.2);
}

function sandwich(a: Artist): void {
  fillRect(a, 0.22, 0.32, 0.56, 0.08, "#E7C07A");
  fillRect(a, 0.24, 0.42, 0.52, 0.06, GREEN);
  fillRect(a, 0.24, 0.5, 0.52, 0.07, RED);
  fillRect(a, 0.26, 0.58, 0.48, 0.06, YELLOW);
  fillRect(a, 0.22, 0.66, 0.56, 0.08, "#D7A85A");
  a.ink(INK, 0.012);
  a.box(0.22, 0.32, 0.56, 0.08);
  a.box(0.22, 0.66, 0.56, 0.08);
  a.line([
    [0.24, 0.4],
    [0.76, 0.4],
  ]);
  a.line([
    [0.24, 0.66],
    [0.76, 0.66],
  ]);
  a.line([
    [0.18, 0.8],
    [0.3, 0.76],
  ]);
  a.line([
    [0.82, 0.8],
    [0.7, 0.76],
  ]);
}

function eiffel(a: Artist): void {
  a.ink(INK, 0.012);
  a.line([
    [0.28, 0.86],
    [0.46, 0.18],
    [0.54, 0.18],
    [0.72, 0.86],
  ]);
  a.line([
    [0.18, 0.86],
    [0.4, 0.5],
  ]);
  a.line([
    [0.82, 0.86],
    [0.6, 0.5],
  ]);
  a.line([
    [0.32, 0.62],
    [0.68, 0.62],
  ]);
  a.line([
    [0.38, 0.42],
    [0.62, 0.42],
  ]);
  a.line([
    [0.44, 0.18],
    [0.44, 0.1],
    [0.56, 0.1],
    [0.56, 0.18],
  ]);
  a.line([
    [0.34, 0.7],
    [0.4, 0.66],
    [0.46, 0.7],
    [0.5, 0.66],
    [0.54, 0.7],
    [0.6, 0.66],
    [0.66, 0.7],
  ]);
  ground(a, 0.9);
}

function godzilla(a: Artist): void {
  a.fillShape(0.58, 0.32, 0.1, 0.08, "#5E8F45");
  a.fillShape(0.48, 0.55, 0.16, 0.16, "#5E8F45");
  a.ink(INK, 0.013);
  a.line([
    [0.18, 0.58],
    [0.34, 0.5],
  ]);
  a.shape(0.48, 0.55, 0.16, 0.16);
  a.shape(0.58, 0.32, 0.1, 0.08);
  for (let i = 0; i < 4; i++) {
    const x = 0.34 + i * 0.05;
    a.line([
      [x, 0.42],
      [x + 0.02, 0.3],
      [x + 0.04, 0.44],
    ]);
  }
  a.fillShape(0.62, 0.3, 0.012, 0.014, INK);
  a.line([
    [0.66, 0.34],
    [0.8, 0.36],
    [0.7, 0.4],
  ]);
  a.line([
    [0.34, 0.62],
    [0.18, 0.5],
  ]);
  a.line([
    [0.6, 0.66],
    [0.74, 0.58],
  ]);
  a.line([
    [0.4, 0.7],
    [0.36, 0.9],
  ]);
  a.line([
    [0.56, 0.7],
    [0.62, 0.9],
  ]);
  a.ink(ORANGE, 0.012);
  a.line([
    [0.78, 0.34],
    [0.9, 0.28],
    [0.86, 0.38],
  ]);
}

function rubberDuck(a: Artist): void {
  a.fillShape(0.42, 0.58, 0.16, 0.12, YELLOW);
  a.fillShape(0.66, 0.42, 0.1, 0.09, YELLOW);
  a.ink(INK, 0.012);
  a.shape(0.42, 0.58, 0.16, 0.12);
  a.line([
    [0.54, 0.5],
    [0.6, 0.44],
  ]);
  a.shape(0.66, 0.42, 0.1, 0.09);
  a.ink(ORANGE, 0.014);
  a.line([
    [0.74, 0.4],
    [0.9, 0.42],
    [0.74, 0.46],
  ]);
  a.ink(INK, 0.01);
  a.fillShape(0.68, 0.39, 0.012, 0.014, INK);
  a.line([
    [0.28, 0.68],
    [0.24, 0.78],
  ]);
  a.line([
    [0.5, 0.68],
    [0.56, 0.78],
  ]);
  a.ink(BLUE, 0.01);
  a.squiggle(0.12, 0.8, 0.9, 0.84, 0.012, 2);
}

function iceCream(a: Artist): void {
  a.fillShape(0.42, 0.32, 0.1, 0.1, PINK);
  a.fillShape(0.58, 0.3, 0.11, 0.11, "#F7F1E8");
  a.fillShape(0.5, 0.4, 0.12, 0.1, "#7A4B32");
  a.ink(INK, 0.012);
  a.shape(0.42, 0.32, 0.1, 0.1);
  a.shape(0.58, 0.3, 0.11, 0.11);
  a.shape(0.5, 0.4, 0.12, 0.1);
  a.ink("#E7B07A", 0.014);
  a.line([
    [0.38, 0.48],
    [0.46, 0.86],
    [0.54, 0.86],
    [0.62, 0.48],
  ]);
  a.ink(INK, 0.008);
  a.line([
    [0.42, 0.56],
    [0.58, 0.52],
  ]);
  a.line([
    [0.44, 0.66],
    [0.56, 0.62],
  ]);
  a.line([
    [0.46, 0.76],
    [0.54, 0.74],
  ]);
  a.ink(RED, 0.01);
  a.shape(0.4, 0.28, 0.015, 0.015);
  a.ink(GREEN, 0.01);
  a.shape(0.62, 0.24, 0.012, 0.012);
}

function hotdog(a: Artist): void {
  a.fillShape(0.5, 0.55, 0.32, 0.1, "#E7B07A");
  a.fillShape(0.5, 0.55, 0.26, 0.045, RED);
  a.ink(INK, 0.012);
  a.shape(0.5, 0.55, 0.32, 0.1);
  a.arc(0.5, 0.55, 0.26, 0.05, Math.PI, Math.PI * 2);
  a.ink(YELLOW, 0.01);
  a.squiggle(0.28, 0.54, 0.72, 0.56, 0.008, 3);
  a.ink(BROWN, 0.012);
  a.arc(0.5, 0.4, 0.16, 0.1, Math.PI * 0.15, Math.PI * 0.85);
  a.line([
    [0.36, 0.4],
    [0.34, 0.28],
  ]);
  a.line([
    [0.64, 0.4],
    [0.68, 0.26],
  ]);
  a.line([
    [0.42, 0.36],
    [0.4, 0.22],
  ]);
  a.line([
    [0.58, 0.36],
    [0.6, 0.2],
  ]);
}

function mona(a: Artist): void {
  a.ink("#8FB56A", 0.01);
  a.arc(0.28, 0.78, 0.2, 0.1, Math.PI, Math.PI * 2);
  a.arc(0.72, 0.8, 0.22, 0.1, Math.PI, Math.PI * 2);
  a.ink("#7EB6D6", 0.009);
  a.squiggle(0.1, 0.7, 0.9, 0.74, 0.012, 2);
  portrait(a, {
    skin: "#F3D2B0",
    hair: "long",
    hairColor: "#3A2418",
    mouth: "smirk",
    brows: "soft",
    eyes: "normal",
    shirt: "#6B3A2A",
    blush: true,
  });
}

function cowboy(a: Artist): void {
  portrait(a, {
    skin: "#E7B48A",
    hair: "none",
    brows: "thick",
    mouth: "smirk",
    shirt: "#5C3A24",
    extra: (p) => {
      p.ink(BROWN, 0.014);
      p.line([
        [0.18, 0.28],
        [0.82, 0.28],
      ]);
      p.line([
        [0.28, 0.28],
        [0.32, 0.12],
        [0.68, 0.12],
        [0.72, 0.28],
      ]);
    },
  });
}

function catHat(a: Artist): void {
  beast(a, {
    fill: "#F2C14E",
    ears: "pointy",
    hat: true,
    legs: [0.32, 0.42, 0.56, 0.66],
    extra: (p) => {
      p.ink(INK, 0.01);
      p.line([
        [0.78, 0.44],
        [0.84, 0.48],
        [0.78, 0.5],
      ]);
    },
  });
}

function llama(a: Artist): void {
  beast(a, {
    fill: "#F3E6D4",
    body: [0.4, 0.62, 0.16, 0.1],
    head: [0.7, 0.28, 0.08, 0.07],
    ears: "pointy",
    legs: [0.3, 0.4, 0.52, 0.62],
    extra: (p) => {
      p.ink(INK, 0.012);
      p.line([
        [0.52, 0.58],
        [0.66, 0.34],
      ]);
      p.line([
        [0.48, 0.66],
        [0.64, 0.4],
      ]);
    },
  });
}

function goose(a: Artist): void {
  beast(a, {
    fill: WHITE,
    body: [0.4, 0.6, 0.16, 0.1],
    head: [0.72, 0.32, 0.07, 0.06],
    ears: "none",
    snout: false,
    legs: [0.34, 0.48],
    extra: (p) => {
      p.ink(INK, 0.012);
      p.line([
        [0.52, 0.56],
        [0.68, 0.36],
      ]);
      p.ink(ORANGE, 0.013);
      p.line([
        [0.78, 0.32],
        [0.92, 0.3],
        [0.78, 0.36],
      ]);
    },
  });
}

function raccoon(a: Artist): void {
  beast(a, {
    fill: "#8D8A86",
    ears: "pointy",
    legs: [0.32, 0.42, 0.55, 0.66],
    extra: (p) => {
      p.ink(DARK, 0.012);
      p.line([
        [0.7, 0.38],
        [0.82, 0.4],
      ]);
      p.ink(YELLOW, 0.012);
      p.line([
        [0.2, 0.7],
        [0.34, 0.62],
        [0.3, 0.78],
      ]);
      p.fillShape(0.24, 0.7, 0.02, 0.02, RED);
    },
  });
}

function dragon(a: Artist): void {
  beast(a, {
    fill: "#6FBF4A",
    ears: "horn",
    body: [0.46, 0.58, 0.16, 0.1],
    head: [0.74, 0.4, 0.09, 0.07],
    tail: [
      [0.28, 0.56],
      [0.14, 0.48],
      [0.1, 0.62],
    ],
    extra: (p) => {
      p.ink("#7DDE55", 0.012);
      p.line([
        [0.4, 0.48],
        [0.22, 0.28],
        [0.46, 0.5],
      ]);
      p.line([
        [0.55, 0.5],
        [0.7, 0.24],
        [0.58, 0.52],
      ]);
      p.ink(ORANGE, 0.011);
      p.line([
        [0.82, 0.42],
        [0.94, 0.4],
      ]);
    },
  });
}

export const RECIPES: Record<string, (a: Artist) => void> = {
  "a horse": (a) => beast(a, { fill: "#C4884A", mane: true, ears: "pointy" }),
  "Mona Lisa": mona,
  "a T-Rex on a skateboard": trex,
  Shrek: (a) =>
    portrait(a, {
      skin: "#8BC34A",
      ears: "ogre",
      hair: "bald",
      mouth: "smile",
      brows: "thick",
      shirt: "#6B4A2A",
    }),
  "your sleep paralysis demon": demon,
  Pikachu: pikachu,
  "a spider": spider,
  "Cristiano Ronaldo": (a) =>
    portrait(a, { hair: "short", brows: "thick", mouth: "smirk", shirt: RED, eyes: "normal" }),
  "a duck with a knife": duckKnife,
  "a cat wearing a hat": catHat,
  SpongeBob: spongebob,
  "a crying onion": onion,
  Batman: batman,
  "a hotdog in a wig": hotdog,
  "the moon with a face": moon,
  "a sad robot": (a) => robot(a, false),
  "a penguin in sunglasses": penguin,
  "a flaming guitar": guitar,
  "a house on fire": house,
  "an astronaut eating noodles": astronaut,
  "a banana phone": bananaPhone,
  "a tiny dragon": dragon,
  "a bicycle built for two": bicycle,
  "a shy ghost": ghost,
  "a pizza slice with legs": pizza,
  "a shark in a suit": shark,
  "a cactus hugging someone": cactus,
  "a coffee cup with eyes": cup,
  "a dinosaur in a tutu": (a) => beast(a, { fill: "#6FAF4A", tutu: true, ears: "none", snout: true }),
  "a cursed crown": crown,
  "a snail racing": snail,
  "a rocket ship": rocket,
  "a fish out of water": fish,
  "a melting snowman": snowman,
  "a frog on a lily pad": frog,
  "an octopus in a sweater": octopus,
  "a crooked castle": castle,
  "a donut with sprinkles": donut,
  "a wizard mid-spell": wizard,
  "a whale": whale,
  "a chicken on a unicycle": chicken,
  "a sword in a stone": sword,
  "a mushroom house": mushroom,
  "a very small car": car,
  "a tree with a face": tree,
  "a skull with a bow": skull,
  "a giant eye": giantEye,
  "a boat": boat,
  "a cupcake": cupcake,
  "a snake wearing a hat": snake,
  "a dancing robot": (a) => robot(a, true),
  "a flower": flower,
  "a burger": burger,
  "a UFO beaming up a cow": ufo,
  "a dog": (a) => beast(a, { fill: "#C47A3A", ears: "floppy" }),
  "a trophy": trophy,
  "a heart with legs": (a) => {
    a.ink(RED, 0.016);
    heart(a, 0.5, 0.42, 0.34);
    a.ink(INK, 0.013);
    a.line([
      [0.4, 0.58],
      [0.34, 0.82],
    ]);
    a.line([
      [0.6, 0.58],
      [0.68, 0.82],
    ]);
    a.line([
      [0.3, 0.82],
      [0.4, 0.84],
    ]);
    a.line([
      [0.64, 0.82],
      [0.74, 0.84],
    ]);
    a.fillShape(0.42, 0.38, 0.015, 0.018, INK);
    a.fillShape(0.58, 0.38, 0.015, 0.018, INK);
  },
  "a pineapple": pineapple,
  "a crab": crab,
  "a volcano": volcano,
  "a teddy bear": teddy,
  "a lightning bolt": bolt,
  "a cowboy": cowboy,
  "a mermaid": mermaid,
  "a sandwich": sandwich,
  "the Eiffel Tower": eiffel,
  "a goose": goose,
  "a raccoon stealing pizza": raccoon,
  Godzilla: godzilla,
  "a rubber duck": rubberDuck,
  "an ice cream cone": iceCream,
  "a llama": llama,
};

export const PROMPTS = Object.keys(RECIPES);
