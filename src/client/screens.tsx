import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { countryName } from "../shared/countries";
import { formatCount } from "../shared/format";
import { BRUSH_SIZES, COMMENT_LIMIT, HALF_ASPECT, INK_COLORS, REACTIONS, type Stroke } from "../shared/types";
import { GOLDEN_REWARD_COPY } from "../shared/golden";
import { ChristmasSnow, HollySprig } from "./ChristmasSnow";
import { useChristmasOpen } from "./christmas";
import { CARD_H, CARD_W, FRAME_H, FRAME_W, cardDataUrl, cardFile, downloadCard, paintFrame, xIntent, type CardData } from "./card";
import { AccountEntry } from "./AccountPanel";
import { useAccount } from "./account";
import { BattleStrip, ReportButton, StreakMark, StreakNote } from "./extras";
import { clientId } from "./id";
import { recordRound, readStreak } from "./streakStore";
import { VoiceCall } from "./voiceCall";
import { Flag, Logo, OnlineDot } from "./FlagMark";
import { loadFlag } from "./flags";
import { CARD_FALLBACK_MS, shouldUploadCard } from "../shared/cardUpload";
import { InkCanvas, type InkHandle } from "./InkCanvas";
import { BrandRail, FeaturedOpenRibbon, LandingPill, LandingSponsorSlot, RevealSponsor, SHOW_SPONSOR_PLACEMENTS, SponsorRibbon, UnderPlayOpen, usePngSponsor } from "./liveSponsors";
import { CaStrip, CoffeeMugButton, QuietFooter } from "./Support";
import { PromptLangChip } from "./i18n/PromptLangChip";
import { usePromptText } from "./i18n/usePromptText";
import { FollowPrompt, FollowXButton, XHeaderLink, XLogo } from "./xFollow";
import type { ChatLine, Floater, Phase } from "./useGame";
import type { ClientMessage, ServerMessage } from "../shared/types";

type BoardRow = {
  rank: number;
  code: string;
  name: string;
  flag: string;
  drawings: number;
};

function TickDrawings({ value }: { value: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const from = useRef<number | null>(null);
  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const label = (n: number) => `${formatCount(n)} ${n === 1 ? "drawing" : "drawings"}`;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (from.current == null || reduce) {
      from.current = value;
      node.textContent = label(value);
      return;
    }
    const startVal = from.current;
    if (startVal === value) return;
    const start = performance.now();
    let frame = 0;
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / 1000);
      const eased = 1 - (1 - t) ** 3;
      const next = Math.round(startVal + (value - startVal) * eased);
      from.current = next;
      node.textContent = label(next);
      if (t < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [value]);
  return <span ref={ref} className="text-[11px] text-ink/55" />;
}

