import { createHash, randomBytes, scrypt as scryptCb, timingSafeEqual } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import type { IncomingMessage } from "node:http";
import path from "node:path";
import type { Express, Request, Response } from "express";
import express from "express";
import { applyStreak, visibleStreak, type StreakState } from "../shared/streak.js";
import { clientAddress } from "./stats.js";

function scrypt(password: string, salt: Buffer, keylen: number, opts: { N: number; r: number; p: number }): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scryptCb(password, salt, keylen, opts, (err, derived) => {
      if (err) reject(err);
      else resolve(derived);
    });
  });
}

const COOKIE = "hh_session";
const SESSION_MS = 30 * 24 * 60 * 60 * 1000;
const SCRYPT_N = 16384;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const SCRYPT_KEYLEN = 64;
const MAX_ACCOUNTS = 20_000;
const MAX_SESSIONS = 40_000;
const MAX_IMPORTS = 40;
const EMAIL_MAX = 254;
const PASSWORD_MIN = 8;
const PASSWORD_MAX = 128;
const AUTH_WINDOW_MS = 15 * 60 * 1000;
const AUTH_EMAIL_LIMIT = 8;
const AUTH_NET_LIMIT = 20;
const ROUND_GAP_MS = 4_000;
const ROUND_DAY_CAP = 200;
const SAVE_MS = 15_000;

export type AccountProgress = {
  streak: StreakState | null;
  roundsPlayed: number;
  visibleStreak: number;
};

type StoredAccount = {
  id: string;
  email: string;
  password: string;
  createdAt: string;
  streak: StreakState | null;
  roundsPlayed: number;
  imports: Record<string, number>;
  lastRoundAt: number;
  roundsOnDay: { day: string; count: number } | null;
};

type StoredSession = {
  tokenHash: string;
  accountId: string;
  expiresAt: number;
};

type SavedAccounts = {
  accounts: StoredAccount[];
  sessions: StoredSession[];
};

type GuestCarry = {
  clientId: string;
  roundsPlayed: number;
  streak: StreakState | null;
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const CLIENT_RE = /^[A-Za-z0-9._:-]{8,80}$/;

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function networkKey(req: IncomingMessage): string {
  return createHash("sha256").update(`acct|${clientAddress(req)}`).digest("hex").slice(0, 16);
}

function normalizeEmail(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const email = value.trim().toLowerCase();
  if (email.length < 3 || email.length > EMAIL_MAX || !EMAIL_RE.test(email)) return null;
  return email;
}

function readPassword(value: unknown): string | null {
  if (typeof value !== "string") return null;
  if (value.length < PASSWORD_MIN || value.length > PASSWORD_MAX) return null;
  return value;
}

function readDay(value: unknown): string | null {
  return typeof value === "string" && DAY_RE.test(value) ? value : null;
}

function readClientId(value: unknown): string | null {
  return typeof value === "string" && CLIENT_RE.test(value) ? value : null;
}

function readCount(value: unknown): number | null {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value < 1_000_000 ? value : null;
}

function readStreak(value: unknown): StreakState | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Partial<StreakState>;
  const count = readCount(row.count);
  const lastDay = readDay(row.lastDay);
  if (count == null || count < 1 || !lastDay) return null;
  return { count, lastDay };
}

function readCarry(body: unknown): GuestCarry | null {
  if (!body || typeof body !== "object") return null;
  const row = body as Record<string, unknown>;
  const clientId = readClientId(row.clientId);
  if (!clientId) return null;
  const roundsPlayed = readCount(row.roundsPlayed) ?? 0;
  return { clientId, roundsPlayed, streak: readStreak(row.streak) };
}

function mergeStreak(account: StreakState | null, local: StreakState | null): StreakState | null {
  if (!account) return local;
  if (!local) return account;
  if (local.lastDay > account.lastDay) return local;
  if (account.lastDay > local.lastDay) return account;
  return local.count > account.count ? local : account;
}

