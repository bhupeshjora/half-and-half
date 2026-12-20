import { assetUrl, normalizeAssetBase } from "../shared/assets";

declare global {
  interface Window {
    __HH_ASSET_BASE__?: string;
  }
}

/** CDN origin injected at runtime, or a Vite build-time override. Empty keeps same-origin paths. */
export function clientAssetBase(): string {
  if (typeof window !== "undefined") {
    const injected = normalizeAssetBase(window.__HH_ASSET_BASE__);
    if (injected) return injected;
  }
  try {
    return normalizeAssetBase(import.meta.env.VITE_ASSET_BASE_URL);
  } catch {
    return "";
  }
}

/** Two-letter code for a missing flag, or ?? when the country is unknown. */
export function flagLabel(code: string): string {
  const normalized = code.trim().toUpperCase();
  return /^[A-Z]{2}$/.test(normalized) ? normalized : "??";
}

/** Flag art from public/flags, optionally on the CDN origin. Canvas loads use CORS. */
export function flagSrc(code: string): string | undefined {
  const normalized = code.trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(normalized)) return undefined;
  return assetUrl(clientAssetBase(), `/flags/${normalized.toLowerCase()}.svg`);
}

const images = new Map<string, HTMLImageElement>();

export function loadFlag(code: string): Promise<HTMLImageElement | null> {
  const src = flagSrc(code);
  if (!src) return Promise.resolve(null);
  const cached = images.get(src);
  if (cached?.complete && cached.naturalWidth > 0) return Promise.resolve(cached);
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      if (img.naturalWidth > 0) {
        images.set(src, img);
        resolve(img);
      } else {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = src;
  });
}
