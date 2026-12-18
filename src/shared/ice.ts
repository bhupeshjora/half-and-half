/** Keep WebRTC signaling on TURN relays so a peer never learns the other's address. */

export type RelayIceServer = {
  urls: string[];
  username: string;
  credential: string;
};

const RELAY = /(?:^|\s)typ\s+relay(?:\s|$)/i;

export function isRelayCandidate(line: string): boolean {
  return RELAY.test(line);
}

/** A relay candidate line with the related address removed, or null when it is not a relay. */
export function relayCandidateLine(line: string): string | null {
  const trimmed = line.trim();
  if (!trimmed) return null;
  const prefixed = /^a=/i.test(trimmed);
  const body = prefixed ? trimmed.slice(2).trim() : trimmed;
  if (!/^candidate:/i.test(body) || !isRelayCandidate(body)) return null;
  const cleaned = body.replace(/\s+raddr\s+\S+/gi, "").replace(/\s+rport\s+\S+/gi, "");
  return prefixed ? `a=${cleaned}` : cleaned;
}

export function sanitizeSdp(sdp: string): string {
  const ending = sdp.endsWith("\n") ? "\n" : "";
  const lines = sdp.split(/\r?\n/).map((line) => {
    if (/^a=candidate:/i.test(line)) return relayCandidateLine(line);
    if (/^c=IN IP4 /i.test(line)) return "c=IN IP4 0.0.0.0";
    if (/^c=IN IP6 /i.test(line)) return "c=IN IP6 ::";
    if (/^a=rtcp:/i.test(line)) return line.replace(/\s+IN IP[46]\s+\S+/i, (part) => (/IP6/i.test(part) ? " IN IP6 ::" : " IN IP4 0.0.0.0"));
    return line;
  });
  return lines.filter((line): line is string => line != null).join("\r\n") + ending;
}

function sanitizeCandidateValue(value: unknown): { candidate: string; sdpMid?: string | null; sdpMLineIndex?: number | null; usernameFragment?: string | null } | { candidate: null } | null {
  if (value == null) return { candidate: null };
  if (typeof value === "string") {
    if (value === "") return { candidate: null };
    const line = relayCandidateLine(value);
    return line ? { candidate: line } : null;
  }
  if (typeof value !== "object") return null;
  const raw = value as Record<string, unknown>;
  if (raw.candidate == null || raw.candidate === "") return { candidate: null };
  if (typeof raw.candidate !== "string") return null;
  const line = relayCandidateLine(raw.candidate);
  if (!line) return null;
  const next: { candidate: string; sdpMid?: string | null; sdpMLineIndex?: number | null; usernameFragment?: string | null } = { candidate: line };
  if (typeof raw.sdpMid === "string" || raw.sdpMid === null) next.sdpMid = raw.sdpMid;
  if (typeof raw.sdpMLineIndex === "number" || raw.sdpMLineIndex === null) next.sdpMLineIndex = raw.sdpMLineIndex;
  if (typeof raw.usernameFragment === "string" || raw.usernameFragment === null) next.usernameFragment = raw.usernameFragment;
  return next;
}

/** Allowlisted offer/answer plus relay candidates. Null when the message would carry an address. */
export function sanitizeVoicePayload(payload: unknown): { description?: { type: "offer" | "answer"; sdp: string }; candidate?: unknown } | null {
  if (!payload || typeof payload !== "object") return null;
  const body = payload as Record<string, unknown>;
  const out: { description?: { type: "offer" | "answer"; sdp: string }; candidate?: unknown } = {};
  if (body.description && typeof body.description === "object") {
    const desc = body.description as Record<string, unknown>;
    if ((desc.type === "offer" || desc.type === "answer") && typeof desc.sdp === "string" && desc.sdp.length <= 100_000) {
      out.description = { type: desc.type, sdp: sanitizeSdp(desc.sdp) };
    }
  }
  if ("candidate" in body) {
    const candidate = sanitizeCandidateValue(body.candidate);
    if (candidate) out.candidate = candidate;
  }
  if (!out.description && !("candidate" in out)) return null;
  return out;
}

export function relayIceServers(value: unknown): RelayIceServer[] {
  const list = Array.isArray(value) ? value : value && typeof value === "object" ? [value] : [];
  const servers: RelayIceServer[] = [];
  for (const item of list) {
    if (!item || typeof item !== "object") continue;
    const row = item as { urls?: unknown; username?: unknown; credential?: unknown };
    const urls = (Array.isArray(row.urls) ? row.urls : typeof row.urls === "string" ? [row.urls] : []).filter(
      (url): url is string => typeof url === "string" && /^(turn|turns):/i.test(url),
    );
    if (!urls.length || typeof row.username !== "string" || typeof row.credential !== "string" || !row.username || !row.credential) continue;
    servers.push({ urls, username: row.username, credential: row.credential });
  }
  return servers;
}
