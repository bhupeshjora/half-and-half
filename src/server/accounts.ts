import { createHash, createHmac, randomBytes, randomInt, scrypt as scryptCb, timingSafeEqual } from "node:crypto";
import { mkdir, open, readFile, rename, stat } from "node:fs/promises";
import type { IncomingMessage } from "node:http";
import path from "node:path";
import type { Express, Request, Response } from "express";
import express from "express";
import { applyStreak, visibleStreak, type StreakState } from "../shared/streak.js";
import { emailConfigured, sendAccountCode } from "./accountMail.js";
import { loadGoogleKeys, verifyGoogleIdToken, type GoogleIdentity } from "./googleAuth.js";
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
/** 100k compact account rows plus a backup stay well under a 1 GB disk. */
export const MAX_ACCOUNTS = 100_000;
const MAX_SESSIONS = 40_000;
const MAX_PENDING = 5_000;
const MAX_IMPORTS = 40;
const EMAIL_MAX = 254;
const PASSWORD_MIN = 8;
const PASSWORD_MAX = 128;
const AUTH_WINDOW_MS = 15 * 60 * 1000;
const AUTH_EMAIL_LIMIT = 8;
const AUTH_NET_LIMIT = 20;
const OTP_SEND_EMAIL_LIMIT = 3;
const OTP_SEND_NET_LIMIT = 8;
const OTP_TTL_MS = 10 * 60 * 1000;
const OTP_MAX_ATTEMPTS = 5;
const ROUND_GAP_MS = 4_000;
const ROUND_DAY_CAP = 200;
const SAVE_MS = 15_000;

export type AccountProgress = {
  streak: StreakState | null;
  roundsPlayed: number;
  visibleStreak: number;
};

export type AccountRuntime = {
  available: boolean;
  reason: string | null;
  googleClientId: string | null;
  emailSignup: boolean;
};

