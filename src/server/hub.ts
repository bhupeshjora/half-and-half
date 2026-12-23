import { normalizeCountry, randomCountry } from "../shared/countries.js";
import { cleanComment } from "../shared/comment.js";
import { botStrokes, hashSeed } from "../shared/doodles.js";
import { christmasOpen, pickSecretSantaPrompt } from "../shared/christmas.js";
import { goldenRoundsDisabled, goldenRoundsForced, pickGoldenPrompt } from "../shared/golden.js";
import type { GoldenDayGate } from "./goldenDay.js";
import { emptyRecent, pickGhostPrompt, pickMatchPrompt, rememberPrompt, type RecentPrompts } from "../shared/prompts.js";
import {
  COMMENT_LIMIT,
  MATCH_TIMEOUT_MS,
  REACTIONS,
  type ReactionEmoji,
  type Role,
  type ServerMessage,
  type Stroke,
} from "../shared/types.js";
import { sanitizeVoicePayload } from "../shared/ice.js";
import { decodeStrokes, packStrokes } from "../shared/wire.js";

export type Socket = {
  readyState: number;
  send: (data: string) => void;
  ping?: () => void;
  /** Bytes queued on the real `ws` socket. Fakes omit it. */
  bufferedAmount?: number;
};

type Player = {
  id: string;
  socket: Socket;
  country: string;
  /** Cloudflare country at connect. Same source as the displayed flag. */
  origin: string;
  roomId?: string;
  recent: RecentPrompts;
  alive: boolean;
  lastReactAt: number;
  reactCount: number;
  /** Start of the current 1s inbound budget window. */
  bytesAt: number;
  bytes: number;
  inviteCode?: string;
  /** Stable browser id. Used for reports, reaction dedupe, and blocks. */
  clientId?: string;
  blocks?: Set<string>;
};

type Side = {
  id: string;
  country: string;
  /** Absent for a filled-in partner. Real players keep the country from the upgrade. */
  origin?: string;
  isBot: boolean;
  strokes: Stroke[];
  done: boolean;
  comments: number;
  wantsRematch?: boolean;
  /** Latest stroke frame, parsed once at reveal instead of on every pointer move. */
  strokeRaw?: string;
};

type Room = {
  id: string;
  prompt: string;
  golden: boolean;
  left: Side;
  right: Side;
  startedAt: number;
  durationMs: number;
  phase: "draw" | "reveal";
  timer: ReturnType<typeof setTimeout>;
  botTimer?: ReturnType<typeof setTimeout>;
  reactionTimers: ReturnType<typeof setTimeout>[];
  revealAt?: number;
  voice?: { left?: number; right?: number; started?: boolean };
  secretSanta: boolean;
};

/** Coalesce presence fan-out. Landing pills update within this window. */
const ONLINE_BROADCAST_MS = 12_000;
const INBOUND_BUDGET_BYTES = 2_000_000;
/** Skip presence/reaction writes once a socket is this far behind. */
const CASUAL_BUFFER_BYTES = 64 * 1024;
/** Still deliver match/reveal unless the socket is effectively dead. */
const CRITICAL_BUFFER_BYTES = 2 * 1024 * 1024;

function clientFields(msg: unknown): Record<string, unknown> | null {
  if (!msg || typeof msg !== "object" || Array.isArray(msg)) return null;
  return msg as Record<string, unknown>;
}

export class Hub {
  private players = new Map<string, Player>();
  private queue: string[] = [];
  private rooms = new Map<string, Room>();
  private queueTimers = new Map<string, ReturnType<typeof setTimeout>>();
  private invites = new Map<string, { hostId: string; timer: ReturnType<typeof setTimeout>; secretSanta: boolean }>();
  private pulse?: ReturnType<typeof setInterval>;
  private sweepTimer?: ReturnType<typeof setInterval>;
  private onlineTimer?: ReturnType<typeof setTimeout>;
  private onlinePayload = '{"type":"online","count":0}';
  private payloadCount = -1;
  private sentCount = -1;
  private badMessageLogAt = 0;

