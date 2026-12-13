import { useEffect, useState, type ReactNode } from "react";

export type LiveSponsor = {
  slotId: string;
  brandName: string;
  tagline: string;
  url: string;
  expiresAt: string;
};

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

const SPONSOR_FORM = "https://tally.so/r/rDlJ9p";

function OpenSpot({
  testId,
  title,
  action,
  className,
}: {
  testId: string;
  title: string;
  action: string;
  className: string;
}) {
  return (
    <a href={SPONSOR_FORM} target="_blank" rel="noopener noreferrer" data-testid={testId} className={className}>
      <span className="inline-flex items-center gap-1.5 text-[10px] font-bold tracking-[0.14em] text-[#e85d4a]">
        <span className="open-dot" aria-hidden="true" />
        OPEN SPOT
      </span>
      <span className="font-semibold text-ink">{title}</span>
      <span className="font-semibold text-ink/70">{action}</span>
    </a>
  );
}

export function LandingOpenSpot() {
  const ad = useSponsors()["landing-pill"];
  if (ad) return null;
  return (
    <div className="flex shrink-0 justify-center px-4 pb-1">
      <OpenSpot
        testId="open-landing"
        title="Your brand here"
        action="Sponsor this spot ↗"
        className="open-spot inline-flex max-w-full flex-wrap items-center justify-center gap-x-2 gap-y-0.5 rounded-full px-3 py-1.5 text-[12px] leading-tight sm:text-[13px]"
      />
    </div>
  );
}

export function RevealOpenSpot() {
  const ad = useSponsors()["reveal-card"];
  if (ad) return null;
  return (
    <div className="mx-auto mt-1 w-full max-w-lg shrink-0 px-1">
      <OpenSpot
        testId="open-reveal"
        title="Your brand on every reveal"
        action="Sponsor ↗"
        className="open-spot flex w-full flex-wrap items-center justify-center gap-x-2 gap-y-0.5 rounded-2xl px-3 py-1.5 text-center text-[12px] leading-tight sm:text-[13px]"
      />
    </div>
  );
}