function LandingPodium() {
  const [rows, setRows] = useState<BoardRow[] | null>(null);
  const spotRefs = useRef(new Map<string, HTMLDivElement>());
  const prevRects = useRef(new Map<string, DOMRect>());
  useEffect(() => {
    let stop = false;
    let timer = 0;
    let inflight = false;
    const schedule = () => {
      window.clearTimeout(timer);
      if (document.hidden) return;
      timer = window.setTimeout(load, 20000);
    };
    const load = () => {
      window.clearTimeout(timer);
      if (stop || document.hidden || inflight) return;
      inflight = true;
      fetch("/api/leaderboard", { cache: "no-store" })
        .then((res) => (res.ok ? res.json() : null))
        .then((data: { today?: BoardRow[] } | null) => {
          if (stop || !data || !Array.isArray(data.today)) return;
          setRows(data.today.slice(0, 3));
        })
        .catch(() => {})
        .finally(() => {
          inflight = false;
          if (!stop) schedule();
        });
    };
    const onVisible = () => {
      window.clearTimeout(timer);
      if (!document.hidden) load();
    };
    document.addEventListener("visibilitychange", onVisible);
    load();
    return () => {
      stop = true;
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);
  const order = !rows ? [] : rows.length >= 3 ? [rows[1], rows[0], rows[2]] : rows.length === 2 ? [rows[1], rows[0]] : rows;
  useLayoutEffect(() => {
    const measured = new Map<string, DOMRect>();
    for (const [code, el] of spotRefs.current) {
      el.style.transition = "none";
      el.style.transform = "";
      measured.set(code, el.getBoundingClientRect());
    }
    for (const [code, el] of spotRefs.current) {
      const prev = prevRects.current.get(code);
      const next = measured.get(code);
      if (!prev || !next) continue;
      const dx = prev.left - next.left;
      const dy = prev.top - next.top;
      if (Math.abs(dx) < 1 && Math.abs(dy) < 1) continue;
      el.style.transform = `translate(${dx}px, ${dy}px)`;
      requestAnimationFrame(() => {
        el.style.transition = "transform .6s ease";
        el.style.transform = "";
      });
    }
    prevRects.current = measured;
  }, [order]);
  return (
    <a
      href="/leaderboard"
      data-testid="leaderboard-link"
      className="relative mt-4 w-full max-w-sm overflow-hidden rounded-3xl border border-ink/10 bg-white px-2 pt-3 pb-3 text-ink no-underline shadow-[0_10px_28px_rgba(26,18,11,0.06)]"
    >
      <svg viewBox="0 0 36 36" aria-hidden="true" className="pointer-events-none absolute -left-1 -top-1 h-9 w-9 text-verm">
        <path d="M6 30a22 22 0 0 1 24-24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
      </svg>
      <div className="flex items-center justify-between px-2 pb-2">
        <span className="inline-flex items-center gap-1.5 text-sm font-semibold">
          <svg viewBox="0 0 16 16" aria-hidden="true" className="h-3.5 w-3.5">
            <path d="M2 13V8h3v5H2Zm4.5 0V3h3v10h-3ZM11 13V6h3v7h-3Z" fill="currentColor" />
          </svg>
          Leaderboard
        </span>
        <span className="text-xs font-semibold text-ink/70">See more →</span>
      </div>
      <div className="grid grid-cols-3 divide-x divide-ink/10">
        {order.map((row) =>
          row ? (
            <div
              key={row.code}
              ref={(node) => {
                if (node) spotRefs.current.set(row.code, node);
                else spotRefs.current.delete(row.code);
              }}
              className="flex min-w-0 flex-col items-center px-1 py-1"
            >
              <Flag code={row.code} className="h-4 w-6" />
              <span className="mt-1 w-full truncate text-center text-[11px] font-semibold">{row.name}</span>
              <TickDrawings value={row.drawings} />
              <span
                className={`mt-1.5 grid h-5 w-5 place-items-center rounded-full text-[11px] font-bold ${row.rank === 1 ? "bg-verm text-white" : "bg-ink/10 text-ink"}`}
              >
                {row.rank}
              </span>
            </div>
          ) : null,
        )}
        {rows && rows.length === 0 && <span className="col-span-3 py-2 text-center text-xs text-ink/50">No drawings yet today</span>}
      </div>
    </a>
  );
}

/** Shared top bar. The homepage adds the flag and live count; drawing and reveal keep the language chip. */
function ScreenHeader({
  onHome,
  country,
  online = null,
  className = "",
}: {
  onHome?: () => void;
  country?: string;
  online?: number | null;
  className?: string;
}) {
  const phone = usePhone();
  const account = useAccount();
  const presence = country !== undefined;
  return (
    <div className={`flex w-full shrink-0 items-center justify-between gap-2 border-b border-ink/10 pb-2 sm:border-0 sm:pb-0 ${className}`}>
      <div className="flex min-w-0 items-center gap-1.5">
        <Logo onHome={onHome} />
        {presence ? <StreakMark count={account.signedIn ? account.streak : readStreak()} compact /> : null}
      </div>
      <div className="flex shrink-0 items-center gap-px min-[360px]:gap-1 max-[359px]:[&_button>svg:last-child]:hidden">
        {presence ? (
          <span
            data-testid="your-flag"
            title={country && country !== "unknown" ? countryName(country) : "Unknown country"}
            className="inline-flex h-7 items-center rounded-full border border-ink/15 bg-white px-1.5"
          >
            <Flag code={country ?? "unknown"} className="h-3.5 w-5" />
          </span>
        ) : null}
        {presence ? <OnlineDot count={online} /> : null}
        <PromptLangChip caret={phone} />
        <AccountEntry />
        <XHeaderLink className="max-sm:hidden" />
      </div>
    </div>
  );
}

export function Landing({
  online,
  country,
  notice,
  onStart,
  onFriend,
  onJoin,
  onHome,
}: {
  online: number | null;
  country: string;
  notice: string | null;
  onStart: () => void;
  onFriend: (secretSanta?: boolean) => void;
  onJoin: (code: string) => void;
  onHome: () => void;
}) {
  const [friendOpen, setFriendOpen] = useState(false);
  const christmas = useChristmasOpen();
  return (
    <main
      data-testid="landing"
      className="relative isolate flex h-auto min-h-dvh w-full flex-col gap-2 overflow-x-hidden overflow-y-auto"
    >
      {christmas ? <ChristmasSnow /> : null}
      <div data-testid="landing-top" className="relative z-10 h-0 shrink-0 overflow-hidden">
        <FeaturedOpenRibbon />
        <SponsorRibbon inset={false} />
      </div>
      <header
        data-testid="landing-header"
        className="relative z-30 mx-auto w-full max-w-lg shrink-0 px-2 pt-[max(12px,env(safe-area-inset-top))] sm:px-0"
      >
        <ScreenHeader country={country} online={online} onHome={onHome} />
      </header>
      <div className="@container relative z-10 mx-auto w-full max-w-lg shrink-0 px-[10px] min-[360px]:px-3 sm:px-0">
        <CaStrip />
      </div>
      <div className="relative z-10 mx-auto w-full max-w-lg shrink-0">
        <BattleStrip />
      </div>
      <div
        data-testid="landing-hero"
        className={
          SHOW_SPONSOR_PLACEMENTS
            ? "relative z-10 my-auto grid w-full shrink-0 grid-cols-1 items-center gap-4 min-[1024px]:grid-cols-[minmax(0,210px)_minmax(0,1fr)_minmax(0,210px)] min-[1024px]:px-5"
            : "relative z-10 my-auto grid w-full shrink-0 grid-cols-1 items-center"
        }
      >
        <BrandRail side="left" />
        <div className="mx-auto flex w-full max-w-lg flex-col items-center px-2 text-center sm:px-0">
          <div className="relative w-full pt-12">
            <Spark className="pointer-events-none absolute top-0 right-0" />
            {christmas ? <HollySprig className="pointer-events-none absolute top-1 left-0 h-7 w-11" /> : null}
            <h1 className="font-serif text-[clamp(2.35rem,8vw,4.4rem)] leading-[0.92] font-bold tracking-[-0.04em]">
              Two strangers.
              <br />
              One drawing.
            </h1>
          </div>
          <p className="mt-3 max-w-md text-sm text-ink/60 sm:text-lg">
            <span className="block font-serif text-[1.35rem] italic text-verm">25 seconds.</span>
            <span className="mt-1 block">Draw your half blind. See what you made.</span>
            {christmas ? (
              <span data-testid="christmas-note" className="mt-1 block text-xs font-semibold tracking-wide text-[#1F9D55]">
                Merry Christmas
              </span>
            ) : null}
          </p>
          <SplitSketch country={country} />
          <button
            type="button"
            data-testid="start"
            onClick={onStart}
            className="mt-4 flex h-14 w-full max-w-sm items-center justify-center rounded-full bg-ink text-base font-semibold text-paper"
          >
            Draw with a Stranger
            <span aria-hidden="true" className="ml-2">→</span>
          </button>
          <button
            type="button"
            data-testid="friend"
            onClick={() => setFriendOpen(true)}
            className="mt-2 flex h-12 w-full max-w-sm items-center justify-center gap-2 rounded-full border border-ink/25 bg-white text-sm font-semibold"
          >
            <svg viewBox="0 0 16 16" aria-hidden="true" className="h-4 w-4">
              <path d="M8 2.2 9.4 6H13l-2.8 2.2 1 3.6L8 9.8 4.8 11.8l1-3.6L3 6h3.6L8 2.2Z" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" />
            </svg>
            Play with a Friend
          </button>
          {notice && (
            <p data-testid="room-error" className="mt-3 max-w-sm text-sm font-medium text-verm">
              {notice}
            </p>
          )}
          <CoffeeMugButton />
          <LandingPodium />
          <a href="/hall-of-fame" data-testid="hall-link" className="mt-3 text-sm font-semibold text-ink">
            Hall of Fame →
          </a>
          <FollowXButton className="mt-3" />
          <p className="mt-3 text-xs font-medium tracking-wide text-ink/35">Play free · Instant</p>
          <LandingPill />
          <UnderPlayOpen />
          <BrandRail side="row" />
        </div>
        <BrandRail side="right" />
      </div>
      <div className="relative z-10 flex shrink-0 justify-center px-4">
        <LandingSponsorSlot />
      </div>
      <div className="relative z-10">
        <QuietFooter showOpenCredit />
      </div>
      {friendOpen && (
        <FriendDialog
          christmas={christmas}
          onClose={() => setFriendOpen(false)}
          onCreate={onFriend}
          onJoin={onJoin}
        />
      )}
    </main>
  );
}

function FriendDialog({
  christmas,
  onClose,
  onCreate,
  onJoin,
}: {
  christmas: boolean;
  onClose: () => void;
  onCreate: (secretSanta?: boolean) => void;
  onJoin: (code: string) => void;
}) {
  const [tab, setTab] = useState<"create" | "join">("create");
  const [code, setCode] = useState("");
  return (
    <div className="fixed inset-0 z-50 grid place-items-center px-4" role="presentation">
      <button type="button" aria-label="Close friend dialog" className="absolute inset-0 bg-ink/40" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="friend-title"
        className="relative w-[min(24rem,calc(100vw-2rem))] rounded-3xl border-2 border-ink bg-card p-5 shadow-[8px_8px_0_#1a120b]"
      >
        <h2 id="friend-title" className="font-serif text-3xl leading-none tracking-tight">
          Play with a friend
        </h2>
        <div className="mt-4 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setTab("create")}
            className={`h-10 rounded-full text-sm font-semibold ${tab === "create" ? "bg-ink text-paper" : "border border-ink/15 bg-white"}`}
          >
            Create room
          </button>
          <button
            type="button"
            onClick={() => setTab("join")}
            className={`h-10 rounded-full text-sm font-semibold ${tab === "join" ? "bg-ink text-paper" : "border border-ink/15 bg-white"}`}
          >
            Join with code
          </button>
        </div>
        {tab === "create" ? (
          <div className="mt-5">
            <p className="text-sm text-ink/70">A private room just for the two of you. Share the link, then draw.</p>
            <button
              type="button"
              onClick={() => onCreate(false)}
              className="mt-4 h-12 w-full rounded-full bg-ink text-sm font-semibold text-paper"
            >
              Create private room
            </button>
            {christmas ? (
              <button
                type="button"
                data-testid="secret-santa-room"
                onClick={() => onCreate(true)}
                className="mt-2 h-12 w-full rounded-full border border-[#1F9D55] bg-[#E7F6EC] text-sm font-semibold text-[#146C38]"
              >
                Create Secret Santa room
              </button>
            ) : null}
            {christmas ? (
              <p className="mt-2 text-xs text-ink/55">Each of you draws half of a gift. Neither half is shown until the reveal.</p>
            ) : null}
          </div>
        ) : (
          <form
            className="mt-5"
            onSubmit={(event) => {
              event.preventDefault();
              if (code.trim()) onJoin(code);
            }}
          >
            <input
              data-testid="room-code"
              value={code}
              maxLength={6}
              autoCapitalize="characters"
              placeholder="Room code"
              onChange={(event) => setCode(event.target.value.toUpperCase())}
              className="h-12 w-full rounded-full border border-ink/15 bg-paper px-4 text-center font-mono text-lg tracking-[0.28em] outline-none"
            />
            <button type="submit" data-testid="join-code" className="mt-3 h-12 w-full rounded-full bg-ink text-sm font-semibold text-paper">
              Join
            </button>
          </form>
        )}
        <button type="button" onClick={onClose} className="mt-3 h-10 w-full text-sm text-ink/60">
          Cancel
        </button>
      </div>
    </div>
  );
}

function Spark({ className = "", mirror = false }: { className?: string; mirror?: boolean }) {
  return (
    <svg width="44" height="44" viewBox="0 0 44 44" aria-hidden="true" className={className}>
      <g transform={mirror ? "translate(44 0) scale(-1 1)" : undefined}>
        <line x1="22" y1="40" x2="38" y2="40" stroke="#1A120B" strokeWidth="3" strokeLinecap="round" />
        <line x1="19.6" y1="31" x2="33.4" y2="23" stroke="#1A120B" strokeWidth="3" strokeLinecap="round" />
        <line x1="13" y1="24.4" x2="21" y2="10.6" stroke="#1A120B" strokeWidth="3" strokeLinecap="round" />
      </g>
    </svg>
  );
}

function SplitSketch({ country }: { country: string }) {
  return (
    <div className="relative mx-auto mt-6 w-[min(100%,220px)]">
      <Spark mirror className="pointer-events-none absolute top-0 left-0 -translate-x-[78%] -translate-y-1/3" />
      <div className="relative aspect-[5/3] overflow-hidden rounded-[22px] border border-ink/20 bg-white shadow-[0_10px_28px_rgba(26,18,11,0.08)]">
      <div className="absolute inset-y-3 left-1/2 border-l-2 border-dashed border-ink/70" />
      <div className="grid h-full grid-cols-2">
        <div className="flex items-center justify-center">
          <svg viewBox="0 0 80 70" className="h-16 w-20" aria-hidden="true">
            <path d="M14 48c6-18 14-26 28-14" fill="none" stroke="#E23A2B" strokeWidth="3.2" strokeLinecap="round" />
            <path d="M18 36c8 2 12 10 22 8" fill="none" stroke="#1A120B" strokeWidth="3" strokeLinecap="round" />
            <circle cx="40" cy="28" r="3" fill="#1A120B" />
          </svg>
        </div>
        <div className="flex flex-col items-center justify-center gap-2">
          <Flag code={country} className="h-6 w-9" />
          <span className="font-serif text-4xl leading-none text-ink/80">?</span>
        </div>
      </div>
      </div>
    </div>
  );
}

function usePhone() {
  const [phone, setPhone] = useState(() => window.matchMedia("(max-width: 639px)").matches);
  useEffect(() => {
    const media = window.matchMedia("(max-width: 639px)");
    const apply = () => setPhone(media.matches);
    apply();
    media.addEventListener("change", apply);
    return () => media.removeEventListener("change", apply);
  }, []);
  return phone;
}

export function DrawScreen({
  phase,
  remaining,
  onStrokes,
  onDone,
  onHome,
}: {
  phase: Extract<Phase, { name: "draw" }>;
  remaining: number;
  onStrokes: (strokes: Stroke[]) => void;
  onDone: () => void;
  onHome: () => void;
}) {
  const ink = useRef<InkHandle>(null);
  const [color, setColor] = useState<string>(INK_COLORS[0]);
  const [custom, setCustom] = useState<string | null>(null);
  const [size, setSize] = useState<number>(BRUSH_SIZES[1]);
  const [eraser, setEraser] = useState(false);
  const [fill, setFill] = useState(false);
  const { match, done, partnerDone, partnerLeft } = phase;
  const phone = usePhone();
  const [more, setMore] = useState(false);
  const total = match.durationMs;
  const seconds = Math.max(0, Math.ceil(remaining / 1000 - 1e-6));
  const urgent = seconds <= 3 && seconds > 0 && !done;
  const locked = done || remaining <= 0;
  const role = match.role;
  const englishPrompt = match.prompt;
  const shown = usePromptText(englishPrompt);
  const golden = match.golden === true;
  const secretSanta = match.secretSanta === true;

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const tag = (event.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      const meta = event.metaKey || event.ctrlKey;
      const key = event.key.toLowerCase();
      if (meta && key === "z") {
        event.preventDefault();
        if (event.shiftKey) ink.current?.redo();
        else ink.current?.undo();
        return;
      }
      if (meta && key === "y") {
        event.preventDefault();
        ink.current?.redo();
        return;
      }
      if (meta || event.altKey) return;
      if (key === "b") {
        setEraser(false);
        setFill(false);
      } else if (key === "e") {
        setEraser(true);
        setFill(false);
      } else if (key === "f") {
        setFill(true);
        setEraser(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, []);

  const seamRadius = role === "left" ? "26px 0 0 26px" : "0 26px 26px 0";
  const leftCountry = role === "left" ? match.you.country : match.partner.country;
  const rightCountry = role === "right" ? match.you.country : match.partner.country;
  const columnWidth = `min(100%, 42rem, calc((100dvh - 23.25rem) * ${HALF_ASPECT}))`;

  return (
    <main
      data-testid={golden ? "golden-draw" : "draw"}
      className="flex h-dvh flex-col overflow-hidden overscroll-x-none px-2 pt-[max(0.45rem,env(safe-area-inset-top))] pb-[max(0.45rem,env(safe-area-inset-bottom))] sm:px-5"
    >
      <div className={`mx-auto flex min-h-0 w-full flex-1 flex-col ${phone ? "" : "items-center"}`}>
      <div
        data-testid="draw-column"
        className={`flex min-h-0 w-full flex-col ${phone ? "flex-1" : ""}`}
        style={phone ? undefined : { width: columnWidth }}
      >
        <ScreenHeader onHome={onHome} className="mb-2 sm:mb-1" />
        <div className="@container mb-1 w-full min-w-0 shrink-0 px-[2px] min-[360px]:px-1 sm:px-0">
          <CaStrip />
        </div>
        <header className="shrink-0 sm:mb-1">
          <div data-testid="match-bar" className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              {phone ? (
                <p className={`flex items-center gap-1.5 text-base font-medium ${urgent ? "text-verm" : "text-ink"}`}>
                  <svg viewBox="0 0 16 16" aria-hidden="true" className="h-4 w-4">
                    <circle cx="8" cy="8" r="6" fill="none" stroke="currentColor" strokeWidth="1.4" />
                    <path d="M8 4.5V8l2.2 1.4" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
                  </svg>
                  <span data-testid="timer">{seconds}s left</span>
                </p>
              ) : (
                <Timer seconds={seconds} progress={remaining / total} urgent={urgent} />
              )}
            </div>
            <div className="flex shrink-0 items-center gap-1 text-[13px]">
              <FlagMarkSide code={leftCountry} you={role === "left"} />
              <span data-testid="you-label" className={role === "left" ? "font-semibold capitalize" : "capitalize text-ink/60"}>
                {role === "left" ? <span data-testid="role">left</span> : "left"}
              </span>
              <span className="text-ink/30">·</span>
              <FlagMarkSide code={rightCountry} you={role === "right"} />
              <span data-testid="partner-status" className={role === "right" ? "font-semibold capitalize" : `capitalize ${partnerLeft ? "text-verm" : "text-ink/60"}`}>
                {role === "right" ? <span data-testid="role">right</span> : "right"}
                <span className="sr-only">{partnerLeft ? " left" : partnerDone ? " done" : " drawing"}</span>
              </span>
            </div>
          </div>
          {golden ? (
            <p className="mt-2 sm:mt-1">
              <span data-testid="golden-badge" className="golden-badge">
                Golden round
              </span>
            </p>
          ) : null}
          {secretSanta ? (
            <p className="mt-2 sm:mt-1">
              <span data-testid="santa-badge" className="santa-badge">
                Secret Santa
              </span>
            </p>
          ) : null}
          <p
            data-testid="prompt"
            className={`mt-2 text-left font-serif text-[1.6rem] leading-tight font-bold tracking-tight sm:mt-1 sm:text-[clamp(1.15rem,2.4vw,1.7rem)] ${golden ? "text-gold-deep" : ""}`}
          >
            <span>Draw </span>
            <span dir={shown.dir} lang={shown.lang}>
              {shown.text}
              {shown.text.endsWith(".") ? "" : "."}
            </span>
          </p>
        </header>

        <div className={phone ? "mt-3 flex min-h-0 w-full flex-1 flex-col" : "w-full"}>
        <div
          data-testid="board"
          className={
            phone
              ? `relative min-h-0 w-full flex-1 overflow-hidden rounded-2xl border-2 bg-white ${golden ? "border-gold golden-board" : "border-ink"}`
              : `relative w-full overflow-hidden border-2 bg-white ${golden ? "border-gold golden-board" : `border-ink shadow-[8px_8px_0_#1a120b] ${urgent ? "shadow-[8px_8px_0_#e23a2b]" : ""}`}`
          }
          style={
            phone
              ? { touchAction: "none" }
              : {
                  aspectRatio: HALF_ASPECT,
                  borderRadius: seamRadius,
                  touchAction: "none",
                  borderRightColor: role === "left" ? "transparent" : undefined,
                  borderLeftColor: role === "right" ? "transparent" : undefined,
                }
          }
        >
            <InkCanvas
              ref={ink}
              tool={{ color, size, eraser, fill }}
              disabled={locked}
              onStrokes={onStrokes}
            />
            <div
              data-testid="seam"
              className={`pointer-events-none absolute inset-y-0 border-ink/80 ${role === "left" ? "right-0 border-r-2 border-dashed" : "left-0 border-l-2 border-dashed"}`}
            />
            <span
              className={`pointer-events-none absolute top-2.5 rounded-full bg-[#F3EDE3] px-2.5 py-1 text-[11px] font-medium text-ink/75 ${role === "left" ? "right-2.5" : "left-2.5"}`}
            >
              {role === "left" ? "Their half →" : "← Their half"}
            </span>
        </div>
        </div>
      </div>
      <div
        data-testid="draw-tools"
        className="mt-3 w-full shrink-0"
        style={phone ? undefined : { width: `min(100%, 42rem, max(16rem, calc((100dvh - 23.25rem) * ${HALF_ASPECT})))` }}
      >
          {partnerLeft && <p className="mb-1 text-center text-sm text-verm">Your stranger vanished. Finish your half anyway.</p>}
          {locked && !partnerLeft && (
            <p className="mb-1 text-center text-sm text-ink/60">{done ? "Holding still for the reveal." : "Time. Hold for the reveal."}</p>
          )}
          <div className="flex w-full items-center gap-2">
            <div data-testid="palette" className="grid min-w-0 flex-1 grid-cols-7 justify-items-center">
              {INK_COLORS.slice(0, 7).map((inkColor) => (
                <Swatch
                  key={inkColor}
                  inkColor={inkColor}
                  selected={!eraser && color === inkColor}
                  onPick={() => {
                    setColor(inkColor);
                    setEraser(false);
                  }}
                />
              ))}
            </div>
            <button
              type="button"
              data-testid="palette-more"
              aria-expanded={more}
              aria-label="More colors"
              onClick={() => setMore((value) => !value)}
              className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-ink/20 bg-white"
            >
              <svg
                viewBox="0 0 24 24"
                aria-hidden="true"
                className={`h-4 w-4 origin-center overflow-visible transition-transform duration-200 ease-out ${more ? "rotate-180" : ""}`}
              >
                <path
                  d="M6 9.25 12 15.25 18 9.25"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </button>
          </div>
          {more ? (
            <div data-testid="tool-tray" className="mt-2 rounded-2xl border border-ink/10 bg-white px-3 py-2.5">
              <div className="flex flex-wrap justify-center gap-2">
                {INK_COLORS.slice(7).map((inkColor) => (
                  <Swatch
                    key={inkColor}
                    inkColor={inkColor}
                    selected={!eraser && color === inkColor}
                    onPick={() => {
                      setColor(inkColor);
                      setEraser(false);
                    }}
                  />
                ))}
                <label
                  aria-label="Custom color"
                  className={`grid h-8 w-8 cursor-pointer place-items-center rounded-full border border-dashed border-ink text-sm font-bold ${custom && !eraser && color === custom ? "ring-2 ring-ink/40 ring-offset-2 ring-offset-paper" : ""}`}
                  style={custom ? { background: custom, color: "#fff" } : undefined}
                >
                  {custom ? "" : "+"}
                  <input
                    type="color"
                    aria-label="Custom color"
                    value={custom ?? "#E23A2B"}
                    className="sr-only"
                    onChange={(event) => {
                      const next = event.target.value.toUpperCase();
                      setCustom(next);
                      setColor(next);
                      setEraser(false);
                    }}
                  />
                </label>
              </div>
              <div className="mt-2 flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  {BRUSH_SIZES.map((brush, index) => (
                    <button
                      key={brush}
                      type="button"
                      aria-label={["Fine brush", "Thin brush", "Medium brush", "Thick brush"][index]}
                      aria-pressed={!eraser && !fill && size === brush}
                      onClick={() => {
                        setSize(brush);
                        setEraser(false);
                        setFill(false);
                      }}
                      className={`grid h-8 w-8 place-items-center rounded-full border border-ink/20 bg-white ${!eraser && !fill && size === brush ? "ring-2 ring-ink/50 ring-offset-1 ring-offset-paper" : ""}`}
                    >
                      <span className={`block rounded-full bg-ink ${["h-1 w-1", "h-1.5 w-1.5", "h-2.5 w-2.5", "h-3.5 w-3.5"][index]}`} />
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-1.5">
                  <ToolButton label="Redo" onClick={() => ink.current?.redo()}>
                    <RedoIcon />
                  </ToolButton>
                </div>
              </div>
            </div>
          ) : null}
          <div className="mt-2 flex items-center gap-2">
            <div className="flex h-14 min-w-0 flex-1 items-stretch overflow-hidden rounded-full border border-ink/15 bg-white">
              <PillTool
                label="Brush"
                pressed={!eraser && !fill}
                onClick={() => {
                  setEraser(false);
                  setFill(false);
                }}
              >
                <PenIcon />
              </PillTool>
              <span className="my-3 w-px bg-ink/10" />
              <PillTool
                label="Fill"
                pressed={fill}
                onClick={() => {
                  setFill(true);
                  setEraser(false);
                }}
              >
                <BucketIcon />
              </PillTool>
              <span className="my-3 w-px bg-ink/10" />
              <PillTool
                label="Eraser"
                pressed={eraser}
                onClick={() => {
                  setEraser(true);
                  setFill(false);
                }}
              >
                <EraserIcon />
              </PillTool>
              <span className="my-3 w-px bg-ink/10" />
              <UndoHold onUndo={() => ink.current?.undo()} onRedo={() => ink.current?.redo()} />
              <span className="my-3 w-px bg-ink/10" />
              <PillTool label="Clear" onClick={() => ink.current?.clear()}>
                <ClearIcon />
              </PillTool>
            </div>
            <button
              type="button"
              data-testid="done"
              disabled={locked}
              onClick={() => {
                ink.current?.flush();
                onDone();
              }}
              className="h-14 shrink-0 rounded-full bg-ink px-4 text-base font-semibold text-paper disabled:opacity-40 sm:px-6"
            >
              Done
            </button>
          </div>
      </div>
      </div>
    </main>
  );
}

function FlagMarkSide({ code, you }: { code: string; you: boolean }) {
  const flag = <Flag code={code} className="h-3.5 w-5" />;
  return you ? <span data-testid="you-flag" className="inline-flex">{flag}</span> : flag;
}

function Swatch({ inkColor, selected, onPick }: { inkColor: string; selected: boolean; onPick: () => void }) {
  return (
    <button
      type="button"
      aria-label={`Ink ${inkColor}`}
      aria-pressed={selected}
      onClick={onPick}
      className={`h-7 w-7 rounded-full border border-ink/15 sm:h-8 sm:w-8 ${selected ? "ring-2 ring-ink/40 ring-offset-2 ring-offset-paper" : ""}`}
      style={{ background: inkColor }}
    />
  );
}

function PillTool({
  label,
  pressed,
  onClick,
  children,
}: {
  label: string;
  pressed?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={pressed}
      onClick={onClick}
      className="relative grid flex-1 place-items-center text-ink"
    >
      {children}
      <span className={`absolute bottom-2 h-1 w-1 rounded-full ${pressed ? "bg-ink" : "bg-transparent"}`} />
    </button>
  );
}

function UndoHold({ onUndo, onRedo }: { onUndo: () => void; onRedo: () => void }) {
  const timer = useRef<number | null>(null);
  const held = useRef(false);
  return (
    <button
      type="button"
      aria-label="Undo"
      className="relative grid flex-1 place-items-center text-ink"
      onContextMenu={(event) => event.preventDefault()}
      onPointerDown={() => {
        held.current = false;
        timer.current = window.setTimeout(() => {
          held.current = true;
          onRedo();
        }, 480);
      }}
      onPointerUp={() => {
        if (timer.current) window.clearTimeout(timer.current);
        if (!held.current) onUndo();
      }}
      onPointerCancel={() => {
        if (timer.current) window.clearTimeout(timer.current);
      }}
    >
      <UndoIcon />
    </button>
  );
}

function Timer({ seconds, progress, urgent }: { seconds: number; progress: number; urgent: boolean }) {
  const radius = 22;
  const circ = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(1, progress));
  return (
    <div data-testid="timer" className={`relative grid h-12 w-12 place-items-center sm:h-14 sm:w-14 ${urgent ? "text-verm" : "text-ink"}`}>
      <svg viewBox="0 0 56 56" className="absolute inset-0 h-full w-full">
        <circle cx="28" cy="28" r={radius} fill="none" stroke="currentColor" strokeOpacity="0.15" strokeWidth="4" />
        <circle
          cx="28"
          cy="28"
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth="4"
          strokeLinecap="round"
          strokeDasharray={circ}
          strokeDashoffset={circ * (1 - clamped)}
          transform="rotate(-90 28 28)"
        />
      </svg>
      <span className={`font-serif text-xl leading-none tabular-nums sm:text-2xl ${urgent ? "urgent-pulse" : ""}`}>{seconds}</span>
    </div>
  );
}

function PenIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 20l4.5-1.2L19 8.3 15.7 5 5.2 15.5 4 20z" />
      <path d="M13.5 7.2 16.8 10.5" />
    </svg>
  );
}

function RedoIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M15.5 6.5 19.5 10.5 15.5 14.5" />
      <path d="M19.5 10.5H12a5 5 0 1 0 0 10h1.25" />
    </svg>
  );
}

