import { timingSafeEqual } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import type { IncomingMessage } from "node:http";
import path from "node:path";
import type { Express, Request, Response } from "express";
import express from "express";
import { ADMIN_HTML, SPONSOR_HTML } from "./sponsorPages.js";
import { htmlForClient } from "./assets.js";
import { sendEncoded } from "./static.js";
import { clientAddress } from "./stats.js";

export const BID_INCREMENT_USD = 25;
const BID_WINDOW_MS = 10 * 60 * 1000;
const BID_LIMIT = 10;
const HOUR_MS = 60 * 60 * 1000;

export const SPONSOR_SLOTS = [
  {
    id: "top-ribbon",
    name: "Top Announcement Ribbon",
    startingUsd: 250,
    where: "Slim one-line bar at the very top of every screen",
    badge: "Desktop + Mobile",
  },
  {
    id: "png-watermark",
    name: "PNG Share Card Watermark",
    startingUsd: 250,
    where: "halfandhalf.art · sponsored by your brand, on every downloaded PNG",
    badge: "Desktop + Mobile",
  },
  {
    id: "reveal-card",
    name: "Reveal Screen Sponsor Card",
    startingUsd: 200,
    where: "Right of the finished drawing on desktop, one row under it on mobile. Never during the 25-second round",
    badge: "Desktop + Mobile",
  },
  {
    id: "landing-pill",
    name: "Landing Sponsor Pill",
    startingUsd: 125,
    where: "Compact pill directly under “No signup · Instant”",
    badge: "Desktop + Mobile",
  },
  {
    id: "card-1",
    name: "Sponsor Card #1",
    startingUsd: 60,
    where: "Left rail on desktop, swipe row on mobile",
    badge: "Desktop + Mobile",
  },
  {
    id: "card-2",
    name: "Sponsor Card #2",
    startingUsd: 60,
    where: "Left rail on desktop, swipe row on mobile",
    badge: "Desktop + Mobile",
  },
  {
    id: "card-3",
    name: "Sponsor Card #3",
    startingUsd: 60,
    where: "Left rail on desktop, swipe row on mobile",
    badge: "Desktop + Mobile",
  },
  {
    id: "card-4",
    name: "Sponsor Card #4",
    startingUsd: 60,
    where: "Right rail on desktop, swipe row on mobile",
    badge: "Desktop + Mobile",
  },
  {
    id: "card-5",
    name: "Sponsor Card #5",
    startingUsd: 60,
    where: "Right rail on desktop, swipe row on mobile",
    badge: "Desktop + Mobile",
  },
  {
    id: "card-6",
    name: "Sponsor Card #6",
    startingUsd: 60,
    where: "Right rail on desktop, swipe row on mobile",
    badge: "Desktop + Mobile",
  },
  {
    id: "footer-credit",
    name: "Site-Wide Footer Credit",
    startingUsd: 50,
    where: "Quiet link in the footer beside Telegram, Support, and Sponsor",
    badge: "Desktop + Mobile",
  },
] as const;

export type SlotId = (typeof SPONSOR_SLOTS)[number]["id"];
export type PaymentMethod = "crypto" | "card";
export type BidStatus = "pending" | "approved" | "rejected";

export type Bid = {
  id: string;
  slotId: SlotId;
  brandName: string;
  tagline: string;
  url: string;
  amountUsd: number;
  paymentMethod: PaymentMethod;
  contact: string;
  createdAt: string;
  status: BidStatus;
};

export type ActiveSponsor = {
  slotId: SlotId;
  bidId: string;
  brandName: string;
  tagline: string;
  url: string;
  activatedAt: string;
  expiresAt: string;
};

const SLOT_IDS = new Set<string>(SPONSOR_SLOTS.map((slot) => slot.id));

export function isSlotId(value: unknown): value is SlotId {
  return typeof value === "string" && SLOT_IDS.has(value);
}

export function slotById(id: SlotId): (typeof SPONSOR_SLOTS)[number] {
  const slot = SPONSOR_SLOTS.find((item) => item.id === id);
  if (!slot) throw new Error(`unknown slot ${id}`);
  return slot;
}