  constructor(
    private readonly matchTimeoutMs: number,
    private readonly roundMs: number,
    private readonly onRound?: (kind: "human" | "bot", countries: string[]) => void,
    private readonly hooks?: {
      onReveal?: (info: {
        id: string;
        prompt: string;
        leftCountry: string;
        rightCountry: string;
        human: boolean;
        clientIds: string[];
        at: number;
      }) => void;
      onReact?: (drawingId: string, clientId: string, emoji: string) => void;
      voiceCooled?: (clientId: string) => boolean;
      /** Voice stays off unless this returns true. Missing TURN config must not fall open. */
      voiceEnabled?: () => boolean;
      /** Test clock. Production uses Date.now. */
      now?: () => number;
    },
    private readonly golden?: {
      /**
       * 0 disables golden rounds. 1 forces every eligible match golden.
       * Any other value uses the site-wide daily gate. Default 0 so tests stay
       * ordinary unless they opt in.
       */
      oneIn?: number;
      rand?: () => number;
      daily?: GoldenDayGate;
    },
  ) {}

  private now(): number {
    return this.hooks?.now?.() ?? Date.now();
  }

  private seasonOpen(): boolean {
    return christmasOpen(this.now());
  }

  start(): void {
    this.pulse = setInterval(() => this.beat(), 25_000);
    this.sweepTimer = setInterval(() => this.sweep(), 30_000);
  }

  stop(): void {
    if (this.pulse) clearInterval(this.pulse);
    if (this.sweepTimer) clearInterval(this.sweepTimer);
    if (this.onlineTimer) clearTimeout(this.onlineTimer);
    this.onlineTimer = undefined;
    for (const invite of this.invites.values()) clearTimeout(invite.timer);
    this.invites.clear();
    for (const timer of this.queueTimers.values()) clearTimeout(timer);
    for (const room of this.rooms.values()) this.clearRoomTimers(room);
    this.queueTimers.clear();
  }

  get online(): number {
    return this.players.size;
  }

  connect(socket: Socket, country: string, originCountry?: string): string {
    const id = crypto.randomUUID();
    const player: Player = {
      id,
      socket,
      country,
      origin: normalizeCountry(originCountry) ?? "unknown",
      recent: emptyRecent(),
      alive: true,
      lastReactAt: 0,
      reactCount: 0,
      bytesAt: 0,
      bytes: 0,
    };
    this.players.set(id, player);
    this.send(player, {
      type: "welcome",
      playerId: id,
      online: this.online,
      country,
      serverNow: Date.now(),
    });
    this.scheduleOnline();
    return id;
  }

  touch(id: string): void {
    const player = this.players.get(id);
    if (player) player.alive = true;
  }

  disconnect(id: string): void {
    const player = this.players.get(id);
    if (!player) return;
    this.players.delete(id);
    this.dropInviteFor(id);
    this.dequeue(id);
    if (player.roomId) this.leaveRoom(player, true);
    this.scheduleOnline();
  }

  onMessage(id: string, raw: string): void {
    try {
      if (typeof raw !== "string" || raw.length > 800_000) return;
      const player = this.players.get(id);
      if (!player) return;
      const stroke = raw.startsWith('{"type":"strokes"');
      if (!this.admit(player, raw.length, stroke)) return;
      // Pointer frames are kept as text and parsed once when the round reveals.
      if (stroke) {
        this.holdStrokes(player, raw);
        return;
      }
      let msg: unknown;
      try {
        msg = JSON.parse(raw);
      } catch {
        return;
      }
      this.handle(id, msg);
    } catch (err) {
      this.noteBadMessage(err);
    }
  }

  handle(id: string, msg: unknown): void {
    try {
      this.dispatch(id, msg);
    } catch (err) {
      this.noteBadMessage(err);
    }
  }

