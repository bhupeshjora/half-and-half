import { useEffect, useState, type CSSProperties, type ReactNode } from "react";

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

export function SponsorRibbon({ inset = true }: { inset?: boolean }) {
  const ad = useSponsors()["top-ribbon"];
  if (placementsHidden() || !ad) return null;
  return (
    <SponsorLink
      ad={ad}
      testId="sponsor-ribbon"
      className={`flex min-h-8 shrink-0 items-center justify-center gap-2 bg-ink px-3 text-center text-xs font-medium text-paper ${inset ? "pt-[env(safe-area-inset-top)]" : ""}`}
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
  if (placementsHidden() || !ad) return null;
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
  if (placementsHidden() || !ad) return null;
  return (
    <SponsorLink
      ad={ad}
      testId="reveal-sponsor"
      className="mt-2 flex w-full shrink-0 items-center justify-between gap-3 rounded-2xl border border-ink/10 bg-white px-3 py-2 text-left"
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
  if (placementsHidden() || !ad) return null;
  return { brandName: ad.brandName, url: ad.url };
}

export function usePngSponsor(): string | null {
  const ad = useSponsors()["png-watermark"];
  if (placementsHidden() || !ad) return null;
  return ad.brandName;
}

const SPONSOR_FORM = "https://tally.so/r/rDlJ9p";

/** Flip to true to bring the full set of placements back. */
export const SHOW_SPONSOR_PLACEMENTS = false;

function placementsHidden(): boolean {
  return !SHOW_SPONSOR_PLACEMENTS;
}

const CARD_IDS = ["card-1", "card-2", "card-3", "card-4", "card-5", "card-6"] as const;

function tallyLink(testId: string, className: string, delay: string, children: ReactNode) {
  return (
    <a
      href={SPONSOR_FORM}
      target="_blank"
      rel="noopener noreferrer"
      data-testid={testId}
      className={className}
      style={{ "--shimmer": delay } as CSSProperties}
    >
      {children}
    </a>
  );
}

export function FeaturedOpenRibbon() {
  const ad = useSponsors()["top-ribbon"];
  if (placementsHidden() || ad) return null;
  return (
    <div className="flex shrink-0 justify-center">
      {tallyLink(
        "open-ribbon",
        "open-spot open-ribbon inline-flex max-w-full items-center justify-center rounded-full px-4 py-1.5 text-center text-[13px] font-bold text-ink sm:px-5 sm:text-sm",
        "0.2s",
        <>
          <span className="lg:hidden">Featured: Your Brand →</span>
          <span className="hidden lg:inline">Featured: Your Brand — short pitch →</span>
        </>,
      )}
    </div>
  );
}

export function UnderPlayOpen() {
  const ad = useSponsors()["landing-pill"];
  if (placementsHidden() || ad) return null;
  return tallyLink(
    "open-landing",
    "open-spot open-play mt-3 flex h-11 w-full max-w-sm items-center justify-center rounded-full text-sm font-bold text-ink",
    "0.8s",
    "Your Brand →",
  );
}

function Diamond() {
  return (
    <span className="grid h-7 w-7 shrink-0 place-items-center rounded-md border border-[#3563b8]" aria-hidden="true">
      <span className="block h-1.5 w-1.5 rotate-45 border border-[#3563b8]" />
    </span>
  );
}

function BrandCard({ slotId, delay }: { slotId: (typeof CARD_IDS)[number]; delay: string }) {
  const ad = useSponsors()[slotId];
  if (ad) {
    return (
      <a
        href={ad.url}
        target="_blank"
        rel="noopener noreferrer"
        data-testid={`sponsor-${slotId}`}
        className="brand-card flex min-w-0 items-center gap-2 px-2.5 py-2 text-left"
      >
        <Diamond />
        <span className="min-w-0">
          <span className="block truncate text-sm font-bold text-ink">{ad.brandName}</span>
          <span className="block truncate text-[11px] text-ink/55">{ad.tagline || "Sponsored →"}</span>
        </span>
      </a>
    );
  }
  return tallyLink(
    `open-${slotId}`,
    "brand-card open-spot flex min-w-0 items-center gap-2 px-2.5 py-2 text-left",
    delay,
    <>
      <Diamond />
      <span className="min-w-0">
        <span className="block truncate text-sm font-bold text-ink">Your Brand</span>
        <span className="block truncate text-[11px] text-ink/55">Sponsored →</span>
      </span>
    </>,
  );
}

export function BrandRail({ side }: { side: "left" | "right" | "row" }) {
  if (placementsHidden()) return null;
  const ids = side === "left" ? CARD_IDS.slice(0, 3) : side === "right" ? CARD_IDS.slice(3) : CARD_IDS;
  const cards = ids.map((id) => <BrandCard key={`${side}-${id}`} slotId={id} delay={`${CARD_IDS.indexOf(id) * 0.35}s`} />);
  if (side === "row") {
    return (
      <div className="mt-3 w-full min-[1024px]:hidden">
        <div className="card-rail p-2">
          <div className="card-scroll flex gap-2">{cards}</div>
        </div>
        <p className="mt-1 text-center text-[11px] tracking-wide text-ink/45">swipe → 6 cards</p>
      </div>
    );
  }
  return <aside className="card-rail hidden min-h-0 flex-col justify-center gap-2 p-2 min-[1024px]:flex">{cards}</aside>;
}

export function FooterOpenCredit() {
  const ad = useSponsors()["footer-credit"];
  if (placementsHidden() || ad) return null;
  return tallyLink(
    "open-footer",
    "open-spot open-credit inline-flex items-center justify-center rounded-full px-3 py-1 text-[12px] font-bold text-ink",
    "1.4s",
    "Powered by Your Brand →",
  );
}

/** The one vacant slot kept on the landing page while other placements are hidden. */
export function LandingSponsorSlot() {
  if (SHOW_SPONSOR_PLACEMENTS) return null;
  return (
    <a
      href="/sponsor"
      data-testid="sponsor-slot"
      className="mx-auto mb-1 inline-flex items-center justify-center rounded-full border border-dashed border-ink/25 px-3 py-1 text-[12px] font-medium text-ink/45 hover:text-ink"
    >
      Your brand here →
    </a>
  );
}

export function RevealOpenSpot() {
  const ad = useSponsors()["reveal-card"];
  if (placementsHidden() || ad) return null;
  return (
    <div className="mx-auto mt-1 w-full max-w-lg shrink-0 px-1">
      {tallyLink(
        "open-reveal",
        "open-spot flex w-full flex-wrap items-center justify-center gap-x-2 gap-y-0.5 rounded-2xl px-3 py-1.5 text-center text-[12px] leading-tight sm:text-[13px]",
        "1s",
        <>
          <span className="inline-flex items-center gap-1.5 text-[10px] font-bold tracking-[0.14em] text-[#e85d4a]">
            <span className="open-dot" aria-hidden="true" />
            OPEN SPOT
          </span>
          <span className="font-semibold text-ink">Your brand on every reveal</span>
          <span className="font-semibold text-ink/70">Sponsor ↗</span>
        </>,
      )}
    </div>
  );
}