function plain(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const text = value
    .replace(/[\u0000-\u001F\u007F\u200B-\u200D\uFEFF<>]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return text;
}

export function cleanUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const text = value.trim();
  if (!text || text.length > 300 || /[\u0000-\u001F\u007F\s<>]/.test(text)) return null;
  let url: URL;
  try {
    url = new URL(text);
  } catch {
    return null;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return null;
  if (url.username || url.password) return null;
  if (!url.hostname || url.hostname === ".") return null;
  return url.toString();
}

function bounded(value: unknown, max: number, required: boolean): string | null {
  if (value == null || value === "") return required ? null : "";
  const text = plain(value);
  if (text == null) return null;
  if (!text) return required ? null : "";
  if (text.length > max) return null;
  return text;
}

export type BidResult =
  | { ok: true; bid: Bid }
  | { ok: false; status: number; error: string };

export class SponsorBoard {
  private bids: Bid[] = [];
  private active = new Map<SlotId, ActiveSponsor>();
  private hits = new Map<string, number[]>();
  private writing: Promise<void> = Promise.resolve();
  private readonly dir: string | null;
  private readonly clock: () => number;

  constructor(options?: { dir?: string | null; now?: () => number }) {
    this.dir = options?.dir ?? null;
    this.clock = options?.now ?? Date.now;
  }

  async load(): Promise<void> {
    if (!this.dir) return;
    try {
      const raw = await readFile(path.join(this.dir, "sponsors.json"), "utf8");
      const parsed = JSON.parse(raw) as { bids?: unknown; active?: unknown };
      if (Array.isArray(parsed.bids)) this.bids = parsed.bids.filter(isStoredBid);
      if (Array.isArray(parsed.active)) {
        for (const item of parsed.active) {
          if (!isStoredActive(item)) continue;
          if (Date.parse(item.expiresAt) <= this.clock()) continue;
          this.active.set(item.slotId, item);
        }
      }
    } catch {
      /* missing file or unreadable disk */
    }
  }

  flushed(): Promise<void> {
    return this.writing;
  }

  minimumUsd(slotId: SlotId, now = this.clock()): number {
    this.sweep(now);
    const start = slotById(slotId).startingUsd;
    const top = this.topBid(slotId);
    if (!top) return start;
    return Math.max(start, top.amountUsd + BID_INCREMENT_USD);
  }

  placeBid(ip: string, body: unknown, now = this.clock()): BidResult {
    this.sweep(now);
    const parsed = parseBid(body, (slotId) => this.minimumUsd(slotId, now));
    if (!parsed.ok) return parsed;
    if (!this.allow(ip, now)) return { ok: false, status: 429, error: "Too many bids from this network. Try again in a few minutes." };
    const bid: Bid = {
      id: crypto.randomUUID(),
      ...parsed.value,
      createdAt: new Date(now).toISOString(),
      status: "pending",
    };
    this.bids.push(bid);
    this.persist();
    return { ok: true, bid };
  }

  approve(bidId: string, durationHours = 24, now = this.clock()): BidResult {
    const bid = this.bids.find((item) => item.id === bidId);
    if (!bid) return { ok: false, status: 404, error: "Bid not found." };
    if (!Number.isInteger(durationHours) || durationHours < 1 || durationHours > 168) {
      return { ok: false, status: 400, error: "Duration must be a whole number of hours from 1 to 168." };
    }
    bid.status = "approved";
    const active: ActiveSponsor = {
      slotId: bid.slotId,
      bidId: bid.id,
      brandName: bid.brandName,
      tagline: bid.tagline,
      url: bid.url,
      activatedAt: new Date(now).toISOString(),
      expiresAt: new Date(now + durationHours * HOUR_MS).toISOString(),
    };
    this.active.set(bid.slotId, active);
    this.persist();
    return { ok: true, bid };
  }

  reject(bidId: string): BidResult {
    const bid = this.bids.find((item) => item.id === bidId);
    if (!bid) return { ok: false, status: 404, error: "Bid not found." };
    bid.status = "rejected";
    const live = this.active.get(bid.slotId);
    if (live?.bidId === bid.id) this.active.delete(bid.slotId);
    this.persist();
    return { ok: true, bid };
  }

  clearSlot(slotId: string, now = this.clock()): { ok: true } | { ok: false; status: number; error: string } {
    this.sweep(now);
    if (!isSlotId(slotId)) return { ok: false, status: 404, error: "Unknown slot." };
    this.active.delete(slotId);
    this.persist();
    return { ok: true };
  }

  publicSnapshot(now = this.clock()) {
    this.sweep(now);
    const topBids = SPONSOR_SLOTS.flatMap((slot) => {
      const top = this.topBid(slot.id);
      return top ? [{ slotId: slot.id, amountUsd: top.amountUsd, brandName: top.brandName }] : [];
    });
    return {
      slots: SPONSOR_SLOTS.map((slot) => {
        const top = this.topBid(slot.id);
        const live = this.active.get(slot.id);
        return {
          id: slot.id,
          name: slot.name,
          startingUsd: slot.startingUsd,
          where: slot.where,
          badge: slot.badge,
          minimumUsd: this.minimumUsd(slot.id, now),
          highestUsd: top ? top.amountUsd : null,
          highestBrand: top ? top.brandName : null,
          active: live
            ? {
                brandName: live.brandName,
                tagline: live.tagline,
                url: live.url,
                expiresAt: live.expiresAt,
              }
            : null,
        };
      }),
      active: [...this.active.values()],
      topBids,
    };
  }

  adminSnapshot(now = this.clock()) {
    this.sweep(now);
    return {
      bids: this.bids.map((bid) => ({ ...bid })),
      active: [...this.active.values()],
      slots: this.publicSnapshot(now).slots,
    };
  }

  private topBid(slotId: SlotId): Bid | null {
    let best: Bid | null = null;
    for (const bid of this.bids) {
      if (bid.slotId !== slotId || bid.status === "rejected") continue;
      if (!best || bid.amountUsd > best.amountUsd) best = bid;
    }
    return best;
  }

  private allow(ip: string, now: number): boolean {
    const recent = (this.hits.get(ip) ?? []).filter((at) => now - at < BID_WINDOW_MS);
    if (recent.length >= BID_LIMIT) {
      this.hits.set(ip, recent);
      return false;
    }
    recent.push(now);
    this.hits.set(ip, recent);
    if (this.hits.size > 20_000) this.hits.clear();
    return true;
  }

  private sweep(now: number): void {
    let changed = false;
    for (const [id, slot] of this.active) {
      if (Date.parse(slot.expiresAt) <= now) {
        this.active.delete(id);
        changed = true;
      }
    }
    if (changed) this.persist();
  }

  private persist(): void {
    if (!this.dir) return;
    const dir = this.dir;
    const payload = JSON.stringify({ bids: this.bids, active: [...this.active.values()] });
    this.writing = this.writing.then(async () => {
      try {
        await mkdir(dir, { recursive: true });
        const file = path.join(dir, "sponsors.json");
        const tmp = path.join(dir, `sponsors.${process.pid}.${Date.now()}.tmp`);
        await writeFile(tmp, payload);
        await rename(tmp, file);
      } catch {
        /* ephemeral filesystem */
      }
    });
  }
}

function parseBid(
  body: unknown,
  minimumFor: (slotId: SlotId) => number,
): { ok: true; value: Omit<Bid, "id" | "createdAt" | "status"> } | { ok: false; status: number; error: string } {
  if (!body || typeof body !== "object" || Array.isArray(body)) return { ok: false, status: 400, error: "Send a JSON bid." };
  const input = body as Record<string, unknown>;
  if (!isSlotId(input.slotId)) return { ok: false, status: 400, error: "Pick one of the listed slots." };
  const brandName = bounded(input.brandName, 32, true);
  if (!brandName) return { ok: false, status: 400, error: "Brand name is required (32 characters max)." };
  const tagline = bounded(input.tagline, 56, false);
  if (tagline == null) return { ok: false, status: 400, error: "Tagline must be 56 characters or fewer." };
  const url = cleanUrl(input.url);
  if (!url) return { ok: false, status: 400, error: "Website must be an http or https link." };
  if (typeof input.amountUsd !== "number" || !Number.isInteger(input.amountUsd)) {
    return { ok: false, status: 400, error: "Bid amount must be a whole number of dollars." };
  }
  const minimum = minimumFor(input.slotId);
  if (input.amountUsd < minimum) return { ok: false, status: 400, error: `Bid at least $${minimum} for this slot.` };
  if (input.paymentMethod !== "crypto" && input.paymentMethod !== "card") {
    return { ok: false, status: 400, error: "Choose crypto or card." };
  }
  const contact = bounded(input.contact, 80, true);
  if (!contact) return { ok: false, status: 400, error: "Leave an X handle, Telegram, or email (80 characters max)." };
  return {
    ok: true,
    value: {
      slotId: input.slotId,
      brandName,
      tagline,
      url,
      amountUsd: input.amountUsd,
      paymentMethod: input.paymentMethod,
      contact,
    },
  };
}

function isStoredBid(value: unknown): value is Bid {
  if (!value || typeof value !== "object") return false;
  const bid = value as Partial<Bid>;
  return (
    typeof bid.id === "string" &&
    isSlotId(bid.slotId) &&
    typeof bid.brandName === "string" &&
    typeof bid.tagline === "string" &&
    typeof bid.url === "string" &&
    typeof bid.amountUsd === "number" &&
    (bid.paymentMethod === "crypto" || bid.paymentMethod === "card") &&
    typeof bid.contact === "string" &&
    typeof bid.createdAt === "string" &&
    (bid.status === "pending" || bid.status === "approved" || bid.status === "rejected")
  );
}

function isStoredActive(value: unknown): value is ActiveSponsor {
  if (!value || typeof value !== "object") return false;
  const item = value as Partial<ActiveSponsor>;
  return (
    isSlotId(item.slotId) &&
    typeof item.bidId === "string" &&
    typeof item.brandName === "string" &&
    typeof item.tagline === "string" &&
    typeof item.url === "string" &&
    typeof item.activatedAt === "string" &&
    typeof item.expiresAt === "string"
  );
}

function presentedKey(req: IncomingMessage): string {
  const header = req.headers["x-admin-key"];
  if (typeof header === "string" && header) return header;
  const authorization = req.headers.authorization;
  if (typeof authorization === "string" && authorization.startsWith("Bearer ")) return authorization.slice("Bearer ".length);
  return "";
}

export function adminAuthorized(req: IncomingMessage, key: string): boolean {
  const presented = Buffer.from(presentedKey(req));
  const expected = Buffer.from(key);
  if (presented.length !== expected.length) {
    timingSafeEqual(expected, expected);
    return false;
  }
  return timingSafeEqual(presented, expected);
}

function guard(req: Request, res: Response, adminKey: string | undefined): boolean {
  if (!adminKey) {
    res.status(503).json({ error: "Sponsor admin is not configured." });
    return false;
  }
  if (!adminAuthorized(req, adminKey)) {
    res.status(401).json({ error: "Unauthorized." });
    return false;
  }
  return true;
}

export function attachSponsors(app: Express, board: SponsorBoard, options?: { adminKey?: string }): void {
  const json = express.json({ limit: "8kb" });
  const adminKey = options?.adminKey || undefined;

  app.get("/api/sponsors", (req, res) => {
    sendEncoded(req, res, JSON.stringify(board.publicSnapshot()), "application/json; charset=utf-8", "no-store");
  });

  app.post("/api/sponsors/bid", json, (req, res) => {
    const result = board.placeBid(clientAddress(req), req.body);
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.status(201).json({
      ok: true,
      bid: {
        id: result.bid.id,
        slotId: result.bid.slotId,
        brandName: result.bid.brandName,
        tagline: result.bid.tagline,
        url: result.bid.url,
        amountUsd: result.bid.amountUsd,
        paymentMethod: result.bid.paymentMethod,
        createdAt: result.bid.createdAt,
        status: result.bid.status,
      },
    });
  });

  app.get("/sponsor", (req, res) => {
    sendEncoded(req, res, htmlForClient(SPONSOR_HTML), "text/html; charset=utf-8", "no-store");
  });

  app.get("/sponsor-admin", (req, res) => {
    sendEncoded(req, res, htmlForClient(ADMIN_HTML), "text/html; charset=utf-8", "no-store");
  });

  app.get("/api/admin/sponsors", (req, res) => {
    if (!guard(req, res, adminKey)) return;
    res.setHeader("Cache-Control", "no-store");
    res.json(board.adminSnapshot());
  });

  app.post("/api/admin/sponsors/:bidId/approve", json, (req, res) => {
    if (!guard(req, res, adminKey)) return;
    const body = req.body as { durationHours?: unknown } | undefined;
    const hours = body && typeof body === "object" && "durationHours" in body ? body.durationHours : 24;
    if (typeof hours !== "number") {
      res.status(400).json({ error: "Duration must be a whole number of hours from 1 to 168." });
      return;
    }
    const result = board.approve(req.params.bidId, hours);
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.json({ ok: true, active: board.publicSnapshot().active });
  });

  app.post("/api/admin/sponsors/:bidId/reject", (req, res) => {
    if (!guard(req, res, adminKey)) return;
    const result = board.reject(req.params.bidId);
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.json({ ok: true });
  });

  app.post("/api/admin/sponsors/slots/:slotId/clear", (req, res) => {
    if (!guard(req, res, adminKey)) return;
    const result = board.clearSlot(req.params.slotId);
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.json({ ok: true });
  });
}
