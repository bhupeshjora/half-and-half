import { useEffect, useState } from "react";

export const X_PROFILE = "https://x.com/halfandhalfart";
const STORAGE_KEY = "hh-x-follow";

function followNoted(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

function noteFollow(): void {
  try {
    localStorage.setItem(STORAGE_KEY, "1");
  } catch {
    /* private mode */
  }
}

export function XLogo({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className}>
      <path
        fill="currentColor"
        d="M14.7 10.3 22.4 2h-1.8l-6.7 7.2L8.2 2H2l8.1 11.1L2 22h1.8l7.1-7.6L15.8 22H22l-7.3-11.7Zm-2.5 2.7-.8-1.1L4.5 3.3h2.8l5.2 7 .8 1.1 6.8 9.3h-2.8l-5.1-7.7Z"
      />
    </svg>
  );
}

export function XHeaderLink({ className = "" }: { className?: string }) {
  return (
    <a
      href={X_PROFILE}
      target="_blank"
      rel="noopener noreferrer"
      data-testid="x-header"
      aria-label="Follow @halfandhalfart on X"
      className={`grid h-7 w-7 shrink-0 place-items-center rounded-full border border-ink/15 bg-white text-ink ${className}`}
    >
      <XLogo className="h-3.5 w-3.5" />
    </a>
  );
}

export function FollowXButton({
  className = "",
  quiet = false,
  testId = "follow-x",
}: {
  className?: string;
  quiet?: boolean;
  testId?: string;
}) {
  return (
    <a
      href={X_PROFILE}
      target="_blank"
      rel="noopener noreferrer"
      data-testid={testId}
      className={
        quiet
          ? `inline-flex items-center gap-1.5 text-xs font-medium text-ink/45 hover:text-ink ${className}`
          : `inline-flex h-11 w-full max-w-sm items-center justify-center gap-2 rounded-full border-2 border-ink bg-white px-3 text-sm font-semibold ${className}`
      }
    >
      <XLogo className="h-4 w-4 shrink-0" />
      Follow @halfandhalfart on X
    </a>
  );
}

export function FollowUpdatesLink() {
  return (
    <a
      href={X_PROFILE}
      target="_blank"
      rel="noopener noreferrer"
      data-testid="follow-updates"
      className="inline-flex h-10 items-center gap-1.5 font-medium hover:text-ink"
    >
      <XLogo className="h-3.5 w-3.5 shrink-0" />
      Follow for updates
    </a>
  );
}

/** Shown on the first reveal only. Dismissing or following stores that choice. */
export function FollowPrompt() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!followNoted()) setOpen(true);
  }, []);
  useEffect(() => {
    if (open) noteFollow();
  }, [open]);
  if (!open) return null;
  const dismiss = () => {
    noteFollow();
    setOpen(false);
  };
  return (
    <div
      data-testid="x-follow-card"
      className="mt-3 w-full rounded-2xl border-2 border-ink bg-white p-3 text-left shadow-[3px_3px_0_#1a120b]"
    >
      <div className="flex items-start gap-2">
        <p className="min-w-0 flex-1 text-sm font-medium leading-snug">Follow @halfandhalfart for updates & new prompts</p>
        <button
          type="button"
          aria-label="Close"
          data-testid="x-follow-dismiss"
          onClick={dismiss}
          className="grid h-7 w-7 shrink-0 place-items-center rounded-full text-lg leading-none text-ink/70"
        >
          ×
        </button>
      </div>
      <a
        href={X_PROFILE}
        target="_blank"
        rel="noopener noreferrer"
        data-testid="x-follow-card-link"
        onClick={dismiss}
        className="mt-2 inline-flex h-9 items-center gap-1.5 rounded-full bg-ink px-3 text-sm font-semibold text-paper"
      >
        <XLogo className="h-3.5 w-3.5" />
        Follow
      </a>
    </div>
  );
}
