export type Role = "left" | "right";

export type Point = { x: number; y: number };

export type Stroke = {
  id: string;
  color: string;
  /** Brush width as a fraction of the half-canvas width. Unused for fills. */
  size: number;
  eraser: boolean;
  points: Point[];
  /** Absent on brush strokes. A fill stores one seed point in `points`. */
  kind?: "fill";
};

/** How many paint-bucket ops one half may contain. Extra fills are dropped. */
export const MAX_FILLS = 24;

/**
 * Width ÷ height of one player's half.
 * The stitched picture is twice as wide (8:5). Authoring space is still a
 * square; bot strokes are fitted onto this ratio without stretching.
 */
export const HALF_ASPECT = 4 / 5;

export const INK_COLORS = [
  "#1A120B",
  "#E23A2B",
  "#F08A12",
  "#2457E6",
  "#1F9D55",
  "#7A3FF2",
  "#E6B325",
  "#DB2777",
  "#0F766E",
  "#92400E",
  "#64748B",
  "#BE185D",
  "#0369A1",
  "#65A30D",
  "#9A3412",
] as const;

export const BRUSH_SIZES = [0.012, 0.022, 0.036, 0.056] as const;

export const REACTIONS = ["😂", "💀", "🔥", "❤️", "😭", "🤯", "👏", "🤡", "😍", "💩"] as const;

export type ReactionEmoji = (typeof REACTIONS)[number];

export const ROUND_MS = 25_000;
/** Notes each player may send on one shared drawing. */
export const COMMENT_LIMIT = 10;
/** How long a lone player waits before a ghost artist takes the other half. */
export const MATCH_TIMEOUT_MS = 420;

export type ClientMessage =
  | { type: "hello"; country: string }
  | { type: "queue"; clientId?: string; blocks?: string[] }
  | { type: "cancel" }
  | { type: "strokes"; strokes: Stroke[] }
  | { type: "done" }
  | { type: "react"; emoji: string; clientId?: string }
  | { type: "voice_join"; clientId?: string }
  | { type: "voice_signal"; payload?: unknown }
  | { type: "voice_end" }
  | { type: "comment"; text: string }
  | { type: "rematch" }
  | { type: "host"; secretSanta?: boolean }
  | { type: "join"; code: string }
  | { type: "leave" };

export type MatchedMessage = {
  type: "matched";
  roomId: string;
  role: Role;
  prompt: string;
  /** Stable id for the prompt. Today this is the canonical English line. */
  promptId?: string;
  you: { country: string };
  partner: { country: string };
  /** Stable id of the other browser, when they sent one. */
  partnerClientId?: string;
  startedAt: number;
  durationMs: number;
  serverNow: number;
  /** Present only when the server marked this match as a golden round. */
  golden?: boolean;
  /** Present only when this private friend match is a Secret Santa round. */
  secretSanta?: boolean;
};

export type RevealMessage = {
  type: "reveal";
  prompt: string;
  /** Stable id for the prompt. Today this is the canonical English line. */
  promptId?: string;
  role: Role;
  left: { country: string; strokes: Stroke[] };
  right: { country: string; strokes: Stroke[] };
  /** Present when both players are human, so the reveal chat can open. */
  chat?: boolean;
  roomId?: string;
  partnerClientId?: string;
  /** Present only when the server marked this match as a golden round. */
  golden?: boolean;
  /** Present only when this private friend match is a Secret Santa round. */
  secretSanta?: boolean;
};

export type ServerMessage =
  | { type: "welcome"; playerId: string; online: number; country: string; serverNow: number }
  | { type: "online"; count: number }
  | { type: "country"; country: string }
  | { type: "queued"; waitMs: number }
  | { type: "cancelled" }
  | MatchedMessage
  | { type: "partner_done" }
  | { type: "partner_left"; roomId?: string }
  | RevealMessage
  | { type: "reaction"; emoji: ReactionEmoji; role: Role; id: string }
  | { type: "comment"; id: string; role: Role; text: string }
  | { type: "rematch"; status: "waiting" | "offer"; roomId: string }
  | { type: "voice_wait" }
  | { type: "voice_start"; role: Role }
  | { type: "voice_signal"; payload?: unknown }
  | { type: "voice_end" }
  | { type: "voice_denied" }
  | { type: "voice_expired" }
  | { type: "invite"; code: string; secretSanta?: boolean }
  | { type: "room_error" }
  | { type: "error"; message: string };
