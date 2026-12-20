import { normalizeAssetBase, rewriteHtmlAssets, rewriteManifestAssets } from "../shared/assets.js";

/** Runtime CDN origin. Render injects env vars when the container starts, after the Docker build. */
export function serverAssetBase(): string {
  return normalizeAssetBase(process.env.ASSET_BASE_URL || process.env.VITE_ASSET_BASE_URL);
}

export function htmlForClient(html: string): string {
  return rewriteHtmlAssets(html, serverAssetBase());
}

export function manifestForClient(raw: string): string {
  return rewriteManifestAssets(raw, serverAssetBase());
}