  /** Every field below is read from untrusted JSON, so types are checked at runtime. */
  private dispatch(id: string, msg: unknown): void {
    const player = this.players.get(id);
    const fields = clientFields(msg);
    if (!player || !fields || typeof fields.type !== "string") return;
    const type = fields.type;

    if (type === "hello" || type === "flag") return;

    if (type === "queue") {
      if (typeof fields.clientId === "string") player.clientId = fields.clientId.slice(0, 80);
      if (Array.isArray(fields.blocks)) {
        player.blocks = new Set(fields.blocks.filter((item) => typeof item === "string").slice(0, 200) as string[]);
      }
      this.dropInviteFor(id);
      this.enqueue(id);
      return;
    }

    if (type === "host" || type === "create_invite") {
      if (player.roomId) return;
      this.dequeue(id);
      const secretSanta = fields.secretSanta === true && this.seasonOpen();
      const code = this.createInvite(id, secretSanta);
      this.send(player, secretSanta ? { type: "invite", code, secretSanta: true } : { type: "invite", code });
      return;
    }

    if (type === "join" || type === "join_invite") {
      this.joinInvite(player, fields.code);
      return;
    }

    if (type === "cancel") {
      this.dropInviteFor(id);
      if (!player.roomId) {
        this.dequeue(id);
        this.send(player, { type: "cancelled" });
      }
      return;
    }

    if (type === "leave") {
      this.dequeue(id);
      if (player.roomId) this.leaveRoom(player, false);
      return;
    }

    const room = player.roomId ? this.rooms.get(player.roomId) : undefined;
    if (!room) return;
    const side = this.sideFor(room, id);
    if (!side || side.isBot) return;

    if (type === "strokes" || type === "stroke") {
      if (room.phase !== "draw") return;
      const strokes = decodeStrokes(fields.strokes);
      if (!strokes) return;
      side.strokes = strokes;
      return;
    }

    if (type === "done") {
      if (room.phase !== "draw" || side.done) return;
      side.done = true;
      this.emitPartnerDone(room, side);
      if (room.left.isBot || room.right.isBot) this.scheduleBot(room, true);
      this.maybeReveal(room);
      return;
    }

    if (type === "rematch") {
      this.requestRematch(player, room, side);
      return;
    }

    if (type === "comment") {
      if (room.phase !== "reveal") return;
      if (room.left.isBot || room.right.isBot) return;
      if (side.comments >= COMMENT_LIMIT) return;
      const text = cleanComment(fields.text);
      if (!text) return;
      side.comments += 1;
      const role: Role = side === room.left ? "left" : "right";
      this.broadcast(
        room,
        { type: "comment", id: `${role}${side.comments}`, role, text },
        CASUAL_BUFFER_BYTES,
      );
      return;
    }

    if (type === "react" || type === "reaction") {
      if (room.phase !== "reveal") return;
      if (typeof fields.emoji !== "string" || !isReaction(fields.emoji)) return;
      const now = Date.now();
      if (now - player.lastReactAt < 160) return;
      if (player.reactCount >= 16) return;
      player.lastReactAt = now;
      player.reactCount += 1;
      this.broadcast(
        room,
        {
          type: "reaction",
          emoji: fields.emoji,
          role: side === room.left ? "left" : "right",
          id: crypto.randomUUID(),
        },
        CASUAL_BUFFER_BYTES,
      );
      const clientId = typeof fields.clientId === "string" && fields.clientId ? fields.clientId.slice(0, 80) : player.clientId || player.id;
      this.hooks?.onReact?.(room.id, clientId, fields.emoji);
      return;
    }

    if (type === "voice_join" || type === "voice_signal" || type === "voice_end") {
      this.voice(player, room, side, type, fields);
    }
  }

  private blockedPair(aId: string, bId: string): boolean {
    const a = this.players.get(aId);
    const b = this.players.get(bId);
    if (!a || !b) return false;
    if (a.clientId && b.blocks?.has(a.clientId)) return true;
    if (b.clientId && a.blocks?.has(b.clientId)) return true;
    return false;
  }