async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const hash = await scrypt(password, salt, SCRYPT_KEYLEN, { N: SCRYPT_N, r: SCRYPT_R, p: SCRYPT_P });
  return `scrypt$${SCRYPT_N}$${SCRYPT_R}$${SCRYPT_P}$${salt.toString("base64")}$${hash.toString("base64")}`;
}

async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const parts = stored.split("$");
  if (parts.length !== 6 || parts[0] !== "scrypt") return false;
  const n = Number(parts[1]);
  const r = Number(parts[2]);
  const p = Number(parts[3]);
  if (![n, r, p].every((item) => Number.isInteger(item) && item > 0)) return false;
  let salt: Buffer;
  let expected: Buffer;
  try {
    salt = Buffer.from(parts[4] ?? "", "base64");
    expected = Buffer.from(parts[5] ?? "", "base64");
  } catch {
    return false;
  }
  if (salt.length < 8 || expected.length < 16) return false;
  const actual = await scrypt(password, salt, expected.length, { N: n, r, p });
  if (actual.length !== expected.length) return false;
  return timingSafeEqual(actual, expected);
}

function cookieValue(req: IncomingMessage, name: string): string {
  const raw = req.headers.cookie;
  if (!raw) return "";
  for (const part of raw.split(";")) {
    const trimmed = part.trim();
    const eq = trimmed.indexOf("=");
    if (eq < 1) continue;
    if (trimmed.slice(0, eq) === name) return decodeURIComponent(trimmed.slice(eq + 1));
  }
  return "";
}

function requestHost(req: IncomingMessage): string {
  const forwarded = req.headers["x-forwarded-host"];
  const host = Array.isArray(forwarded) ? forwarded[0] : forwarded;
  return (host || req.headers.host || "").split(",")[0]?.trim() ?? "";
}

function sameOrigin(req: IncomingMessage): boolean {
  const origin = req.headers.origin;
  if (!origin) return true;
  try {
    return new URL(origin).host === requestHost(req);
  } catch {
    return false;
  }
}

function wantsSecureCookie(req: IncomingMessage): boolean {
  const proto = req.headers["x-forwarded-proto"];
  const value = Array.isArray(proto) ? proto[0] : proto;
  if (typeof value === "string" && value.split(",")[0]?.trim() === "https") return true;
  return Boolean((req.socket as { encrypted?: boolean }).encrypted);
}

function setSessionCookie(req: Request, res: Response, token: string, maxAgeSec: number): void {
  const parts = [
    `${COOKIE}=${encodeURIComponent(token)}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${maxAgeSec}`,
  ];
  if (wantsSecureCookie(req)) parts.push("Secure");
  res.setHeader("Set-Cookie", parts.join("; "));
}

function publicProgress(account: StoredAccount, today: string): AccountProgress {
  return {
    streak: account.streak,
    roundsPlayed: account.roundsPlayed,
    visibleStreak: visibleStreak(account.streak, today),
  };
}

class AttemptLimit {
  private readonly hits = new Map<string, number[]>();

  allow(key: string, now: number, limit: number, windowMs: number): boolean {
    const recent = (this.hits.get(key) ?? []).filter((at) => now - at < windowMs);
    if (recent.length >= limit) {
      this.hits.set(key, recent);
      return false;
    }
    recent.push(now);
    this.hits.set(key, recent);
    if (this.hits.size > 20_000) {
      const oldest = this.hits.keys().next().value;
      if (oldest) this.hits.delete(oldest);
    }
    return true;
  }
}

export class AccountStore {
  private accounts = new Map<string, StoredAccount>();
  private byEmail = new Map<string, string>();
  private sessions = new Map<string, StoredSession>();
  private dirty = false;
  private writing: Promise<void> = Promise.resolve();
  private autosave?: ReturnType<typeof setInterval>;
  private dummyHash = "";
  readonly limits = new AttemptLimit();

  constructor(private readonly dir: string | null) {}

