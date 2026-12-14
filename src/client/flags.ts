/** Two-letter code for a missing flag, or ?? when the country is unknown. */
export function flagLabel(code: string): string {
  const normalized = code.trim().toUpperCase();
  return /^[A-Z]{2}$/.test(normalized) ? normalized : "??";
}

/** Same-origin flag art in public/flags, so the card canvas is not tainted. */
export function flagSrc(code: string): string | undefined {
  const normalized = code.trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(normalized)) return undefined;
  return `/flags/${normalized.toLowerCase()}.svg`;
}

const images = new Map<string, HTMLImageElement>();

export function loadFlag(code: string): Promise<HTMLImageElement | null> {
  const src = flagSrc(code);
  if (!src) return Promise.resolve(null);
  const cached = images.get(src);
  if (cached?.complete && cached.naturalWidth > 0) return Promise.resolve(cached);
  return new Promise((resolve) => {
    const img = new Image();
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