  private voice(player: Player, room: Room, side: Side, type: string, fields: Record<string, unknown>): void {
    const human = !room.left.isBot && !room.right.isBot;
    if (!human || room.phase !== "reveal") {
      this.send(player, { type: "voice_denied" });
      return;
    }
    const role: Role = side === room.left ? "left" : "right";
    if (type === "voice_end") {
      if (room.voice) room.voice.started = false;
      const other = role === "left" ? room.right : room.left;
      this.sendSide(other, { type: "voice_end" });
      return;
    }
    if (type === "voice_signal") {
      if (!room.voice?.started || this.hooks?.voiceEnabled?.() !== true) return;
      const payload = sanitizeVoicePayload(fields.payload);
      if (!payload) return;
      const other = role === "left" ? room.right : room.left;
      this.sendSide(other, { type: "voice_signal", payload });
      return;
    }
    if (this.hooks?.voiceEnabled?.() !== true) {
      this.send(player, { type: "voice_denied" });
      return;
    }
    const clientId = player.clientId || player.id;
    if (this.hooks?.voiceCooled?.(clientId)) {
      this.send(player, { type: "voice_denied" });
      return;
    }
    const now = Date.now();
    const voice = room.voice ?? {};
    room.voice = voice;
    const first = voice.left ?? voice.right ?? null;
    if (first != null && now - first > 20_000) {
      this.send(player, { type: "voice_expired" });
      return;
    }
    if (role === "left") voice.left = voice.left ?? now;
    else voice.right = voice.right ?? now;
    if (voice.left != null && voice.right != null && Math.abs(voice.left - voice.right) <= 20_000) {
      voice.started = true;
      this.sendSide(room.left, { type: "voice_start", role: "left" });
      this.sendSide(room.right, { type: "voice_start", role: "right" });
      return;
    }
    this.send(player, { type: "voice_wait" });
  }

  private noteBadMessage(err: unknown): void {
    const now = Date.now();
    if (now - this.badMessageLogAt < 5_000) return;
    this.badMessageLogAt = now;
    const message = err instanceof Error ? err.message : "unknown error";
    console.error(`ws message dropped: ${message.slice(0, 200)}`);
  }

  private enqueue(id: string): void {
    const player = this.players.get(id);
    if (!player || player.roomId || this.queue.includes(id)) return;
    const other = this.queue.find((queued) => queued !== id && this.players.has(queued) && !this.blockedPair(id, queued));
    if (other) {
      this.queue = this.queue.filter((queued) => queued !== other);
      this.clearQueueTimer(other);
      this.matchHumans(other, id);
      return;
    }
    this.queue.push(id);
    const waitMs = this.fallbackWait();
    this.send(player, { type: "queued", waitMs });
    const timer = setTimeout(() => this.botFallback(id), waitMs);
    this.queueTimers.set(id, timer);
  }

  /** Humans already in the queue are paired with no delay. A lone player waits under half a second. */
  private fallbackWait(): number {
    if (this.matchTimeoutMs !== MATCH_TIMEOUT_MS) return this.matchTimeoutMs;
    return 350 + Math.floor(Math.random() * 151);
  }

  private dequeue(id: string): void {
    this.queue = this.queue.filter((queued) => queued !== id);
    this.clearQueueTimer(id);
  }

  private clearQueueTimer(id: string): void {
    const timer = this.queueTimers.get(id);
    if (timer) clearTimeout(timer);
    this.queueTimers.delete(id);
  }

  private botFallback(id: string): void {
    this.queueTimers.delete(id);
    if (!this.queue.includes(id)) return;
    this.queue = this.queue.filter((queued) => queued !== id);
    const player = this.players.get(id);
    if (!player || player.roomId) return;
    const other = this.queue.find((queued) => this.players.has(queued) && !this.blockedPair(id, queued));
    if (other) {
      this.queue = this.queue.filter((queued) => queued !== other);
      this.clearQueueTimer(other);
      this.matchHumans(id, other);
      return;
    }
    this.matchBot(player);
  }

  private requestRematch(player: Player, room: Room, side: Side): void {
    if (room.phase !== "reveal" || room.left.isBot || room.right.isBot) return;
    const other = side === room.left ? room.right : room.left;
    if (other.isBot || !this.players.has(other.id)) return;
    side.wantsRematch = true;
    if (other.wantsRematch) {
      this.finishRematch(room);
      return;
    }
    this.send(player, { type: "rematch", status: "waiting", roomId: room.id });
    this.sendSide(other, { type: "rematch", status: "offer", roomId: room.id });
  }