type StoredAccount = {
  id: string;
  email: string;
  emailVerified: boolean;
  password: string | null;
  googleSub: string | null;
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

type PendingSignup = {
  email: string;
  password: string;
  codeHash: string;
  expiresAt: number;
  attempts: number;
  carry: GuestCarry | null;
};

type PendingReset = {
  email: string;
  codeHash: string;
  expiresAt: number;
  attempts: number;
};

type SavedAccounts = {
  accounts: StoredAccount[];
  sessions: StoredSession[];
  pending: PendingSignup[];
};

type GuestCarry = {
  clientId: string;
  roundsPlayed: number;
  streak: StreakState | null;
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const CLIENT_RE = /^[A-Za-z0-9._:-]{8,80}$/;
const CODE_RE = /^\d{6}$/;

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

function hashesEqual(left: string, right: string): boolean {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

function cookieValue(req: IncomingMessage, name: string): string {
  const raw = req.headers.cookie;
  if (!raw) return "";
  for (const part of raw.split(";")) {
    const trimmed = part.trim();
    const eq = trimmed.indexOf("=");
    if (eq < 1) continue;
    if (trimmed.slice(0, eq) !== name) continue;
    try {
      return decodeURIComponent(trimmed.slice(eq + 1));
    } catch {
      return "";
    }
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
  if (!origin) return false;
  try {
    return new URL(origin).host === requestHost(req);
  } catch {
    return false;
  }
}

function wantsSecureCookie(req: IncomingMessage): boolean {
  if (process.env.NODE_ENV === "production") return true;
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

async function writeDurable(file: string, payload: string): Promise<void> {
  const dir = path.dirname(file);
  await mkdir(dir, { recursive: true });
  const tmp = path.join(dir, `${path.basename(file)}.${process.pid}.${Date.now()}.tmp`);
  const handle = await open(tmp, "w", 0o600);
  try {
    await handle.writeFile(payload);
    await handle.sync();
  } finally {
    await handle.close();
  }
  await rename(tmp, file);
  try {
    const dirHandle = await open(dir, "r");
    try {
      await dirHandle.sync();
    } finally {
      await dirHandle.close();
    }
  } catch {
    /* directory fsync is best-effort on platforms that reject it */
  }
}

export async function inspectAccountStorage(
  dir: string,
  env: NodeJS.ProcessEnv = process.env,
): Promise<{ durable: boolean; reason: string | null }> {
  if (env.NODE_ENV !== "production") return { durable: true, reason: null };
  if (!env.DATA_DIR?.trim()) {
    return { durable: false, reason: "DATA_DIR is not set, so account files would be wiped on restart." };
  }
  try {
    await mkdir(dir, { recursive: true });
    const here = await stat(dir);
    const root = await stat("/");
    if (here.dev === root.dev && env.ACCOUNT_DURABLE_STORAGE !== "1") {
      return {
        durable: false,
        reason: "DATA_DIR is on the ephemeral filesystem. Mount a persistent disk and point DATA_DIR at it.",
      };
    }
    return { durable: true, reason: null };
  } catch {
    return { durable: false, reason: "DATA_DIR is not writable." };
  }
}

class AttemptLimit {
  private readonly hits = new Map<string, number[]>();
  private dirty = false;
  private writing: Promise<void> = Promise.resolve();

  constructor(private readonly file: string | null) {}

  async load(): Promise<void> {
    if (!this.file) return;
    try {
      const raw = JSON.parse(await readFile(this.file, "utf8")) as { hits?: Record<string, unknown> };
      const now = Date.now();
      for (const [key, value] of Object.entries(raw.hits ?? {})) {
        if (!/^[a-f0-9]{64}$/.test(key) || !Array.isArray(value)) continue;
        const times = value.filter((item): item is number => typeof item === "number" && now - item < AUTH_WINDOW_MS);
        if (times.length) this.hits.set(key, times.slice(-20));
      }
    } catch {
      /* first boot or unreadable limits */
    }
  }

  allow(key: string, now: number, limit: number, windowMs: number): boolean {
    const hashed = createHash("sha256").update(key).digest("hex");
    const recent = (this.hits.get(hashed) ?? []).filter((at) => now - at < windowMs);
    if (recent.length >= limit) {
      this.hits.set(hashed, recent);
      return false;
    }
    recent.push(now);
    this.hits.set(hashed, recent);
    if (this.hits.size > 20_000) {
      const oldest = this.hits.keys().next().value;
      if (oldest) this.hits.delete(oldest);
    }
    this.dirty = true;
    void this.flush();
    return true;
  }

  flush(): Promise<void> {
    if (!this.file || !this.dirty) return this.writing;
    this.dirty = false;
    const payload = JSON.stringify({ hits: Object.fromEntries(this.hits) });
    const file = this.file;
    this.writing = this.writing.then(async () => {
      try {
        await writeDurable(file, payload);
      } catch {
        this.dirty = true;
      }
    });
    return this.writing;
  }
}

export class AccountStore {
  private accounts = new Map<string, StoredAccount>();
  private byEmail = new Map<string, string>();
  private byGoogle = new Map<string, string>();
  private sessions = new Map<string, StoredSession>();
  private pending = new Map<string, PendingSignup>();
  private resets = new Map<string, PendingReset>();
  private otpSecret = randomBytes(32).toString("hex");
  private dirty = false;
  private writing: Promise<void> = Promise.resolve();
  private autosave?: ReturnType<typeof setInterval>;
  private dummyHash = "";
  readonly limits: AttemptLimit;

  constructor(
    private readonly dir: string | null,
    readonly runtime: AccountRuntime = {
      available: true,
      reason: null,
      googleClientId: process.env.GOOGLE_CLIENT_ID?.trim() || null,
      emailSignup: emailConfigured(),
    },
  ) {
    this.limits = new AttemptLimit(dir ? path.join(dir, "account-limits.json") : null);
  }

  async load(): Promise<void> {
    this.dummyHash = await hashPassword(randomBytes(12).toString("hex"));
    await this.limits.load();
    if (!this.dir) return;
    const file = path.join(this.dir, "accounts.json");
    const backup = path.join(this.dir, "accounts.json.bak");
    for (const candidate of [file, backup]) {
      try {
        const raw = await readFile(candidate, "utf8");
        this.applySaved(JSON.parse(raw) as Partial<SavedAccounts>);
        this.dirty = candidate !== file;
        return;
      } catch {
        /* try backup, then start empty */
      }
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
    const limits = this.limits.flush();
    if (!this.dir || !this.dirty) return Promise.all([this.writing, limits]).then(() => undefined);
    this.dirty = false;
    const payload = JSON.stringify(this.saved());
    const dir = this.dir;
    this.writing = this.writing.then(async () => {
      try {
        const file = path.join(dir, "accounts.json");
        try {
          const previous = await readFile(file, "utf8");
          await writeDurable(path.join(dir, "accounts.json.bak"), previous);
        } catch {
          /* first write has no previous file */
        }
        await writeDurable(file, payload);
      } catch {
        this.dirty = true;
      }
    });
    return Promise.all([this.writing, limits]).then(() => undefined);
  }

  savedSnapshot(): string {
    return JSON.stringify(this.saved());
  }

  async startSignup(
    emailRaw: unknown,
    passwordRaw: unknown,
    carry: GuestCarry | null,
    now = Date.now(),
  ): Promise<{ ok: true; code: string | null } | { ok: false; status: number; error: string }> {
    const email = normalizeEmail(emailRaw);
    const password = readPassword(passwordRaw);
    if (!email || !password) {
      return { ok: false, status: 400, error: "Use a valid email and a password of at least 8 characters." };
    }
    const existing = this.accountByEmail(email);
    if (existing?.emailVerified) {
      return { ok: true, code: null };
    }
    if (this.accounts.size >= MAX_ACCOUNTS) {
      return { ok: false, status: 503, error: "New accounts are paused right now." };
    }
    this.prunePending(now);
    if (this.pending.size >= MAX_PENDING && !this.pending.has(email)) {
      return { ok: false, status: 503, error: "New accounts are paused right now." };
    }
    const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
    this.pending.set(email, {
      email,
      password: await hashPassword(password),
      codeHash: this.hashCode(email, code),
      expiresAt: now + OTP_TTL_MS,
      attempts: 0,
      carry,
    });
    this.dirty = true;
    return { ok: true, code };
  }

  async verifySignup(
    emailRaw: unknown,
    codeRaw: unknown,
    carry: GuestCarry | null,
    today: string,
    now = Date.now(),
  ): Promise<{ ok: true; token: string; email: string; progress: AccountProgress } | { ok: false; status: number; error: string }> {
    const email = normalizeEmail(emailRaw);
    const code = typeof codeRaw === "string" ? codeRaw.trim() : "";
    if (!email || !CODE_RE.test(code)) {
      return { ok: false, status: 400, error: "That code is wrong or expired." };
    }
    const pending = this.pending.get(email);
    if (!pending || pending.expiresAt <= now) {
      if (pending) this.pending.delete(email);
      this.dirty = true;
      return { ok: false, status: 400, error: "That code is wrong or expired." };
    }
    pending.attempts += 1;
    this.dirty = true;
    if (pending.attempts > OTP_MAX_ATTEMPTS) {
      this.pending.delete(email);
      return { ok: false, status: 429, error: "Too many code attempts. Request a new code." };
    }
    if (!hashesEqual(pending.codeHash, this.hashCode(email, code))) {
      if (pending.attempts >= OTP_MAX_ATTEMPTS) this.pending.delete(email);
      return { ok: false, status: 400, error: "That code is wrong or expired." };
    }
    this.pending.delete(email);
    const existing = this.accountByEmail(email);
    if (existing?.emailVerified) {
      return { ok: false, status: 409, error: "That email already has an account. Log in instead." };
    }
    const account = existing ?? this.createAccount(email);
    account.emailVerified = true;
    account.password = pending.password;
    this.attachCarry(account, carry ?? pending.carry);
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
    const account = this.accountByEmail(email);
    const matched = await verifyPassword(password, account?.password ?? this.dummyHash);
    if (!account || !account.emailVerified || !account.password || !matched) {
      return { ok: false, status: 401, error: "Email or password is wrong." };
    }
    this.attachCarry(account, carry);
    const token = this.issueSession(account.id);
    this.dirty = true;
    return { ok: true, token, email: account.email, progress: publicProgress(account, today) };
  }

  googleSignIn(
    identity: GoogleIdentity,
    carry: GuestCarry | null,
    today: string,
  ): { ok: true; token: string; email: string; progress: AccountProgress } | { ok: false; status: number; error: string } {
    const bySub = this.byGoogle.get(identity.sub);
    if (bySub) {
      const account = this.accounts.get(bySub);
      if (!account || !account.emailVerified) {
        return { ok: false, status: 401, error: "Could not sign in with Google." };
      }
      this.attachCarry(account, carry);
      const token = this.issueSession(account.id);
      this.dirty = true;
      return { ok: true, token, email: account.email, progress: publicProgress(account, today) };
    }
    const existing = this.accountByEmail(identity.email);
    if (existing && !existing.emailVerified) {
      return { ok: false, status: 409, error: "Verify that email with a code before linking Google." };
    }
    if (existing?.googleSub && existing.googleSub !== identity.sub) {
      return { ok: false, status: 409, error: "That email is already linked to a different Google account." };
    }
    if (this.accounts.size >= MAX_ACCOUNTS && !existing) {
      return { ok: false, status: 503, error: "New accounts are paused right now." };
    }
    const account = existing ?? this.createAccount(identity.email);
    account.emailVerified = true;
    account.googleSub = identity.sub;
    this.byGoogle.set(identity.sub, account.id);
    this.pending.delete(identity.email);
    this.attachCarry(account, carry);
    const token = this.issueSession(account.id);
    this.dirty = true;
    return { ok: true, token, email: account.email, progress: publicProgress(account, today) };
  }

  me(token: string, today: string): { email: string; progress: AccountProgress } | null {
    const account = this.accountForToken(token);
    if (!account || !account.emailVerified) return null;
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
    if (!account || !account.emailVerified) return { ok: false, status: 401, error: "Log in to save progress." };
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

  /** Test helper: plant an unverified row so linking safety can be checked. */
  plantUnverified(emailRaw: string, passwordHash: string): void {
    const email = normalizeEmail(emailRaw);
    if (!email) return;
    const account = this.createAccount(email);
    account.emailVerified = false;
    account.password = passwordHash;
    this.dirty = true;
  }

  expirePending(emailRaw: string, at: number): void {
    const email = normalizeEmail(emailRaw);
    const pending = email ? this.pending.get(email) : undefined;
    if (pending) pending.expiresAt = at;
  }

  async startReset(emailRaw: unknown, now = Date.now()): Promise<{ ok: true; code: string | null } | { ok: false; status: number; error: string }> {
    const email = normalizeEmail(emailRaw);
    if (!email) return { ok: false, status: 400, error: "Use a valid email." };
    const account = this.accountByEmail(email);
    if (!account?.emailVerified) return { ok: true, code: null };
    const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
    this.resets.set(email, {
      email,
      codeHash: this.hashCode(`reset|${email}`, code),
      expiresAt: now + OTP_TTL_MS,
      attempts: 0,
    });
    this.dirty = true;
    return { ok: true, code };
  }

  async finishReset(
    emailRaw: unknown,
    codeRaw: unknown,
    passwordRaw: unknown,
    now = Date.now(),
  ): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
    const email = normalizeEmail(emailRaw);
    const code = typeof codeRaw === "string" ? codeRaw.trim() : "";
    const password = readPassword(passwordRaw);
    if (!email || !CODE_RE.test(code) || !password) {
      return { ok: false, status: 400, error: "That code is wrong or expired." };
    }
    const pending = this.resets.get(email);
    if (!pending || pending.expiresAt <= now) {
      if (pending) this.resets.delete(email);
      this.dirty = true;
      return { ok: false, status: 400, error: "That code is wrong or expired." };
    }
    pending.attempts += 1;
    this.dirty = true;
    if (!hashesEqual(pending.codeHash, this.hashCode(`reset|${email}`, code))) {
      if (pending.attempts >= OTP_MAX_ATTEMPTS) this.resets.delete(email);
      return {
        ok: false,
        status: pending.attempts >= OTP_MAX_ATTEMPTS ? 429 : 400,
        error: pending.attempts >= OTP_MAX_ATTEMPTS ? "Too many code attempts. Request a new code." : "That code is wrong or expired.",
      };
    }
    this.resets.delete(email);
    const account = this.accountByEmail(email);
    if (!account?.emailVerified) return { ok: false, status: 400, error: "That code is wrong or expired." };
    account.password = await hashPassword(password);
    this.dropSessions(account.id);
    this.dirty = true;
    return { ok: true };
  }

  expireReset(emailRaw: string, at: number): void {
    const email = normalizeEmail(emailRaw);
    const pending = email ? this.resets.get(email) : undefined;
    if (pending) pending.expiresAt = at;
  }

  sessionCount(emailRaw: string): number {
    const account = this.accountByEmail(normalizeEmail(emailRaw) ?? "");
    if (!account) return 0;
    let count = 0;
    for (const session of this.sessions.values()) if (session.accountId === account.id) count += 1;
    return count;
  }

  private dropSessions(accountId: string): void {
    for (const [hash, session] of this.sessions) {
      if (session.accountId === accountId) this.sessions.delete(hash);
    }
  }

  private createAccount(email: string): StoredAccount {
    const account: StoredAccount = {
      id: crypto.randomUUID(),
      email,
      emailVerified: false,
      password: null,
      googleSub: null,
      createdAt: new Date().toISOString(),
      streak: null,
      roundsPlayed: 0,
      imports: {},
      lastRoundAt: 0,
      roundsOnDay: null,
    };
    this.accounts.set(account.id, account);
    this.byEmail.set(email, account.id);
    return account;
  }

  private accountByEmail(email: string): StoredAccount | undefined {
    const id = this.byEmail.get(email);
    return id ? this.accounts.get(id) : undefined;
  }

  private hashCode(email: string, code: string): string {
    return createHmac("sha256", this.otpSecret).update(`${email}|${code}`).digest("hex");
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

  private prunePending(now = Date.now()): void {
    for (const [email, pending] of this.pending) {
      if (pending.expiresAt <= now) this.pending.delete(email);
    }
  }

  private saved(): SavedAccounts {
    this.pruneSessions();
    this.prunePending();
    return {
      accounts: [...this.accounts.values()],
      sessions: [...this.sessions.values()],
      pending: [...this.pending.values()],
    };
  }

  private applySaved(saved: Partial<SavedAccounts>): void {
    this.accounts.clear();
    this.byEmail.clear();
    this.byGoogle.clear();
    this.sessions.clear();
    this.pending.clear();
    for (const row of saved.accounts ?? []) {
      if (!row || typeof row !== "object") continue;
      const email = normalizeEmail(row.email);
      if (!email || typeof row.id !== "string") continue;
      const password = typeof row.password === "string" && row.password.startsWith("scrypt$") ? row.password : null;
      const googleSub = typeof row.googleSub === "string" && row.googleSub.length >= 4 ? row.googleSub : null;
      if (!password && !googleSub) continue;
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
        emailVerified: row.emailVerified === true,
        password,
        googleSub,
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
      if (googleSub) this.byGoogle.set(googleSub, account.id);
    }
    const now = Date.now();
    for (const session of saved.sessions ?? []) {
      if (!session || typeof session.tokenHash !== "string" || typeof session.accountId !== "string") continue;
      if (typeof session.expiresAt !== "number" || session.expiresAt <= now) continue;
      if (!this.accounts.has(session.accountId)) continue;
      this.sessions.set(session.tokenHash, session);
    }
    /* Pending codes are bound to an in-memory secret, so a restart drops them. */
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

function limited(store: AccountStore, req: Request, email: string | null, kind: "auth" | "otp-send" | "otp-check"): boolean {
  const now = Date.now();
  const netLimit = kind === "otp-send" ? OTP_SEND_NET_LIMIT : AUTH_NET_LIMIT;
  const emailLimit = kind === "otp-send" ? OTP_SEND_EMAIL_LIMIT : AUTH_EMAIL_LIMIT;
  const netOk = store.limits.allow(`${kind}:net:${networkKey(req)}`, now, netLimit, AUTH_WINDOW_MS);
  const emailOk = email ? store.limits.allow(`${kind}:email:${email}`, now, emailLimit, AUTH_WINDOW_MS) : true;
  return !netOk || !emailOk;
}

function unavailable(store: AccountStore, res: Response): boolean {
  if (store.runtime.available) return false;
  res.status(503).json({ error: store.runtime.reason || "Accounts are unavailable until durable storage is configured." });
  return true;
}

export function attachAccounts(app: Express, store: AccountStore): void {
  const json = express.json({ limit: "8kb" });

  app.get("/api/account/status", (_req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.json({
      available: store.runtime.available,
      reason: store.runtime.reason,
      google: Boolean(store.runtime.googleClientId),
      googleClientId: store.runtime.googleClientId,
      emailSignup: store.runtime.available && store.runtime.emailSignup,
      emailLogin: store.runtime.available,
    });
  });

  app.get("/api/account/me", (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    const today = todayFrom({ today: typeof req.query.today === "string" ? req.query.today : undefined });
    const me = store.runtime.available ? store.me(cookieValue(req, COOKIE), today) : null;
    if (!me) {
      res.json({ signedIn: false });
      return;
    }
    res.json({ signedIn: true, email: me.email, progress: me.progress });
  });

  app.post("/api/account/signup/start", json, async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    if (rejectCrossOrigin(req, res) || unavailable(store, res)) return;
    if (!store.runtime.emailSignup) {
      res.status(503).json({ error: "Email signup is not configured." });
      return;
    }
    const email = normalizeEmail(req.body?.email);
    if (limited(store, req, email, "otp-send")) {
      res.status(429).json({ error: "Too many attempts. Try again in a few minutes." });
      return;
    }
    const result = await store.startSignup(req.body?.email, req.body?.password, readCarry(req.body));
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    if (result.code && email) {
      const sent = await sendAccountCode(email, result.code);
      if (!sent.ok) {
        res.status(503).json({ error: sent.error });
        return;
      }
    }
    void store.flush();
    res.json({ pending: true, message: "If that email can be used, a verification code is on its way." });
  });

  app.post("/api/account/signup/verify", json, async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    if (rejectCrossOrigin(req, res) || unavailable(store, res)) return;
    const email = normalizeEmail(req.body?.email);
    if (limited(store, req, email, "otp-check")) {
      res.status(429).json({ error: "Too many attempts. Try again in a few minutes." });
      return;
    }
    const previous = cookieValue(req, COOKIE);
    if (previous) store.logout(previous);
    const result = await store.verifySignup(req.body?.email, req.body?.code, readCarry(req.body), todayFrom(req.body));
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    setSessionCookie(req, res, result.token, Math.floor(SESSION_MS / 1000));
    void store.flush();
    res.json({ signedIn: true, email: result.email, progress: result.progress });
  });

  app.post("/api/account/reset/start", json, async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    if (rejectCrossOrigin(req, res) || unavailable(store, res)) return;
    if (!store.runtime.emailSignup) {
      res.status(503).json({ error: "Email reset is not configured." });
      return;
    }
    const email = normalizeEmail(req.body?.email);
    if (limited(store, req, email, "otp-send")) {
      res.status(429).json({ error: "Too many attempts. Try again in a few minutes." });
      return;
    }
    const result = await store.startReset(req.body?.email);
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    if (result.code && email) {
      const sent = await sendAccountCode(email, result.code, process.env, "reset");
      if (!sent.ok) {
        res.status(503).json({ error: sent.error });
        return;
      }
    }
    void store.flush();
    res.json({ pending: true, message: "If that email can be used, a reset code is on its way." });
  });

  app.post("/api/account/reset/finish", json, async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    if (rejectCrossOrigin(req, res) || unavailable(store, res)) return;
    const email = normalizeEmail(req.body?.email);
    if (limited(store, req, email, "otp-check")) {
      res.status(429).json({ error: "Too many attempts. Try again in a few minutes." });
      return;
    }
    const result = await store.finishReset(req.body?.email, req.body?.code, req.body?.password);
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    const previous = cookieValue(req, COOKIE);
    if (previous) store.logout(previous);
    setSessionCookie(req, res, "", 0);
    void store.flush();
    res.json({ reset: true });
  });

  app.post("/api/account/login", json, async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    if (rejectCrossOrigin(req, res) || unavailable(store, res)) return;
    const email = normalizeEmail(req.body?.email);
    if (limited(store, req, email, "auth")) {
      res.status(429).json({ error: "Too many attempts. Try again in a few minutes." });
      return;
    }
    const previous = cookieValue(req, COOKIE);
    if (previous) store.logout(previous);
    const result = await store.login(req.body?.email, req.body?.password, readCarry(req.body), todayFrom(req.body));
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    setSessionCookie(req, res, result.token, Math.floor(SESSION_MS / 1000));
    void store.flush();
    res.json({ signedIn: true, email: result.email, progress: result.progress });
  });

  app.post("/api/account/google", json, async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    if (rejectCrossOrigin(req, res) || unavailable(store, res)) return;
    const clientId = store.runtime.googleClientId;
    if (!clientId) {
      res.status(503).json({ error: "Google sign-in is not configured." });
      return;
    }
    if (limited(store, req, null, "auth")) {
      res.status(429).json({ error: "Too many attempts. Try again in a few minutes." });
      return;
    }
    let identity: GoogleIdentity | null = null;
    try {
      const keys = await loadGoogleKeys();
      identity = await verifyGoogleIdToken(req.body?.credential, clientId, keys);
    } catch {
      identity = null;
    }
    if (!identity) {
      res.status(401).json({ error: "Google sign-in could not be verified." });
      return;
    }
    const previous = cookieValue(req, COOKIE);
    if (previous) store.logout(previous);
    const result = store.googleSignIn(identity, readCarry(req.body), todayFrom(req.body));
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
    if (rejectCrossOrigin(req, res) || unavailable(store, res)) return;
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
