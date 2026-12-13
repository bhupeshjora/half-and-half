import { useEffect, useState, type ReactNode } from "react";

export type LiveSponsor = {
  slotId: string;
  brandName: string;
  tagline: string;
  url: string;
  expiresAt: string;
};

const RAIL = ["card-1", "card-2", "card-3", "card-4", "card-5", "card-6"] as const;

let cache: Record<string, LiveSponsor> | null = null;
let pending: Promise<Record<string, LiveSponsor>> | null = null;

function safeUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    return url.toString();
  } catch {
    return null;
  }
}

function parseSponsors(data: unknown): Record<string, LiveSponsor> {
  const active = data && typeof data === "object" && "active" in data ? (data as { active?: unknown }).active : null;
  if (!Array.isArray(active)) return {};
  const now = Date.now();
  const next: Record<string, LiveSponsor> = {};
  for (const item of active) {
    if (!item || typeof item !== "object") continue;
    const row = item as Partial<LiveSponsor>;
    if (typeof row.slotId !== "string" || typeof row.brandName !== "string") continue;
    if (typeof row.expiresAt !== "string" || Date.parse(row.expiresAt) <= now) continue;
    const url = safeUrl(row.url);
    if (!url) continue;
    next[row.slotId] = {
      slotId: row.slotId,
      brandName: row.brandName,
      tagline: typeof row.tagline === "string" ? row.tagline : "",
      url,
      expiresAt: row.expiresAt,
    };
  }
  return next;
}

function loadSponsors(): Promise<Record<string, LiveSponsor>> {
  if (cache) return Promise.resolve(cache);
  pending ??= fetch("/api/sponsors", { cache: "no-store" })
    .then((res) => (res.ok ? res.json() : null))
    .then((data) => {
      cache = parseSponsors(data);
      return cache;
    })
    .catch(() => {
      cache = {};
      return cache;
    });
  return pending;
}

export function useSponsors(): Record<string, LiveSponsor> {
  const [map, setMap] = useState<Record<string, LiveSponsor>>(cache ?? {});
  useEffect(() => {
    let alive = true;
    void loadSponsors().then((next) => {
      if (alive && Object.keys(next).length > 0) setMap(next);
    });
    return () => {
      alive = false;
    };
  }, []);
  return map;
}

function SponsorLink({
  ad,
  className,
  testId,
  children,
}: {
  ad: LiveSponsor;
  className: string;
  testId: string;
  children: ReactNode;
}) {
  return (
    <a href={ad.url} target="_blank" rel="noopener noreferrer" data-testid={testId} className={className}>
      {children}
    </a>
  );
}

export function SponsorRibbon() {
  const ad = useSponsors()["top-ribbon"];
  if (!ad) return null;
  return (
    <SponsorLink
      ad={ad}
      testId="sponsor-ribbon"
      className="flex min-h-8 shrink-0 items-center justify-center gap-2 bg-ink px-3 pt-[env(safe-area-inset-top)] text-center text-xs font-medium text-paper"
    >
      <span className="text-verm">Featured</span>
      <span className="truncate">
        {ad.brandName}
        {ad.tagline ? ` — ${ad.tagline}` : ""} →
      </span>
    </SponsorLink>
  );
}

export function LandingPill() {
  const ad = useSponsors()["landing-pill"];
  if (!ad) return null;
  return (
    <SponsorLink
      ad={ad}
      testId="landing-pill"
      className="mt-3 inline-flex max-w-sm items-center gap-2 rounded-full border border-ink/10 bg-white px-3 py-1 text-xs text-ink/70"
    >
      <span className="font-semibold text-ink">{ad.brandName}</span>
      {ad.tagline ? <span className="truncate">{ad.tagline}</span> : null}
    </SponsorLink>
  );
}

function CardFace({ ad }: { ad: LiveSponsor }) {
  return (
    <SponsorLink ad={ad} testId={`sponsor-${ad.slotId}`} className="block rounded-2xl border border-ink/10 bg-white px-3 py-2 text-left">
      <span className="block truncate text-sm font-semibold">{ad.brandName}</span>
      {ad.tagline ? <span className="block truncate text-xs text-ink/55">{ad.tagline}</span> : null}
    </SponsorLink>
  );
}

export function LandingRails() {
  const map = useSponsors();
  const ads = RAIL.map((id) => map[id]).filter((ad): ad is LiveSponsor => Boolean(ad));
  if (ads.length === 0) return null;
  const left = ads.filter((ad) => ad.slotId === "card-1" || ad.slotId === "card-2" || ad.slotId === "card-3");
  const right = ads.filter((ad) => ad.slotId === "card-4" || ad.slotId === "card-5" || ad.slotId === "card-6");
  return (
    <>
      {left.length > 0 && (
        <div className="fixed top-28 left-4 z-10 hidden w-44 flex-col gap-2 min-[1180px]:flex">
          {left.map((ad) => (
            <CardFace key={ad.slotId} ad={ad} />
          ))}
        </div>
      )}
      {right.length > 0 && (
        <div className="fixed top-28 right-4 z-10 hidden w-44 flex-col gap-2 min-[1180px]:flex">
          {right.map((ad) => (
            <CardFace key={ad.slotId} ad={ad} />
          ))}
        </div>
      )}
      <div className="flex w-full shrink-0 gap-2 overflow-x-auto px-4 pb-1 min-[1180px]:hidden">
        {ads.map((ad) => (
          <div key={ad.slotId} className="w-44 shrink-0">
            <CardFace ad={ad} />
          </div>
        ))}
      </div>
    </>
  );
}

export function RevealSponsor() {
  const ad = useSponsors()["reveal-card"];
  if (!ad) return null;
  return (
    <SponsorLink
      ad={ad}
      testId="reveal-sponsor"
      className="mt-2 flex w-full shrink-0 items-center justify-between gap-3 rounded-2xl border border-ink/10 bg-white px-3 py-2 text-left min-[1180px]:fixed min-[1180px]:top-24 min-[1180px]:right-5 min-[1180px]:mt-0 min-[1180px]:w-60 min-[1180px]:flex-col min-[1180px]:items-start"
    >
      <span className="text-[10px] font-semibold tracking-[0.14em] text-ink/45 uppercase">Sponsor</span>
      <span className="min-w-0">
        <span className="block truncate text-sm font-semibold">{ad.brandName}</span>
        {ad.tagline ? <span className="block truncate text-xs text-ink/60">{ad.tagline}</span> : null}
      </span>
    </SponsorLink>
  );
}

export function useFooterCredit(): { brandName: string; url: string } | null {
  const ad = useSponsors()["footer-credit"];
  if (!ad) return null;
  return { brandName: ad.brandName, url: ad.url };
}

export function usePngSponsor(): string | null {
  return useSponsors()["png-watermark"]?.brandName ?? null;
}