  private finishRematch(room: Room): void {
    const left = this.players.get(room.left.id);
    const right = this.players.get(room.right.id);
    if (!left || !right) return;
    this.clearRoomTimers(room);
    this.rooms.delete(room.id);
    left.roomId = undefined;
    right.roomId = undefined;
    this.matchHumans(left.id, right.id, room.secretSanta && this.seasonOpen());
  }

  private createInvite(id: string, secretSanta: boolean): string {
    this.dropInviteFor(id);
    const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    let code = "";
    for (let attempt = 0; attempt < 5; attempt++) {
      code = "";
      for (let i = 0; i < 6; i++) code += alphabet[Math.floor(Math.random() * alphabet.length)];
      if (!this.invites.has(code)) break;
    }
    const timer = setTimeout(() => this.expireInvite(code), 10 * 60 * 1000);
    timer.unref?.();
    this.invites.set(code, { hostId: id, timer, secretSanta });
    const host = this.players.get(id);
    if (host) host.inviteCode = code;
    return code;
  }

  private joinInvite(player: Player, raw: unknown): void {
    if (typeof raw !== "string") {
      this.send(player, { type: "room_error" });
      return;
    }
    const code = raw.trim().toUpperCase();
    const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    if (code.length !== 6 || [...code].some((ch) => !alphabet.includes(ch))) {
      this.send(player, { type: "room_error" });
      return;
    }
    const invite = this.invites.get(code);
    const host = invite ? this.players.get(invite.hostId) : undefined;
    if (!invite || !host || host.id === player.id || host.roomId || player.roomId) {
      if (invite && (!host || host.roomId)) this.dropInvite(code);
      this.send(player, { type: "room_error" });
      return;
    }
    const secretSanta = invite.secretSanta && this.seasonOpen();
    this.dropInvite(code);
    this.dequeue(player.id);
    this.dequeue(host.id);
    this.matchHumans(host.id, player.id, secretSanta);
  }

  private expireInvite(code: string): void {
    const invite = this.invites.get(code);
    if (!invite) return;
    this.invites.delete(code);
    const host = this.players.get(invite.hostId);
    if (host?.inviteCode === code) host.inviteCode = undefined;
    if (host && !host.roomId) this.send(host, { type: "room_error" });
  }

  private dropInvite(code: string): void {
    const invite = this.invites.get(code);
    if (!invite) return;
    clearTimeout(invite.timer);
    this.invites.delete(code);
    const host = this.players.get(invite.hostId);
    if (host?.inviteCode === code) host.inviteCode = undefined;
  }

  private dropInviteFor(id: string): void {
    const player = this.players.get(id);
    if (!player?.inviteCode) return;
    this.dropInvite(player.inviteCode);
  }

  private matchHumans(aId: string, bId: string, secretSanta = false): void {
    const a = this.players.get(aId);
    const b = this.players.get(bId);
    if (!a || !b || a.roomId || b.roomId) {
      if (a && !a.roomId) this.enqueue(aId);
      if (b && !b.roomId) this.enqueue(bId);
      return;
    }
    const santa = secretSanta && this.seasonOpen();
    const golden = santa ? false : this.rollGoldenRound();
    const prompt = santa
      ? pickSecretSantaPrompt(Math.random, a.recent, b.recent)
      : golden
        ? pickGoldenPrompt(Math.random, a.recent, b.recent)
        : pickMatchPrompt(Math.random, a.recent, b.recent);
    rememberPrompt(a.recent, prompt);
    rememberPrompt(b.recent, prompt);
    const aOnLeft = Math.random() < 0.5;
    const leftPlayer = aOnLeft ? a : b;
    const rightPlayer = aOnLeft ? b : a;
    this.openRoom(prompt, humanSide(leftPlayer), humanSide(rightPlayer), golden, santa);
  }

  private matchBot(player: Player): void {
    const golden = this.rollGoldenRound();
    const prompt = golden ? pickGoldenPrompt(Math.random, player.recent) : pickGhostPrompt(Math.random, player.recent);
    rememberPrompt(player.recent, prompt);
    const humanOnLeft = Math.random() < 0.5;
    const botRole: Role = humanOnLeft ? "right" : "left";
    const bot: Side = {
      id: `bot-${player.id}`,
      country: randomCountry(Math.random, player.country),
      isBot: true,
      strokes: botStrokes(prompt, botRole, hashSeed(`${player.id}:${prompt}:${Date.now()}`)),
      done: false,
      comments: 0,
    };
    const human = humanSide(player);
    this.openRoom(prompt, humanOnLeft ? human : bot, humanOnLeft ? bot : human, golden, false);
  }

