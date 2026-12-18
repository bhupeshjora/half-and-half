import type { Express } from "express";
import { relayIceServers, type RelayIceServer } from "../shared/ice.js";
import { clientAddress } from "./stats.js";

const TURN_TTL_SECONDS = 300;
const MINTS_PER_MINUTE = 30;

type FetchLike = (url: string, init?: RequestInit) => Promise<{ ok: boolean; status?: number; json: () => Promise<unknown> }>;

const mints = new Map<string, number[]>();

export function turnConfigured(env: NodeJS.ProcessEnv = process.env): boolean {
  return Boolean(env.CLOUDFLARE_TURN_KEY_ID?.trim() && env.CLOUDFLARE_TURN_API_TOKEN?.trim());
}

function allowMint(ip: string, now: number): boolean {
  const recent = (mints.get(ip) ?? []).filter((at) => now - at < 60_000);
  if (recent.length >= MINTS_PER_MINUTE) {
    mints.set(ip, recent);
    return false;
  }
  recent.push(now);
  mints.set(ip, recent);
  return true;
}

export async function mintIceServers(options?: {
  env?: NodeJS.ProcessEnv;
  fetchImpl?: FetchLike;
  ttl?: number;
  now?: number;
  ip?: string;
}): Promise<RelayIceServer[] | null> {
  const env = options?.env ?? process.env;
  const keyId = env.CLOUDFLARE_TURN_KEY_ID?.trim();
  const token = env.CLOUDFLARE_TURN_API_TOKEN?.trim();
  if (!keyId || !token) return null;
  if (options?.ip && !allowMint(options.ip, options.now ?? Date.now())) return null;
  const ttl = options?.ttl ?? TURN_TTL_SECONDS;
  try {
    const fetchImpl = options?.fetchImpl ?? fetch;
    const response = await fetchImpl(
      `https://rtc.live.cloudflare.com/v1/turn/keys/${encodeURIComponent(keyId)}/credentials/generate-ice-servers`,
      {
        method: "POST",
        headers: {
          authorization: `Bearer ${token}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({ ttl }),
      },
    );
    if (!response.ok) return null;
    const body = (await response.json()) as { iceServers?: unknown };
    const servers = relayIceServers(body?.iceServers);
    return servers.length ? servers : null;
  } catch {
    return null;
  }
}

export function attachVoice(app: Express): void {
  app.get("/api/voice", (_req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.json({ available: turnConfigured() });
  });

  app.get("/api/voice/ice", async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    if (!turnConfigured()) {
      res.status(503).json({ available: false });
      return;
    }
    const servers = await mintIceServers({ ip: clientAddress(req) });
    if (!servers) {
      res.status(503).json({ available: false });
      return;
    }
    res.json({ available: true, iceServers: servers });
  });
}