  async load(): Promise<void> {
    this.dummyHash = await hashPassword(randomBytes(12).toString("hex"));
    if (!this.dir) return;
    try {
      const raw = await readFile(path.join(this.dir, "accounts.json"), "utf8");
      this.applySaved(JSON.parse(raw) as Partial<SavedAccounts>);
      this.dirty = false;
    } catch {
      /* first boot or unreadable file */
    }
  }

  startAutosave(): void {
    if (this.autosave || !this.dir) return;
    this.autosave = setInterval(() => {
      void this.flush();
    }, SAVE_MS);
    this.autosave.unref?.();
  }

  flush(): Promise<void> {
    if (!this.dir || !this.dirty) return this.writing;
    this.dirty = false;
    const payload = JSON.stringify(this.saved());
    const dir = this.dir;
    this.writing = this.writing.then(async () => {
      try {
        await mkdir(dir, { recursive: true });
        const tmp = path.join(dir, `accounts.${process.pid}.${Date.now()}.tmp`);
        await writeFile(tmp, payload);
        await rename(tmp, path.join(dir, "accounts.json"));
      } catch {
        this.dirty = true;
      }
    });
    return this.writing;
  }

  savedHasPlainPassword(sample: string): boolean {
    return JSON.stringify(this.saved()).includes(sample);
  }

  async signup(
    emailRaw: unknown,
    passwordRaw: unknown,
    carry: GuestCarry | null,
    today: string,
  ): Promise<{ ok: true; token: string; email: string; progress: AccountProgress } | { ok: false; status: number; error: string }> {
    const email = normalizeEmail(emailRaw);
    const password = readPassword(passwordRaw);
    if (!email || !password) {
      return { ok: false, status: 400, error: "Use a valid email and a password of at least 8 characters." };
    }
    if (this.byEmail.has(email)) {
      return { ok: false, status: 409, error: "That email already has an account. Log in instead." };
    }
    if (this.accounts.size >= MAX_ACCOUNTS) {
      return { ok: false, status: 503, error: "New accounts are paused right now." };
    }
    const account: StoredAccount = {
      id: crypto.randomUUID(),
      email,
      password: await hashPassword(password),
      createdAt: new Date().toISOString(),
      streak: null,
      roundsPlayed: 0,
      imports: {},
      lastRoundAt: 0,
      roundsOnDay: null,
    };
    this.attachCarry(account, carry);
    this.accounts.set(account.id, account);
    this.byEmail.set(email, account.id);
    const token = this.issueSession(account.id);
    this.dirty = true;
    return { ok: true, token, email, progress: publicProgress(account, today) };
  }

  async login(
    emailRaw: unknown,
    passwordRaw: unknown,
    carry: GuestCarry | null,
    today: string,
  ): Promise<{ ok: true; token: string; email: string; progress: AccountProgress } | { ok: false; status: number; error: string }> {
    const email = normalizeEmail(emailRaw);
    const password = typeof passwordRaw === "string" ? passwordRaw : "";
    if (!email || password.length < 1 || password.length > PASSWORD_MAX) {
      return { ok: false, status: 400, error: "Email or password is wrong." };
    }
    const id = this.byEmail.get(email);
    const account = id ? this.accounts.get(id) : undefined;
    const matched = await verifyPassword(password, account?.password ?? this.dummyHash);
    if (!account || !matched) {
      return { ok: false, status: 401, error: "Email or password is wrong." };
    }
    this.attachCarry(account, carry);
    const token = this.issueSession(account.id);
    this.dirty = true;
    return { ok: true, token, email: account.email, progress: publicProgress(account, today) };
  }

  me(token: string, today: string): { email: string; progress: AccountProgress } | null {
    const account = this.accountForToken(token);
    if (!account) return null;
    return { email: account.email, progress: publicProgress(account, today) };
  }

  logout(token: string): void {
    const hash = hashToken(token);
    if (this.sessions.delete(hash)) this.dirty = true;
  }