  /** The server alone decides. Client messages cannot mark a round golden. */
  private rollGoldenRound(): boolean {
    const oneIn = this.golden?.oneIn ?? 0;
    if (goldenRoundsDisabled(oneIn)) return false;
    if (goldenRoundsForced(oneIn)) return true;
    return this.golden?.daily?.claim(this.now()) ?? false;
  }

  private openRoom(prompt: string, left: Side, right: Side, golden: boolean, secretSanta: boolean): void {
    const id = crypto.randomUUID();
    const startedAt = Date.now();
    const room: Room = {
      id,
      prompt,
      golden,
      left,
      right,
      startedAt,
      durationMs: this.roundMs,
      phase: "draw",
      timer: setTimeout(() => this.reveal(room), this.roundMs),
      reactionTimers: [],
      secretSanta,
    };
    this.rooms.set(id, room);
    for (const side of [left, right]) {
      if (side.isBot) continue;
      const player = this.players.get(side.id);
      if (!player) continue;
      player.roomId = id;
      player.reactCount = 0;
      this.send(player, {
        type: "matched",
        roomId: id,
        role: side === left ? "left" : "right",
        prompt,
        promptId: prompt,
        you: { country: side.country },
        partner: { country: side === left ? right.country : left.country },
        partnerClientId: (side === left ? this.players.get(right.id) : this.players.get(left.id))?.clientId,
        startedAt,
        durationMs: this.roundMs,
        serverNow: Date.now(),
        ...(golden ? { golden: true } : {}),
        ...(secretSanta ? { secretSanta: true } : {}),
      });
    }
    if (left.isBot || right.isBot) this.scheduleBot(room, false);
  }

  private scheduleBot(room: Room, early: boolean): void {
    const bot = room.left.isBot ? room.left : room.right.isBot ? room.right : null;
    if (!bot || bot.done || room.phase !== "draw") return;
    if (room.botTimer) clearTimeout(room.botTimer);
    // Same late-round window as the old 11–14.5s finish on a 15s clock.
    const windowStart = Math.floor((this.roundMs * 11_000) / 15_000);
    const windowSpan = Math.floor((this.roundMs * 3_500) / 15_000);
    const delay = early
      ? Math.min(900, Math.max(60, Math.floor(this.roundMs * 0.05)))
      : Math.max(80, Math.min(this.roundMs - 400, windowStart + Math.floor(Math.random() * windowSpan)));
    room.botTimer = setTimeout(() => {
      if (room.phase !== "draw" || bot.done) return;
      bot.done = true;
      this.emitPartnerDone(room, bot);
      this.maybeReveal(room);
    }, delay);
  }

  private emitPartnerDone(room: Room, side: Side): void {
    const other = side === room.left ? room.right : room.left;
    this.sendSide(other, { type: "partner_done" });
  }

  private maybeReveal(room: Room): void {
    if (room.phase !== "draw") return;
    if (room.left.done && room.right.done) this.reveal(room);
  }

