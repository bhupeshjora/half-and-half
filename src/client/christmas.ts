import { useEffect, useState } from "react";
import { christmasOpen } from "../shared/christmas";

type ClockWindow = Window & { __HH_NOW__?: number };

function localClockOverride(): number | null {
  if (typeof window === "undefined") return null;
  const host = window.location.hostname;
  if (host !== "localhost" && host !== "127.0.0.1") return null;
  const raw = new URLSearchParams(window.location.search).get("hhNow");
  if (raw) {
    const parsed = Date.parse(raw);
    if (Number.isFinite(parsed)) return parsed;
    const numeric = Number(raw);
    if (Number.isFinite(numeric)) return numeric;
  }
  const stamped = (window as ClockWindow).__HH_NOW__;
  if (typeof stamped === "number" && Number.isFinite(stamped)) return stamped;
  return null;
}

/** Current time for the Christmas window. Localhost may override the clock for tests. */
export function christmasNow(): number {
  return localClockOverride() ?? Date.now();
}

export function christmasSeasonOpen(): boolean {
  return christmasOpen(christmasNow());
}

/** Recheck the clock so a tab left open past the cutoff turns Christmas off. */
export function useChristmasOpen(): boolean {
  const [open, setOpen] = useState(() => christmasSeasonOpen());
  useEffect(() => {
    const tick = () => setOpen(christmasSeasonOpen());
    tick();
    const id = window.setInterval(tick, 15_000);
    const onVisible = () => {
      if (!document.hidden) tick();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);
  return open;
}