  recordRound(
    token: string,
    today: string,
    clientId: string | null,
    now = Date.now(),
  ): { ok: true; progress: AccountProgress; milestone: number | null } | { ok: false; status: number; error: string } {
    const account = this.accountForToken(token);
    if (!account) return { ok: false, status: 401, error: "Log in to save progress." };
    if (!DAY_RE.test(today)) return { ok: false, status: 400, error: "A calendar day is required." };
    if (account.lastRoundAt && now - account.lastRoundAt < ROUND_GAP_MS) {
      return { ok: true, progress: publicProgress(account, today), milestone: null };
    }
    const dayCount = account.roundsOnDay?.day === today ? account.roundsOnDay.count : 0;
    if (dayCount >= ROUND_DAY_CAP) {
      return { ok: false, status: 429, error: "Too many saved rounds today." };
    }
    const applied = applyStreak(account.streak, today);
    account.streak = applied.state;
    account.roundsPlayed += 1;
    account.lastRoundAt = now;
    account.roundsOnDay = { day: today, count: dayCount + 1 };
    if (clientId) account.imports[clientId] = Math.max(account.imports[clientId] ?? 0, account.roundsPlayed);
    this.dirty = true;
    return { ok: true, progress: publicProgress(account, today), milestone: applied.milestone };
  }

  private attachCarry(account: StoredAccount, carry: GuestCarry | null): void {
    if (!carry) return;
    const already = account.imports[carry.clientId] ?? 0;
    const delta = Math.max(0, carry.roundsPlayed - already);
    if (delta > 0) account.roundsPlayed += delta;
    account.streak = mergeStreak(account.streak, carry.streak);
    account.imports[carry.clientId] = Math.max(already, carry.roundsPlayed, account.roundsPlayed);
    const keys = Object.keys(account.imports);
    if (keys.length > MAX_IMPORTS) {
      for (const key of keys.slice(0, keys.length - MAX_IMPORTS)) delete account.imports[key];
    }
  }

  private issueSession(accountId: string): string {
    this.pruneSessions();
    if (this.sessions.size >= MAX_SESSIONS) {
      const first = this.sessions.keys().next().value;
      if (first) this.sessions.delete(first);
    }
    const token = randomBytes(32).toString("base64url");
    const tokenHash = hashToken(token);
    this.sessions.set(tokenHash, { tokenHash, accountId, expiresAt: Date.now() + SESSION_MS });
    return token;
  }

  private accountForToken(token: string): StoredAccount | null {
    if (!token) return null;
    const session = this.sessions.get(hashToken(token));
    if (!session) return null;
    if (session.expiresAt <= Date.now()) {
      this.sessions.delete(session.tokenHash);
      this.dirty = true;
      return null;
    }
    return this.accounts.get(session.accountId) ?? null;
  }

  private pruneSessions(now = Date.now()): void {
    for (const [hash, session] of this.sessions) {
      if (session.expiresAt <= now) this.sessions.delete(hash);
    }
  }

  private saved(): SavedAccounts {
    this.pruneSessions();
    return {
      accounts: [...this.accounts.values()],
      sessions: [...this.sessions.values()],
    };
  }

  private applySaved(saved: Partial<SavedAccounts>): void {
    this.accounts.clear();
    this.byEmail.clear();
    this.sessions.clear();
    for (const row of saved.accounts ?? []) {
      if (!row || typeof row !== "object") continue;
      const email = normalizeEmail(row.email);
      if (!email || typeof row.id !== "string" || typeof row.password !== "string" || !row.password.startsWith("scrypt$")) continue;
      const roundsPlayed = readCount(row.roundsPlayed) ?? 0;
      const imports: Record<string, number> = {};
      if (row.imports && typeof row.imports === "object") {
        for (const [key, value] of Object.entries(row.imports)) {
          const count = readCount(value);
          if (CLIENT_RE.test(key) && count != null) imports[key] = count;
        }
      }
      const account: StoredAccount = {
        id: row.id,
        email,
        password: row.password,
        createdAt: typeof row.createdAt === "string" ? row.createdAt : new Date().toISOString(),
        streak: readStreak(row.streak),
        roundsPlayed,
        imports,
        lastRoundAt: typeof row.lastRoundAt === "number" ? row.lastRoundAt : 0,
        roundsOnDay:
          row.roundsOnDay && readDay(row.roundsOnDay.day) && readCount(row.roundsOnDay.count) != null
            ? { day: row.roundsOnDay.day, count: row.roundsOnDay.count }
            : null,
      };
      this.accounts.set(account.id, account);
      this.byEmail.set(email, account.id);
    }
    const now = Date.now();
    for (const session of saved.sessions ?? []) {
      if (!session || typeof session.tokenHash !== "string" || typeof session.accountId !== "string") continue;
      if (typeof session.expiresAt !== "number" || session.expiresAt <= now) continue;
      if (!this.accounts.has(session.accountId)) continue;
      this.sessions.set(session.tokenHash, session);
    }
  }
}