  private reveal(room: Room): void {
    if (room.phase !== "draw") return;
    room.phase = "reveal";
    clearTimeout(room.timer);
    if (room.botTimer) clearTimeout(room.botTimer);
    this.takeStrokes(room.left);
    this.takeStrokes(room.right);
    room.revealAt = Date.now();
    const humanMatch = !room.left.isBot && !room.right.isBot;
    // Each player already has their own ink. Send only the other half, packed.
    const revealFor = (viewer: Role) =>
      JSON.stringify({
        type: "reveal",
        prompt: room.prompt,
        promptId: room.prompt,
        role: viewer,
        roomId: room.id,
        ...(room.golden ? { golden: true } : {}),
        ...(room.secretSanta ? { secretSanta: true } : {}),
        ...(humanMatch ? { chat: true } : {}),
        partnerClientId: (viewer === "left" ? this.players.get(room.right.id) : this.players.get(room.left.id))?.clientId,
        left: {
          country: room.left.country,
          strokes: viewer === "left" ? [] : packStrokes(room.left.strokes),
        },
        right: {
          country: room.right.country,
          strokes: viewer === "right" ? [] : packStrokes(room.right.strokes),
        },
      });
    this.sendIfStillHere(room, room.left, revealFor("left"));
    this.sendIfStillHere(room, room.right, revealFor("right"));
    this.hooks?.onReveal?.({
      id: room.id,
      prompt: room.prompt,
      leftCountry: room.left.country,
      rightCountry: room.right.country,
      human: humanMatch,
      clientIds: [room.left, room.right].flatMap((side) => {
        const id = this.players.get(side.id)?.clientId;
        return id ? [id] : [];
      }),
      at: room.revealAt,
    });
    const countries = [room.left, room.right].flatMap((side) => (side.isBot ? [] : [side.origin ?? "unknown"]));
    this.onRound?.(humanMatch ? "human" : "bot", countries);
    if (room.left.isBot || room.right.isBot) {
      const role: Role = room.left.isBot ? "left" : "right";
      const delays = [900, 1700];
      for (const delay of delays) {
        const timer = setTimeout(() => {
          if (!this.rooms.has(room.id)) return;
          const emoji = REACTIONS[Math.floor(Math.random() * REACTIONS.length)] ?? "😂";
          this.broadcast(room, { type: "reaction", emoji, role, id: crypto.randomUUID() }, CASUAL_BUFFER_BYTES);
        }, delay);
        room.reactionTimers.push(timer);
      }
    }
  }

  private leaveRoom(player: Player, alreadyRemoved: boolean): void {
    const room = player.roomId ? this.rooms.get(player.roomId) : undefined;
    player.roomId = undefined;
    if (!room) return;
    const side = this.sideFor(room, player.id);
    if (!side) return;
    side.done = true;
    if (room.phase === "draw" || room.phase === "reveal") {
      const other = side === room.left ? room.right : room.left;
      this.sendSide(other, { type: "partner_left", roomId: room.id });
      if (room.phase === "draw") this.maybeReveal(room);
    }
    const humansLeft = [room.left, room.right].some((entry) => !entry.isBot && this.players.has(entry.id) && !(alreadyRemoved && entry.id === player.id));
    if (!humansLeft) {
      this.clearRoomTimers(room);
      this.rooms.delete(room.id);
    }
    if (!alreadyRemoved) this.sendRaw(player, this.ensureOnlinePayload(), CASUAL_BUFFER_BYTES);
  }

  private sideFor(room: Room, id: string): Side | null {
    if (room.left.id === id) return room.left;
    if (room.right.id === id) return room.right;
    return null;
  }

  private sendSide(side: Side, msg: ServerMessage): void {
    if (side.isBot) return;
    const player = this.players.get(side.id);
    if (player) this.send(player, msg);
  }

  private broadcast(room: Room, msg: ServerMessage, maxBuffer = CRITICAL_BUFFER_BYTES): void {
    if (msg.type === "reveal") {
      const left = JSON.stringify({ ...msg, role: "left" satisfies Role });
      const right = JSON.stringify({ ...msg, role: "right" satisfies Role });
      this.sendSideRaw(room.left, left, maxBuffer);
      this.sendSideRaw(room.right, right, maxBuffer);
      return;
    }
    const payload = JSON.stringify(msg);
    this.sendSideRaw(room.left, payload, maxBuffer);
    this.sendSideRaw(room.right, payload, maxBuffer);
  }

  /** Skip a player who already left this room, so a late reveal cannot pull them back. */
  private sendIfStillHere(room: Room, side: Side, payload: string): void {
    if (side.isBot) return;
    const player = this.players.get(side.id);
    if (!player || player.roomId !== room.id) return;
    this.sendRaw(player, payload, CRITICAL_BUFFER_BYTES);
  }

  private sendSideRaw(side: Side, payload: string, maxBuffer: number): void {
    if (side.isBot) return;
    const player = this.players.get(side.id);
    if (player) this.sendRaw(player, payload, maxBuffer);
  }

