import { useState } from "react";
import { flagLabel, flagSrc } from "./flags";

export function Logo({ onHome, large = false }: { onHome?: () => void; large?: boolean }) {
  return (
    <button
      type="button"
      data-testid="home"
      onClick={onHome}
      aria-label="Half & Half, home"
      className="inline-flex min-w-0 max-w-full shrink items-center gap-2 rounded-lg"
    >
      <svg viewBox="0 0 32 32" aria-hidden="true" className={large ? "h-10 w-10 shrink-0 min-[380px]:h-11 min-[380px]:w-11" : "h-7 w-7 shrink-0"}>
        <rect x="1.25" y="1.25" width="29.5" height="29.5" rx="8" fill="#FFFDF8" stroke="#1A120B" strokeWidth="1.6" />
        <path d="M16 6.5v19" stroke="#1A120B" strokeWidth="1.6" strokeDasharray="2.4 2.6" />
        <path d="M6.5 21c1.6-5.2 3.4-7.2 6.6-3.2" fill="none" stroke="#E23A2B" strokeWidth="2.1" strokeLinecap="round" />
        <path d="M19.2 12.2c1.8.6 3.6 3.8 6.2 2.6" fill="none" stroke="#1A120B" strokeWidth="2.1" strokeLinecap="round" />
      </svg>
      <span className={`min-w-0 truncate font-serif leading-none tracking-tight ${large ? "text-base min-[380px]:text-[1.2rem] sm:text-2xl" : "text-[1.05rem] sm:text-[1.15rem]"}`}>
        Half <span className="text-verm">&</span> Half
      </span>
    </button>
  );
}

export function Flag({ code, className = "" }: { code: string; className?: string }) {
  const [failed, setFailed] = useState<string | null>(null);
  const src = failed === code ? null : flagSrc(code);
  if (!src) {
    const label = flagLabel(code);
    return (
      <span
        aria-label={label}
        className={`inline-grid place-items-center overflow-hidden rounded-[3px] border border-ink/15 bg-white text-[8px] font-bold leading-none tracking-tight ${className}`}
      >
        {label}
      </span>
    );
  }
  return (
    <img
      src={src}
      alt=""
      draggable={false}
      onError={() => setFailed(code)}
      className={`inline-block rounded-[3px] border border-ink/15 object-cover ${className}`}
    />
  );
}

/** Compact live count for the landing header. */
export function OnlineNow({ count }: { count: number | null }) {
  return (
    <p
      data-testid="online"
      className="inline-flex h-7 items-center gap-1 rounded-full border border-ink/15 bg-white px-1.5 text-[11px] font-semibold text-ink"
    >
      <span className="relative flex h-1.5 w-1.5 shrink-0">
        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#1F9D55] opacity-60" />
        <span className="relative h-1.5 w-1.5 rounded-full bg-[#1F9D55]" />
      </span>
      <span>{count === null ? "…" : count}</span>
      <span className="sr-only">people online now</span>
    </p>
  );
}

/** Tiny count for the drawing and reveal headers. */
export function OnlineDot({ count }: { count: number | null }) {
  return (
    <p
      data-testid="online-compact"
      className="inline-flex h-7 items-center gap-1 rounded-full border border-ink/15 bg-white px-1.5 text-[11px] font-semibold text-ink"
    >
      <span className="h-1.5 w-1.5 rounded-full bg-[#1F9D55]" />
      {count === null ? "…" : count}
    </p>
  );
}

export function OnlinePill({ count }: { count: number | null }) {
  return (
    <p
      data-testid="online"
      className="inline-flex h-7 shrink-0 items-center gap-1 rounded-full border border-ink/15 bg-white/80 px-1.5 text-[11px] font-medium sm:gap-1.5 sm:px-2.5 sm:text-sm"
    >
      <span className="relative flex h-2 w-2 shrink-0">
        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#1F9D55] opacity-60" />
        <span className="relative h-2 w-2 rounded-full bg-[#1F9D55]" />
      </span>
      {count !== null ? <span aria-hidden="true">{count}</span> : null}
      <span className="hidden sm:inline" aria-hidden="true">
        online
      </span>
      <span className="sr-only">{count === null ? "online" : `${count} online`}</span>
    </p>
  );
}
