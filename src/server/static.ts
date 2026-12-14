import { createHash } from "node:crypto";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { brotliCompressSync, constants, gzipSync } from "node:zlib";
import type { Express, Request, Response } from "express";

type Asset = {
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

function compress(body: Buffer): { br: Buffer; gzip: Buffer } {
  return {
    br: brotliCompressSync(body, { params: { [constants.BROTLI_PARAM_QUALITY]: 8 } }),
    gzip: gzipSync(body, { level: 6 }),
  };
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
  if (urlPath.startsWith("/sponsor-previews/") || urlPath.endsWith(".png") || urlPath.endsWith(".ico") || urlPath.endsWith(".svg")) {
    return "public, max-age=86400";
  }
  return "no-cache";
}

function accepts(req: Request, coding: string): boolean {
  const header = req.headers["accept-encoding"];
  const value = Array.isArray(header) ? header.join(",") : header ?? "";
  return value.split(",").some((part) => part.trim().startsWith(coding));
}

function sendBuffer(req: Request, res: Response, asset: Pick<Asset, "raw" | "br" | "gzip" | "etag">, type: string, cacheControl: string): void {
  const encoded = asset.br && accepts(req, "br") ? "br" : asset.gzip && accepts(req, "gzip") ? "gzip" : "";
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

/** Compress a string once and reuse the bytes while the text stays the same. */
export function sendEncoded(req: Request, res: Response, body: string, type: string, cacheControl: string): void {
  let asset = textCache.get(body);
  if (!asset) {
    const raw = Buffer.from(body);
    asset = { raw, ...compress(raw), etag: etag(raw), type };
    if (textCache.size > 24) textCache.clear();
    textCache.set(body, asset);
  }
  sendBuffer(req, res, asset, type, cacheControl);
}

export function attachClient(app: Express, root: string): void {
  const assets = loadClient(root);
  const index = assets.get("/index.html");
  app.use((req, res, next) => {
    if (req.method !== "GET" && req.method !== "HEAD") return next();
    if (req.path.startsWith("/api") || req.path.startsWith("/ws")) return next();
    const asset = assets.get(req.path);
    if (asset) {
      sendBuffer(req, res, asset, asset.type, cacheControlFor(req.path));
      return;
    }
    if (!index || req.path.includes(".")) {
      next();
      return;
    }
    sendBuffer(req, res, index, index.type, "no-cache");
  });
}