  private send(player: Player, msg: ServerMessage): void {
    this.sendRaw(player, JSON.stringify(msg), CRITICAL_BUFFER_BYTES);
  }

  private sendRaw(player: Player, payload: string, maxBuffer: number): void {
    const socket = player.socket;
    if (socket.readyState !== 1) return;
    if ((socket.bufferedAmount ?? 0) > maxBuffer) return;
    try {
      socket.send(payload);
    } catch {
      /* socket closing */
    }
  }

  /** At most one presence fan-out per window, and only when the count changed. */
  private scheduleOnline(): void {
    if (this.onlineTimer) return;
    this.onlineTimer = setTimeout(() => {
      this.onlineTimer = undefined;
      this.publishOnline();
    }, ONLINE_BROADCAST_MS);
    this.onlineTimer.unref?.();
  }

  private publishOnline(): void {
    const count = this.players.size;
    if (count === this.sentCount) return;
    this.sentCount = count;
    const payload = this.ensureOnlinePayload();
    for (const player of this.players.values()) {
      if (player.roomId) continue;
      this.sendRaw(player, payload, CASUAL_BUFFER_BYTES);
    }
  }

  private ensureOnlinePayload(): string {
    const count = this.players.size;
    if (count !== this.payloadCount) {
      this.payloadCount = count;
      this.onlinePayload = `{"type":"online","count":${count}}`;
    }
    return this.onlinePayload;
  }

  private admit(player: Player, bytes: number, stroke: boolean): boolean {
    const now = Date.now();
    if (now - player.bytesAt >= 1000) {
      player.bytesAt = now;
      player.bytes = 0;
    }
    if (player.bytes > INBOUND_BUDGET_BYTES) return !stroke && bytes < 80;
    player.bytes += bytes;
    return true;
  }

  /** Keep the latest ink locally. The other player cannot see it until reveal. */
  private holdStrokes(player: Player, raw: string): void {
    const room = player.roomId ? this.rooms.get(player.roomId) : undefined;
    if (!room || room.phase !== "draw") return;
    const side = this.sideFor(room, player.id);
    if (!side || side.isBot) return;
    side.strokeRaw = raw;
  }

  private takeStrokes(side: Side): void {
    const raw = side.strokeRaw;
    if (!raw) return;
    side.strokeRaw = undefined;
    try {
      const msg = JSON.parse(raw) as { type?: string; strokes?: unknown };
      if (msg.type !== "strokes") return;
      const strokes = decodeStrokes(msg.strokes);
      if (strokes) side.strokes = strokes;
    } catch {
      /* ignore malformed frames */
    }
  }

  private beat(): void {
    const ids = [...this.players.keys()];
    for (const id of ids) {
      const player = this.players.get(id);
      if (!player) continue;
      if (!player.alive) {
        this.disconnect(id);
        continue;
      }
      player.alive = false;
      try {
        player.socket.ping?.();
      } catch {
        /* ignore */
      }
    }
  }

  private sweep(): void {
    const now = Date.now();
    for (const [id, room] of this.rooms) {
      const age = now - room.startedAt;
      const staleReveal = room.phase === "reveal" && room.revealAt !== undefined && now - room.revealAt > 120_000;
      if (staleReveal || age > 180_000) {
        if (room.phase === "reveal") {
          this.sendSide(room.left, { type: "partner_left", roomId: room.id });
          this.sendSide(room.right, { type: "partner_left", roomId: room.id });
        }
        this.clearRoomTimers(room);
        this.rooms.delete(id);
        for (const side of [room.left, room.right]) {
          const player = this.players.get(side.id);
          if (player?.roomId === id) player.roomId = undefined;
        }
      }
    }
  }

  private clearRoomTimers(room: Room): void {
    clearTimeout(room.timer);
    if (room.botTimer) clearTimeout(room.botTimer);
    for (const timer of room.reactionTimers) clearTimeout(timer);
  }
}

function humanSide(player: Player): Side {
  return { id: player.id, country: player.country, origin: player.origin, isBot: false, strokes: [], done: false, comments: 0 };
}

function isReaction(emoji: string): emoji is ReactionEmoji {
  return (REACTIONS as readonly string[]).includes(emoji);
}
