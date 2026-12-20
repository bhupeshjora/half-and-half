/** Normalize a CDN origin. Empty means same-origin paths. */
export function normalizeAssetBase(value: string | undefined | null): string {
  if (!value) return "";
  const trimmed = value.trim().replace(/\/+$/, "");
  if (!trimmed || trimmed === "/") return "";
  return trimmed;
}

/** Prefix a root-relative asset path with the CDN origin when one is configured. */
export function assetUrl(base: string, path: string): string {
  const clean = path.startsWith("/") ? path : `/${path}`;
  const origin = normalizeAssetBase(base);
  return origin ? `${origin}${clean}` : clean;
}

const STATIC_PATH =
  /^\/(?:assets\/|flags\/|sponsor-previews\/|favicon[^/]*|apple-touch-icon[^/]*|half-logo-token\.png)/;

/** True for files that may be loaded from the CDN subdomain. */
export function isCdnAssetPath(urlPath: string): boolean {
  return STATIC_PATH.test(urlPath);
}

/**
 * Point static file URLs in HTML at the CDN origin and expose that origin to
 * inline scripts. Page links, manifests, API routes, and the app origin stay put.
 */
export function rewriteHtmlAssets(html: string, base: string): string {
  const origin = normalizeAssetBase(base);
  if (!origin) return html;
  const rewritten = html.replace(
    /\b(href|src)=("|')(\/(?:assets\/|flags\/|sponsor-previews\/)[^"']*|\/favicon[^"']*|\/apple-touch-icon[^"']*|\/half-logo-token\.png)\2/g,
    (_match, attr: string, quote: string, path: string) => `${attr}=${quote}${origin}${path}${quote}`,
  );
  const withCrossOrigin = rewritten
    .replace(/<script(?![^>]*\bcrossorigin\b)([^>]*\btype="module"[^>]*)>/g, `<script crossorigin$1>`)
    .replace(/<link(?![^>]*\bcrossorigin\b)([^>]*\brel="stylesheet"[^>]*)>/g, `<link crossorigin$1>`);
  if (withCrossOrigin.includes("window.__HH_ASSET_BASE__=")) return withCrossOrigin;
  const snippet = `<script>window.__HH_ASSET_BASE__=${JSON.stringify(origin)}</script>`;
  if (withCrossOrigin.includes("<head>")) return withCrossOrigin.replace("<head>", `<head>${snippet}`);
  if (withCrossOrigin.includes("<head ")) return withCrossOrigin.replace(/<head([^>]*)>/, `<head$1>${snippet}`);
  return `${snippet}${withCrossOrigin}`;
}

/** Keep the web app manifest on the page origin, but load its icons from the CDN. */
export function rewriteManifestAssets(raw: string, base: string): string {
  const origin = normalizeAssetBase(base);
  if (!origin) return raw;
  try {
    const parsed = JSON.parse(raw) as { icons?: { src?: string }[] };
    if (!Array.isArray(parsed.icons)) return raw;
    parsed.icons = parsed.icons.map((icon) => {
      if (!icon || typeof icon.src !== "string" || !icon.src.startsWith("/")) return icon;
      return { ...icon, src: `${origin}${icon.src}` };
    });
    return `${JSON.stringify(parsed, null, 2)}\n`;
  } catch {
    return raw;
  }
}
