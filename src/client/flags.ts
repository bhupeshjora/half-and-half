const modules = import.meta.glob("../../node_modules/country-flag-icons/3x2/*.svg", {
  query: "?url",
  import: "default",
  eager: true,
}) as Record<string, string>;

const byCode = new Map<string, string>();
for (const [file, url] of Object.entries(modules)) {
  const code = file.split("/").pop()?.replace(".svg", "").toUpperCase();
  if (code) byCode.set(code, url);
}

export function flagSrc(code: string): string | undefined {
  return byCode.get(code.toUpperCase());
}

const images = new Map<string, HTMLImageElement>();

export function loadFlag(code: string): Promise<HTMLImageElement | null> {
  const src = flagSrc(code);
  if (!src) return Promise.resolve(null);
  const cached = images.get(src);
  if (cached?.complete && cached.naturalWidth > 0) return Promise.resolve(cached);
  return new Promise((resolve) => {
    const img = cached ?? new Image();
    img.onload = () => {
      images.set(src, img);
      resolve(img);
    };
    img.onerror = () => resolve(null);
    if (!cached) {
      images.set(src, img);
      img.src = src;
    }
  });
}
