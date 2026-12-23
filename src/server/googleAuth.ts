import { createPublicKey, createVerify, type JsonWebKey } from "node:crypto";

const GOOGLE_JWKS = "https://www.googleapis.com/oauth2/v3/certs";
const ISSUERS = new Set(["https://accounts.google.com", "accounts.google.com"]);
const CLOCK_SKEW_SEC = 60;

export type GoogleIdentity = {
  sub: string;
  email: string;
  emailVerified: true;
};

export type GoogleKeySet = { keys: JsonWebKey[] };

type JwtHeader = { alg?: string; kid?: string; typ?: string };
type JwtPayload = {
  iss?: unknown;
  aud?: unknown;
  exp?: unknown;
  iat?: unknown;
  sub?: unknown;
  email?: unknown;
  email_verified?: unknown;
};

let cachedKeys: { keys: JsonWebKey[]; until: number } | null = null;

function decodePart(part: string): unknown {
  const padded = part.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((part.length + 3) % 4);
  return JSON.parse(Buffer.from(padded, "base64").toString("utf8"));
}

function audienceMatches(aud: unknown, clientId: string): boolean {
  if (typeof aud === "string") return aud === clientId;
  return Array.isArray(aud) && aud.length === 1 && aud[0] === clientId;
}

export async function loadGoogleKeys(fetcher: typeof fetch = fetch): Promise<JsonWebKey[]> {
  const now = Date.now();
  if (cachedKeys && cachedKeys.until > now) return cachedKeys.keys;
  const response = await fetcher(GOOGLE_JWKS, { headers: { accept: "application/json" } });
  if (!response.ok) throw new Error("Google keys unavailable");
  const body = (await response.json()) as GoogleKeySet;
  if (!body || !Array.isArray(body.keys)) throw new Error("Google keys unavailable");
  const cacheControl = response.headers.get("cache-control") ?? "";
  const maxAge = Number(/max-age=(\d+)/.exec(cacheControl)?.[1] ?? 3600);
  cachedKeys = { keys: body.keys, until: now + Math.max(60, Math.min(maxAge, 86_400)) * 1000 };
  return body.keys;
}

export function clearGoogleKeyCache(): void {
  cachedKeys = null;
}

export async function verifyGoogleIdToken(
  token: unknown,
  clientId: string,
  keys: JsonWebKey[],
  nowSec = Math.floor(Date.now() / 1000),
): Promise<GoogleIdentity | null> {
  if (typeof token !== "string" || token.length < 20 || token.length > 4096 || !clientId) return null;
  const parts = token.split(".");
  if (parts.length !== 3 || !parts[0] || !parts[1] || !parts[2]) return null;
  let header: JwtHeader;
  let payload: JwtPayload;
  try {
    header = decodePart(parts[0]) as JwtHeader;
    payload = decodePart(parts[1]) as JwtPayload;
  } catch {
    return null;
  }
  if (header.alg !== "RS256" || typeof header.kid !== "string") return null;
  const jwk = keys.find((key) => key.kid === header.kid && (key.kty === "RSA" || key.alg === "RS256" || !key.alg));
  if (!jwk) return null;
  let signature: Buffer;
  try {
    signature = Buffer.from(parts[2].replace(/-/g, "+").replace(/_/g, "/"), "base64");
  } catch {
    return null;
  }
  try {
    const verifier = createVerify("RSA-SHA256");
    verifier.update(`${parts[0]}.${parts[1]}`);
    verifier.end();
    const publicKey = createPublicKey({ key: jwk, format: "jwk" });
    if (!verifier.verify(publicKey, signature)) return null;
  } catch {
    return null;
  }
  if (typeof payload.iss !== "string" || !ISSUERS.has(payload.iss)) return null;
  if (!audienceMatches(payload.aud, clientId)) return null;
  if (typeof payload.exp !== "number" || payload.exp <= nowSec - CLOCK_SKEW_SEC) return null;
  if (typeof payload.iat === "number" && payload.iat > nowSec + CLOCK_SKEW_SEC) return null;
  if (typeof payload.sub !== "string" || payload.sub.length < 4 || payload.sub.length > 255) return null;
  if (typeof payload.email !== "string") return null;
  const email = payload.email.trim().toLowerCase();
  if (!email.includes("@") || email.length > 254) return null;
  if (payload.email_verified !== true && payload.email_verified !== "true") return null;
  return { sub: payload.sub, email, emailVerified: true };
}