function ToolButton({
  label,
  pressed,
  onClick,
  children,
}: {
  label: string;
  pressed?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={pressed}
      onClick={onClick}
      className={`grid h-7 w-7 place-items-center rounded-full border-2 border-ink sm:h-8 sm:w-8 ${pressed ? "bg-ink text-paper" : "bg-white"}`}
    >
      {children}
    </button>
  );
}

function BucketIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M14 5l5 5" />
      <path d="M4 14.5 12.5 6l5 5L9 19.5H4v-5z" />
      <path d="M16 19c1.2 1.4 3.2 1.4 4 0 0-1.2-2-2-2-2s-2 .8-2 2z" />
    </svg>
  );
}

function EraserIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 16l8-8 6 6-6 6H8L4 16z" />
      <path d="M9 20h11" />
    </svg>
  );
}

function UndoIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M8.5 6.5 4.5 10.5 8.5 14.5" />
      <path d="M4.5 10.5H12a5 5 0 1 1 0 10H10.75" />
    </svg>
  );
}

function ClearIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M5 7h14" />
      <path d="M9 7V5.5h6V7" />
      <path d="M7.5 7l.8 12h7.4l.8-12" />
    </svg>
  );
}

export function RevealScreen({
  reveal,
  reactions,
  comments,
  sent,
  partnerLeft,
  rematch,
  onReact,
  onComment,
  onRematch,
  onNext,
  onHome,
  send,
  subscribe,
}: {
  reveal: Phase extends never ? never : Extract<Phase, { name: "reveal" }>["reveal"];
  reactions: Floater[];
  comments: ChatLine[];
  sent: number;
  partnerLeft: boolean;
  rematch: "idle" | "waiting" | "offer";
  onReact: (emoji: string) => void;
  onComment: (text: string) => void;
  onRematch: () => void;
  onNext: () => void;
  onHome: () => void;
  send: (message: ClientMessage) => void;
  subscribe: (fn: (message: ServerMessage) => void) => () => void;
}) {
  const account = useAccount();
  const accountRef = useRef(account);
  accountRef.current = account;
  const [streak, setStreak] = useState(0);
  const [streakNote, setStreakNote] = useState("");
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [gap, setGap] = useState(52);
  const [flags, setFlags] = useState<Pick<CardData, "leftFlag" | "rightFlag">>({ leftFlag: null, rightFlag: null });
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const shown = usePromptText(reveal.prompt);

  useEffect(() => {
    const result = recordRound();
    setStreak(result.count);
    if (result.milestone) {
      setStreakNote(`${result.milestone}-day streak. Draw every day, build your streak and keep the flame alive.`);
    }
    if (accountRef.current.signedIn) {
      void accountRef.current.syncRound().then((synced) => {
        if (!synced) return;
        setStreak(synced.count);
        if (synced.milestone && synced.milestone !== result.milestone) {
          setStreakNote(`${synced.milestone}-day streak. Draw every day, build your streak and keep the flame alive.`);
        }
      });
    }
    const id = reveal.roomId;
    if (!id) return;
    let cancelled = false;
    const upload = () => {
      void cardDataUrl({
        prompt: reveal.prompt,
        left: reveal.left.strokes,
        right: reveal.right.strokes,
        leftCountry: reveal.left.country,
        rightCountry: reveal.right.country,
        golden: reveal.golden === true,
        secretSanta: reveal.secretSanta === true,
      }).then((image) => {
        if (!image || cancelled) return;
        void fetch(`/api/drawings/${id}/card`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ image }),
        });
      });
    };
    if (shouldUploadCard(reveal)) {
      upload();
      return () => {
        cancelled = true;
      };
    }
    const timer = window.setTimeout(() => {
      void fetch(`/api/drawings/${id}/card`, { cache: "no-store" })
        .then((res) => (res.ok ? res.json() : null))
        .then((body: { stored?: boolean } | null) => {
          if (cancelled || body?.stored) return;
          upload();
        })
        .catch(() => {
          if (!cancelled) upload();
        });
    }, CARD_FALLBACK_MS);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [reveal]);

  useEffect(() => {
    let frame = 0;
    const from = reduce ? 0 : 52;
    const start = performance.now();
    const step = (time: number) => {
      const t = Math.min(1, (time - start) / 720);
      const eased = 1 - (1 - t) ** 3;
      setGap(from * (1 - eased));
      if (t < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [reduce]);

  useEffect(() => {
    let cancel = false;
    void Promise.all([loadFlag(reveal.left.country), loadFlag(reveal.right.country)]).then(([leftFlag, rightFlag]) => {
      if (!cancel) setFlags({ leftFlag, rightFlag });
    });
    return () => {
      cancel = true;
    };
  }, [reveal.left.country, reveal.right.country]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let frame = 0;
    const draw = () => {
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      const cssW = canvas.clientWidth;
      const cssH = canvas.clientHeight;
      if (!cssW || !cssH) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
      canvas.width = Math.max(1, Math.round(cssW * dpr));
      canvas.height = Math.max(1, Math.round(cssH * dpr));
      ctx.setTransform((cssW / FRAME_W) * dpr, 0, 0, (cssH / FRAME_H) * dpr, 0, 0);
      paintFrame(
        ctx,
        {
          prompt: shown.text,
          dir: shown.dir,
          left: reveal.left.strokes,
          right: reveal.right.strokes,
          leftCountry: reveal.left.country,
          rightCountry: reveal.right.country,
          golden: reveal.golden === true,
          secretSanta: reveal.secretSanta === true,
          ...flags,
        },
        gap,
      );
    };
    frame = requestAnimationFrame(draw);
    const observer = new ResizeObserver(() => draw());
    observer.observe(canvas);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [reveal, flags, gap, shown.text, shown.dir]);

  const golden = reveal.golden === true;
  const secretSanta = reveal.secretSanta === true;
  const href = xIntent(shown.text, reveal.left.country, reveal.right.country, golden, secretSanta);
  const pngSponsor = usePngSponsor();
  const [shared, setShared] = useState<"idle" | "copied">("idle");
  const youCountry = reveal.role === "left" ? reveal.left.country : reveal.right.country;
  const shareCard = async () => {
    const url = window.location.origin;
    const text = `${secretSanta ? "Secret Santa" : golden ? "Golden" : "Draw"}: ${shown.text}`;
    const file = await cardFile({
      prompt: shown.text,
      slug: reveal.prompt,
      left: reveal.left.strokes,
      right: reveal.right.strokes,
      leftCountry: reveal.left.country,
      rightCountry: reveal.right.country,
      sponsor: pngSponsor ?? undefined,
      golden,
      secretSanta,
    });
    const payload = { title: "Half & Half", text, url, files: file ? [file] : undefined };
    try {
      if (file && navigator.canShare?.(payload)) {
        await navigator.share(payload);
        return;
      }
      if (navigator.share) {
        await navigator.share({ title: "Half & Half", text, url });
        return;
      }
    } catch (error) {
      if ((error as { name?: string }).name === "AbortError") return;
    }
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      const field = document.createElement("textarea");
      field.value = url;
      field.style.position = "fixed";
      field.style.left = "-9999px";
      document.body.appendChild(field);
      field.select();
      document.execCommand("copy");
      field.remove();
    }
    setShared("copied");
    window.setTimeout(() => setShared("idle"), 1600);
  };
  const columnRef = useRef<HTMLDivElement>(null);
  const cardFrameRef = useRef<HTMLDivElement>(null);
  const [slot, setSlot] = useState({ top: 0, height: 0 });
  const cardMax = `min(32rem, calc((100dvh - 17.5rem) * ${CARD_W} / ${CARD_H}))`;

  useLayoutEffect(() => {
    const column = columnRef.current;
    const card = cardFrameRef.current;
    if (!column || !card) return;
    const measure = () => {
      const columnBox = column.getBoundingClientRect();
      const cardBox = card.getBoundingClientRect();
      const top = cardBox.top - columnBox.top;
      const height = cardBox.height;
      setSlot((prev) => (Math.abs(prev.top - top) < 0.5 && Math.abs(prev.height - height) < 0.5 ? prev : { top, height }));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(column);
    observer.observe(card);
    window.addEventListener("resize", measure);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [reveal.chat, shown.text]);

  return (
    <main
      data-testid="reveal"
      className="flex h-auto min-h-dvh w-full flex-col overflow-x-hidden overflow-y-auto px-2 pt-[max(12px,env(safe-area-inset-top))] pb-[max(16px,env(safe-area-inset-bottom))] sm:px-4"
    >
      <SponsorRibbon />
      <div
        data-testid="reveal-stage"
        className={`mx-auto grid w-full min-w-0 max-w-lg shrink-0 grid-cols-1 items-start ${reveal.chat ? "min-[1024px]:w-fit min-[1024px]:max-w-[calc(var(--card)+21.5rem)] min-[1024px]:grid-cols-[minmax(0,var(--card))_20rem] min-[1024px]:gap-x-6" : ""}`}
        style={{ ["--card" as string]: cardMax }}
      >
      <div ref={columnRef} data-testid="reveal-column" className="flex w-full min-w-0 max-w-full flex-col items-center">
        <div className="mb-2 flex w-full items-center gap-2">
          <ScreenHeader onHome={onHome} className="relative z-30 min-w-0 flex-1" />
          <ReportButton drawingId={reveal.roomId || ""} reportedClientId={reveal.partnerClientId || ""} reporterId={clientId()} />
        </div>
        <div className="@container mb-1 w-full min-w-0 shrink-0 px-[2px] min-[360px]:px-1 sm:px-0">
          <CaStrip />
        </div>
        <BattleStrip />
        {streak > 0 ? (
          <p className="mt-1 text-xs font-semibold">
            <StreakMark count={streak} />
          </p>
        ) : null}
        <p className="sr-only" data-testid="reveal-summary">
          {golden ? "Golden round. " : ""}
          {secretSanta ? "Secret Santa. " : ""}Draw: {reveal.prompt}. Left {reveal.left.country} {countryName(reveal.left.country)}. Right {reveal.right.country}{" "}
          {countryName(reveal.right.country)}.
        </p>
        <div className="relative mb-2 mt-2 w-full text-left">
          <Spark className="pointer-events-none absolute top-0 right-0" />
          <div className="pr-12">
            {golden ? (
              <p className="mb-1">
                <span data-testid="golden-badge" className="golden-badge">
                  Golden round
                </span>
              </p>
            ) : null}
            {secretSanta ? (
              <p className="mb-1">
                <span data-testid="santa-badge" className="santa-badge">
                  Secret Santa
                </span>
              </p>
            ) : null}
            <p className={`text-sm font-semibold ${golden ? "text-gold-deep" : "text-verm"}`}>{golden ? "Golden:" : "Draw:"}</p>
            <p className={`font-serif text-[1.65rem] leading-tight font-bold tracking-tight ${golden ? "text-gold-deep" : ""}`}>{shown.text}</p>
          </div>
        </div>
        <div className="flex w-full shrink-0 justify-center">
          <div ref={cardFrameRef} className="relative w-full">
          <canvas
            ref={canvasRef}
            data-testid="card"
            data-card-w={FRAME_W}
            data-card-h={FRAME_H}
            data-frame-y={0}
            data-frame-h={FRAME_H}
            data-png-w={CARD_W}
            data-png-h={CARD_H}
            className={`box-border block w-full max-w-full rounded-2xl border shadow-[0_4px_10px_rgba(26,18,11,0.08)] ${golden ? "golden-card border-gold" : secretSanta ? "border-[#1F9D55]" : "border-ink"}`}
            style={{ aspectRatio: `${FRAME_W} / ${FRAME_H}` }}
          />
          <div className="pointer-events-none absolute inset-0 overflow-hidden">
            {reactions.map((reaction) => (
              <span
                key={reaction.id}
                data-testid="floater"
                className="float-up absolute bottom-24 text-5xl"
                style={{ left: `${reaction.x}%` }}
              >
                {reaction.emoji}
              </span>
            ))}
          </div>
          </div>
        </div>
        <div className="mt-2 flex w-full items-center justify-center gap-1.5 text-sm">
          <span>Left</span>
          <Flag code={reveal.left.country} className="h-3.5 w-5" />
          <span className="text-ink/30">·</span>
          <span>Right</span>
          <Flag code={reveal.right.country} className="h-3.5 w-5" />
        </div>
        <p className="mt-1 text-[11px] tracking-wide text-ink/35">half & half</p>
        {golden ? (
          <p data-testid="golden-reward" className="mt-2 max-w-sm text-center text-xs font-medium text-gold-deep">
            {GOLDEN_REWARD_COPY}
          </p>
        ) : null}

        <RevealSponsor />

        <div data-testid="reactions" className="@container mt-3 w-full min-w-0">
          <div className="grid w-full grid-cols-5 gap-1.5 @[28rem]:grid-cols-10 @[28rem]:gap-1">
          {REACTIONS.map((emoji) => (
            <button
              key={emoji}
              type="button"
              data-testid={`react-${emoji}`}
              aria-label={`React ${emoji}`}
              onClick={() => onReact(emoji)}
              className="grid aspect-square w-full max-w-11 justify-self-center place-items-center rounded-full border border-ink/15 bg-white text-base leading-none @[28rem]:max-w-none @[28rem]:justify-self-stretch @[28rem]:text-lg"
            >
              {emoji}
            </button>
          ))}
          </div>
        </div>

        {reveal.chat && rematch === "offer" && !partnerLeft && (
          <p data-testid="rematch-offer" className="mt-3 text-center text-sm font-medium">
            Partner wants a rematch!
          </p>
        )}
        <div className="mt-3 flex w-full shrink-0 flex-col gap-2">
          <button
            type="button"
            data-testid="next"
            onClick={onNext}
            className="flex h-14 w-full items-center justify-center rounded-full bg-ink text-base font-semibold text-paper"
          >
            Next stranger
            <span aria-hidden="true" className="ml-2">→</span>
          </button>
          <button
            type="button"
            data-testid="rematch"
            disabled={partnerLeft || rematch === "waiting"}
            onClick={onRematch}
            className="flex h-12 w-full items-center justify-center gap-2 rounded-full border border-ink/25 bg-white text-sm font-semibold disabled:opacity-50"
          >
            <svg viewBox="0 0 16 16" aria-hidden="true" className="h-4 w-4">
              <path d="M13.5 8A5.5 5.5 0 0 1 4 11.2" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
              <path d="M2.5 8A5.5 5.5 0 0 1 12 4.8" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
              <path d="M13.5 4.5V8H10M2.5 11.5V8H6" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            {partnerLeft ? "Partner left" : rematch === "waiting" ? "Waiting…" : rematch === "offer" ? "Accept" : "Rematch"}
          </button>
        </div>
        <VoiceCall
          enabled={Boolean(reveal.chat)}
          partnerClientId={reveal.partnerClientId}
          drawingId={reveal.roomId || ""}
          send={send}
          subscribe={subscribe}
        />
        <a href="/leaderboard" data-testid="leaderboard-link" className="mt-4 flex w-full items-center justify-center gap-2 text-sm font-semibold text-ink">
          <span className="h-px w-5 bg-ink/20" />
          <span>🏆 Country leaderboard →</span>
          <span className="h-px w-5 bg-ink/20" />
        </a>
        <div className="mt-3 grid w-full shrink-0 grid-cols-3 gap-1 text-xs font-medium text-ink/70">
          <button
            type="button"
            data-testid="download"
            onClick={() => {
              void downloadCard({
                prompt: shown.text,
                slug: reveal.prompt,
                left: reveal.left.strokes,
                right: reveal.right.strokes,
                leftCountry: reveal.left.country,
                rightCountry: reveal.right.country,
                sponsor: pngSponsor ?? undefined,
                golden,
                secretSanta,
              });
            }}
            className="flex flex-col items-center gap-1"
          >
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8">
              <path d="M12 4v10M8 10l4 4 4-4M5 18h14" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            Download PNG
          </button>
          <a data-testid="post-x" href={href} target="_blank" rel="noreferrer" className="flex flex-col items-center gap-1">
            <XLogo className="h-5 w-5" />
            Post to X
          </a>
          <button type="button" data-testid="share" onClick={() => void shareCard()} className="flex flex-col items-center gap-1">
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8">
              <circle cx="6" cy="12" r="2" />
              <circle cx="17" cy="7" r="2" />
              <circle cx="17" cy="17" r="2" />
              <path d="M8 11.2 15 8.2M8 12.8l7 3" />
            </svg>
            {shared === "copied" ? "Link copied" : "Share"}
          </button>
        </div>
        <FollowXButton testId="follow-updates" className="mt-3" />
        <FollowPrompt />
        {streakNote ? <StreakNote text={streakNote} onDone={() => setStreakNote("")} /> : null}
      </div>
      {reveal.chat && (
        <aside
          className="mt-1 w-full min-w-0 min-[1024px]:mt-[var(--slot-top)] min-[1024px]:h-[var(--slot-h)] min-[1024px]:w-80"
          style={{
            ["--slot-top" as string]: `${slot.top}px`,
            ["--slot-h" as string]: slot.height > 0 ? `${slot.height}px` : "auto",
          }}
        >
          <RevealChat
            reveal={reveal}
            comments={comments}
            sent={sent}
            partnerLeft={partnerLeft}
            onComment={onComment}
          />
        </aside>
      )}
      </div>
      <div className="mx-auto mt-3 w-full max-w-lg">
        <LandingSponsorSlot />
      </div>
      <QuietFooter showBrand flag={youCountry} />
    </main>
  );
}

function RevealChat({
  reveal,
  comments,
  sent,
  partnerLeft,
  onComment,
}: {
  reveal: Extract<Phase, { name: "reveal" }>["reveal"];
  comments: ChatLine[];
  sent: number;
  partnerLeft: boolean;
  onComment: (text: string) => void;
}) {
  const [draft, setDraft] = useState("");
  const left = Math.max(0, COMMENT_LIMIT - sent);
  const closed = partnerLeft || left === 0;
  const send = () => {
    const text = draft.trim();
    if (!text || closed) return;
    onComment(text);
    setDraft("");
  };
  return (
    <div data-testid="chat" className="flex h-full min-h-0 w-full shrink-0 flex-col rounded-2xl border border-ink/15 bg-white p-3 shadow-[0_8px_24px_rgba(26,18,11,0.06)]">
      <p className="font-serif text-lg leading-none">Partner</p>
      <div className={`${partnerLeft || comments.length > 0 ? "mt-2 " : ""}flex flex-col gap-2 min-[1024px]:mt-2 min-[1024px]:flex-1`}>
      {partnerLeft && (
        <p data-testid="partner-left" className="text-center text-sm font-medium text-verm">
          Partner left
        </p>
      )}
      {comments.length > 0 && (
        <ul data-testid="chat-log" className="max-h-20 space-y-0.5 overflow-auto text-xs min-[1024px]:max-h-none min-[1024px]:flex-1">
          {comments.map((line) => {
            const mine = line.role === reveal.role;
            const country = line.role === "left" ? reveal.left.country : reveal.right.country;
            return (
              <li key={line.id} data-testid="chat-line" className={`flex ${mine ? "justify-end" : "justify-start"}`}>
                <span className={`inline-flex max-w-[85%] items-start gap-1.5 rounded-2xl px-2.5 py-1.5 ${mine ? "bg-ink text-paper" : "bg-[#F4EFE4] text-ink"}`}>
                  <Flag code={country} className="mt-0.5 h-3 w-4 shrink-0" />
                  <span className="min-w-0 break-words">{line.text}</span>
                </span>
              </li>
            );
          })}
        </ul>
      )}
      </div>
      <form
        className="mt-2 flex items-center gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          send();
        }}
      >
        <input
          data-testid="chat-input"
          value={draft}
          maxLength={120}
          disabled={closed}
          placeholder={closed ? (partnerLeft ? "Partner left" : "That's all ten") : `Say something to your partner… (${left} left)`}
          onChange={(event) => setDraft(event.target.value)}
          className="h-11 min-w-0 flex-1 rounded-full border border-ink/15 bg-white px-3 text-sm outline-none disabled:opacity-50"
        />
        <span data-testid="chat-left" className="sr-only">
          {left} left
        </span>
        <button
          type="submit"
          data-testid="chat-send"
          disabled={closed || draft.trim().length === 0}
          className="h-11 shrink-0 rounded-full bg-ink px-4 text-sm font-semibold text-paper disabled:opacity-40"
        >
          Send
        </button>
      </form>
    </div>
  );
}

export function InviteScreen({
  code,
  secretSanta = false,
  onCancel,
  onHome,
}: {
  code: string;
  secretSanta?: boolean;
  onCancel: () => void;
  onHome: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const link = `${window.location.origin}/?room=${code}`;
  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 1600);
    return () => window.clearTimeout(timer);
  }, [copied]);
  return (
    <main data-testid="invite" className="flex h-dvh flex-col overflow-hidden px-5 pt-[max(1rem,env(safe-area-inset-top))]">
      <SponsorRibbon />
      <div className="relative z-30 flex items-center justify-between gap-2">
        <Logo onHome={onHome} />
        <div className="flex shrink-0 items-center gap-1">
          <PromptLangChip />
          <XHeaderLink />
        </div>
      </div>
      <div className="flex flex-1 flex-col items-center justify-center text-center">
        {secretSanta ? (
          <p className="mb-3">
            <span data-testid="santa-badge" className="santa-badge">
              Secret Santa
            </span>
          </p>
        ) : null}
        <h1 className="font-serif text-4xl leading-none tracking-tight sm:text-5xl">
          {secretSanta ? "Secret Santa" : "Play with a friend"}
        </h1>
        <p className="mt-3 text-ink/70">
          {secretSanta ? "Waiting for your friend. Each of you will draw half of a gift." : "Waiting for your friend…"}
        </p>
        <p data-testid="room-code-display" className="mt-5 font-mono text-4xl tracking-[0.28em]">
          {code}
        </p>
        <button
          type="button"
          data-testid="copy-invite"
          onClick={() => {
            const done = () => setCopied(true);
            navigator.clipboard.writeText(link).then(done).catch(() => {
              const field = document.createElement("textarea");
              field.value = link;
              field.style.position = "fixed";
              field.style.left = "-9999px";
              document.body.appendChild(field);
              field.select();
              document.execCommand("copy");
              field.remove();
              done();
            });
          }}
          className="mt-5 h-12 w-full max-w-sm rounded-full bg-ink text-sm font-semibold text-paper"
        >
          {copied ? "Copied!" : "Copy invite link"}
        </button>
        <button
          type="button"
          data-testid="cancel-invite"
          onClick={onCancel}
          className="mt-3 h-11 w-full max-w-sm rounded-full border-2 border-ink bg-white text-sm font-semibold"
        >
          Back
        </button>
      </div>
    </main>
  );
}

export function LostScreen({ onHome }: { onHome: () => void }) {
  return (
    <main className="flex h-dvh flex-col overflow-hidden px-6 pt-[max(1.25rem,env(safe-area-inset-top))]">
      <SponsorRibbon />
      <div className="relative z-30 flex items-center justify-between gap-2">
        <Logo onHome={onHome} />
        <div className="flex shrink-0 items-center gap-1">
          <PromptLangChip />
          <XHeaderLink />
        </div>
      </div>
      <div className="grid flex-1 place-items-center text-center">
        <div>
          <h1 className="font-serif text-5xl">Connection dropped</h1>
          <p className="mt-3 text-ink/70">The line went quiet. Let’s find another half.</p>
          <button type="button" onClick={onHome} className="mt-8 h-14 rounded-full bg-ink px-8 font-semibold text-paper">
            Back to the start
          </button>
        </div>
      </div>
    </main>
  );
}