function todayFrom(body: unknown, fallback = new Date()): string {
  if (body && typeof body === "object") {
    const day = readDay((body as { today?: unknown }).today);
    if (day) return day;
  }
  const y = fallback.getFullYear();
  const m = String(fallback.getMonth() + 1).padStart(2, "0");
  const d = String(fallback.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function rejectCrossOrigin(req: Request, res: Response): boolean {
  if (sameOrigin(req)) return false;
  res.status(403).json({ error: "Forbidden." });
  return true;
}

function limited(store: AccountStore, req: Request, email: string | null): boolean {
  const now = Date.now();
  const netOk = store.limits.allow(`net:${networkKey(req)}`, now, AUTH_NET_LIMIT, AUTH_WINDOW_MS);
  const emailOk = email ? store.limits.allow(`email:${email}`, now, AUTH_EMAIL_LIMIT, AUTH_WINDOW_MS) : true;
  return !netOk || !emailOk;
}

export function attachAccounts(app: Express, store: AccountStore): void {
  const json = express.json({ limit: "8kb" });

  app.get("/api/account/me", (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    const today = todayFrom({ today: typeof req.query.today === "string" ? req.query.today : undefined });
    const me = store.me(cookieValue(req, COOKIE), today);
    if (!me) {
      res.json({ signedIn: false });
      return;
    }
    res.json({ signedIn: true, email: me.email, progress: me.progress });
  });

  app.post("/api/account/signup", json, async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    if (rejectCrossOrigin(req, res)) return;
    const email = normalizeEmail(req.body?.email);
    if (limited(store, req, email)) {
      res.status(429).json({ error: "Too many attempts. Try again in a few minutes." });
      return;
    }
    const result = await store.signup(req.body?.email, req.body?.password, readCarry(req.body), todayFrom(req.body));
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    setSessionCookie(req, res, result.token, Math.floor(SESSION_MS / 1000));
    void store.flush();
    res.json({ signedIn: true, email: result.email, progress: result.progress });
  });

  app.post("/api/account/login", json, async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    if (rejectCrossOrigin(req, res)) return;
    const email = normalizeEmail(req.body?.email);
    if (limited(store, req, email)) {
      res.status(429).json({ error: "Too many attempts. Try again in a few minutes." });
      return;
    }
    const result = await store.login(req.body?.email, req.body?.password, readCarry(req.body), todayFrom(req.body));
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    setSessionCookie(req, res, result.token, Math.floor(SESSION_MS / 1000));
    void store.flush();
    res.json({ signedIn: true, email: result.email, progress: result.progress });
  });

  app.post("/api/account/logout", json, (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    if (rejectCrossOrigin(req, res)) return;
    store.logout(cookieValue(req, COOKIE));
    setSessionCookie(req, res, "", 0);
    void store.flush();
    res.json({ signedIn: false });
  });

  app.post("/api/account/round", json, (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    if (rejectCrossOrigin(req, res)) return;
    const today = todayFrom(req.body);
    const result = store.recordRound(cookieValue(req, COOKIE), today, readClientId(req.body?.clientId));
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    void store.flush();
    res.json({ progress: result.progress, milestone: result.milestone });
  });
}
