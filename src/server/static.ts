import { createHash } from "node:crypto";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { brotliCompressSync, constants, gzipSync } from "node:zlib";
import type { Express, Request, Response } from "express";
import { isCdnAssetPath } from "../shared/assets.js";
import { htmlForClient, manifestForClient, serverAssetBase } from "./assets.js";

export type Asset = {
  raw: Buffer;
  br?: Buffer;
  gzip?: Buffer;
  etag: string;
  type: string;
};

const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".txt": "text/plain; charset=utf-8",
  ".webmanifest": "application/manifest+json",
};

const COMPRESS = new Set([".html", ".js", ".css", ".svg", ".json", ".txt"]);

function etag(body: Buffer): string {
  return `"${createHash("sha1").update(body).digest("hex").slice(0, 16)}"`;
}

function compressBrotli(body: Buffer): Buffer {
  return brotliCompressSync(body, { params: { [constants.BROTLI_PARAM_QUALITY]: 8 } });
}

function compressGzip(body: Buffer): Buffer {
  return gzipSync(body, { level: 6 });
}

function compress(body: Buffer): { br: Buffer; gzip: Buffer } {
  return { br: compressBrotli(body), gzip: compressGzip(body) };
}

export function loadClient(root: string): Map<string, Asset> {
  const assets = new Map<string, Asset>();
  const walk = (dir: string, prefix: string) => {
    for (const name of readdirSync(dir)) {
      const abs = path.join(dir, name);
      const rel = `${prefix}/${name}`;
      if (statSync(abs).isDirectory()) {
        walk(abs, rel);
        continue;
      }
      const ext = path.extname(name).toLowerCase();
      const raw = readFileSync(abs);
      const packed = COMPRESS.has(ext) ? compress(raw) : {};
      assets.set(rel, { raw, ...packed, etag: etag(raw), type: TYPES[ext] ?? "application/octet-stream" });
    }
  };
  walk(root, "");
  return assets;
}

export function cacheControlFor(urlPath: string): string {
  if (urlPath.startsWith("/assets/")) return "public, max-age=31536000, immutable";
  if (urlPath.startsWith("/flags/")) return "public, max-age=604800, stale-while-revalidate=86400";
  if (urlPath.startsWith("/sponsor-previews/") || urlPath.endsWith(".png") || urlPath.endsWith(".ico") || urlPath.endsWith(".svg")) {
    return "public, max-age=86400";
  }
  if (urlPath === "/site.webmanifest") return "public, max-age=300";
  return "no-cache";
}

/** Public static files are loaded from the page origin and from the CDN subdomain. */
export function applyStaticCors(res: Response, urlPath: string): void {
  if (!isCdnAssetPath(urlPath) && urlPath !== "/site.webmanifest") return;
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, HEAD, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "*");
  res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
}

function accepts(req: Request, coding: string): boolean {
  const header = req.headers["accept-encoding"];
  const value = Array.isArray(header) ? header.join(",") : header ?? "";
  return value.split(",").some((part) => part.trim().startsWith(coding));
}

function sendBuffer(
  req: Request,
  res: Response,
  asset: Pick<Asset, "raw" | "br" | "gzip" | "etag">,
  type: string,
  cacheControl: string,
  urlPath = "",
): void {
  applyStaticCors(res, urlPath);
  // Compress only the encoding this client asked for. Doing brotli and gzip on
  // every unique JSON body burned CPU while thousands of players were online.
  let encoded = "";
  if (accepts(req, "br")) {
    asset.br ??= compressBrotli(asset.raw);
    encoded = "br";
  } else if (accepts(req, "gzip")) {
    asset.gzip ??= compressGzip(asset.raw);
    encoded = "gzip";
  }
  const body = encoded === "br" ? asset.br! : encoded === "gzip" ? asset.gzip! : asset.raw;
  res.setHeader("ETag", asset.etag);
  res.setHeader("Cache-Control", cacheControl);
  if (encoded) res.setHeader("Vary", "Accept-Encoding");
  const inm = req.headers["if-none-match"];
  if (inm === asset.etag) {
    res.statusCode = 304;
    res.end();
    return;
  }
  res.statusCode = 200;
  res.setHeader("Content-Type", type);
  if (encoded) res.setHeader("Content-Encoding", encoded);
  res.setHeader("Content-Length", body.length);
  if (req.method === "HEAD") {
    res.end();
    return;
  }
  res.end(body);
}

const textCache = new Map<string, Asset>();

/** Reuse a packed body while the text stays the same. Compression happens on first send. */
export function packText(body: string, type: string): Asset {
  const raw = Buffer.from(body);
  return { raw, etag: etag(raw), type };
}

export function sendPacked(req: Request, res: Response, asset: Asset, cacheControl: string): void {
  sendBuffer(req, res, asset, asset.type, cacheControl);
}

/** Compress a string once and reuse the bytes while the text stays the same. */
export function sendEncoded(req: Request, res: Response, body: string, type: string, cacheControl: string): void {
  let asset = textCache.get(body);
  if (!asset) {
    asset = packText(body, type);
    if (textCache.size > 24) textCache.clear();
    textCache.set(body, asset);
  }
  sendBuffer(req, res, asset, type, cacheControl);
}

/** Short-lived packed response. Live counters stay fresh enough for the public pages. */
export class TimedPacked {
  private at = 0;
  private packed: Asset | null = null;

  constructor(private readonly ttlMs: number) {}

  get(now: number, build: () => { body: string; type: string }): Asset {
    if (this.packed && now >= this.at && now - this.at < this.ttlMs) return this.packed;
    const next = build();
    this.packed = packText(next.body, next.type);
    this.at = now;
    return this.packed;
  }

  clear(): void {
    this.packed = null;
    this.at = 0;
  }
}

function packedHtml(html: string): Asset {
  return packText(htmlForClient(html), "text/html; charset=utf-8");
}

export function attachClient(app: Express, root: string): void {
  const assets = loadClient(root);
  const rawIndex = assets.get("/index.html");
  const index = rawIndex ? packedHtml(rawIndex.raw.toString("utf8")) : undefined;
  const rawManifest = assets.get("/site.webmanifest");
  const manifest =
    rawManifest && serverAssetBase()
      ? packText(manifestForClient(rawManifest.raw.toString("utf8")), rawManifest.type)
      : rawManifest;
  app.use((req, res, next) => {
    if (req.path.startsWith("/api") || req.path.startsWith("/ws")) return next();
    if (req.method === "OPTIONS") {
      if (!isCdnAssetPath(req.path) && req.path !== "/site.webmanifest") return next();
      applyStaticCors(res, req.path);
      res.statusCode = 204;
      res.end();
      return;
    }
    if (req.method !== "GET" && req.method !== "HEAD") return next();
    if (req.path === "/site.webmanifest" && manifest) {
      sendBuffer(req, res, manifest, manifest.type, cacheControlFor(req.path), req.path);
      return;
    }
    const asset = assets.get(req.path);
    if (asset && req.path !== "/index.html") {
      sendBuffer(req, res, asset, asset.type, cacheControlFor(req.path), req.path);
      return;
    }
    if (req.path === "/index.html" && index) {
      sendBuffer(req, res, index, index.type, "no-cache");
      return;
    }
    if (!index || req.path.includes(".")) {
      next();
      return;
    }
    sendBuffer(req, res, index, index.type, "no-cache");
  });
}
