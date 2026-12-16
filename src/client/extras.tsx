import { useEffect, useState } from "react";
import type { BattlePhase } from "../shared/battle";

type BattleView = {
  phase: BattlePhase;
  copy: string;
  top: { country: string; drawings: number }[];
  winner: { day: string; country: string; drawings: number } | null;
};

export function StreakMark({ count, compact = false }: { count: number; compact?: boolean }) {
  if (count < 1) return null;
  return (
    <span data-testid="streak" className="inline-flex shrink-0 items-center gap-1 text-[11px] font-semibold text-ink">
      <span aria-hidden="true">🔥</span>
      {compact ? count : `${count}-day streak`}
    </span>
  );
}

export function StreakNote({ text, onDone }: { text: string; onDone: () => void }) {
  useEffect(() => {
    const timer = window.setTimeout(onDone, 4200);
    return () => window.clearTimeout(timer);
  }, [onDone]);
  return (
    <p data-testid="streak-note" className="fixed bottom-4 left-1/2 z-50 -translate-x-1/2 rounded-full bg-ink px-4 py-2 text-sm font-semibold text-[#F6F1E7] shadow-lg">
      {text}
    </p>
  );
}

export function BattleStrip() {
  const [view, setView] = useState<BattleView | null>(null);
  useEffect(() => {
    let stop = false;
    const load = () => {
      void fetch("/api/battle", { cache: "no-store" })
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (!stop && data) setView(data as BattleView);
        })
        .catch(() => undefined);
    };
    load();
    const timer = window.setInterval(load, 20_000);
    return () => {
      stop = true;
      window.clearInterval(timer);
    };
  }, []);
  if (!view || (view.phase === "after" && !view.winner)) return null;
  const line =
    view.phase === "live"
      ? view.top.slice(0, 3).map((row) => `${row.country} ${row.drawings}`).join(" · ") || "no drawings yet"
      : view.phase === "before"
        ? "starts within the hour"
        : view.winner
          ? `${view.winner.country} won`
          : "";
  const label = view.phase === "before" ? "Battle" : view.phase === "live" ? "Battle hour" : "Last battle";
  if (!line) return null;
  return (
    <p data-testid="battle-banner" className="mx-auto w-full max-w-lg px-2 text-center text-[11px] leading-snug font-semibold text-ink sm:px-0">
      <span className="text-verm">{label}.</span> {line}
    </p>
  );
}

const REPORT_REASONS = ["Inappropriate drawing", "Hate or harassment", "Sexual content", "Spam", "Other"] as const;

export function ReportButton({
  drawingId,
  reportedClientId,
  reporterId,
  label,
}: {
  drawingId: string;
  reportedClientId: string;
  reporterId: string;
  label?: string;
}) {
  const [open, setOpen] = useState(false);
  const [thanks, setThanks] = useState("");
  const submit = (reason: string) => {
    void fetch("/api/reports", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ drawingId, reportedClientId, reporterId, reason }),
    })
      .then(async (res) => {
        const body = (await res.json().catch(() => ({}))) as { thanks?: string; error?: string };
        setThanks(body.thanks || body.error || "Thank you.");
      })
      .catch(() => setThanks("Thank you."));
  };
  return (
    <>
      <button
        type="button"
        data-testid="report"
        aria-label="Report"
        onClick={() => {
          setThanks("");
          setOpen(true);
        }}
        className={label ? "h-9 rounded-full border border-ink/15 px-3 text-xs font-semibold" : "grid h-8 w-8 place-items-center rounded-full border border-ink/15 bg-white text-ink"}
      >
        {label || null}
        <svg viewBox="0 0 24 24" className={label ? "hidden" : "h-4 w-4"} fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <path d="M5 21V4h9l-1.2 4H19l-2.2 5H13" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      {open ? (
        <div data-testid="report-sheet" className="fixed inset-0 z-50 grid place-items-end bg-ink/40 sm:place-items-center" role="presentation">
          <div className="w-full max-w-sm rounded-t-3xl bg-[#F6F1E7] p-4 sm:rounded-3xl">
            <p className="font-serif text-xl font-bold">Report</p>
            <p className="mt-1 text-sm text-ink/70">A simple way to report inappropriate drawings or behaviour and help keep Half & Half safe for everyone.</p>
            {thanks ? (
              <p className="mt-4 text-sm font-semibold">{thanks}</p>
            ) : (
              <div className="mt-3 flex flex-col gap-2">
                {REPORT_REASONS.map((reason) => (
                  <button key={reason} type="button" onClick={() => submit(reason)} className="h-11 rounded-full border border-ink/15 bg-white text-sm font-semibold">
                    {reason}
                  </button>
                ))}
              </div>
            )}
            <button type="button" onClick={() => setOpen(false)} className="mt-3 h-10 w-full text-sm font-semibold text-ink/70">
              Close
            </button>
          </div>
        </div>
      ) : null}
    </>
  );
}

