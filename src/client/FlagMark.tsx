import { useEffect, useMemo, useRef, useState } from "react";
import { COUNTRIES, countryName } from "../shared/countries";
import { flagSrc } from "./flags";

export function Logo({ onHome }: { onHome?: () => void }) {
  return (
    <button
      type="button"
      data-testid="home"
      onClick={onHome}
      aria-label="Half & Half, home"
      className="inline-flex shrink-0 items-center gap-2 rounded-lg"
    >
      <svg width="28" height="28" viewBox="0 0 32 32" aria-hidden="true">
        <rect x="1.25" y="1.25" width="29.5" height="29.5" rx="7" fill="#FFFDF8" stroke="#1A120B" strokeWidth="2" />
        <path d="M16 6.5v19" stroke="#1A120B" strokeWidth="1.6" strokeDasharray="2.4 2.6" />
        <path d="M6.5 21c1.6-5.2 3.4-7.2 6.6-3.2" fill="none" stroke="#E23A2B" strokeWidth="2.1" strokeLinecap="round" />
        <path d="M19.2 12.2c1.8.6 3.6 3.8 6.2 2.6" fill="none" stroke="#1A120B" strokeWidth="2.1" strokeLinecap="round" />
      </svg>
      <span className="font-serif text-[1.05rem] leading-none tracking-tight sm:text-[1.15rem]">
        Half <span className="text-verm">&</span> Half
      </span>
    </button>
  );
}

export function Flag({ code, className = "" }: { code: string; className?: string }) {
  const src = flagSrc(code);
  if (!src) {
    return (
      <span className={`inline-grid place-items-center rounded-[3px] border border-ink/20 bg-white text-[10px] font-semibold ${className}`}>
        {code}
      </span>
    );
  }
  return (
    <img
      src={src}
      alt=""
      draggable={false}
      className={`inline-block rounded-[3px] border border-ink/15 object-cover ${className}`}
    />
  );
}

export function FlagSwitcher({
  country,
  onChange,
  align = "start",
}: {
  country: string;
  onChange: (code: string) => void;
  align?: "start" | "end";
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return COUNTRIES;
    return COUNTRIES.filter((item) => {
      const name = item.name.toLowerCase();
      return name.includes(q) || item.code.toLowerCase().includes(q) || (name.length >= 4 && q.startsWith(name));
    });
  }, [query]);

  return (
    <div className="relative">
      <button
        type="button"
        data-testid="flag-button"
        aria-expanded={open}
        aria-haspopup="listbox"
        onClick={() => setOpen((value) => !value)}
        className="inline-flex items-center gap-2 rounded-full border border-ink/15 bg-white/80 py-1.5 pl-1.5 pr-2 text-sm font-medium shadow-sm sm:pr-3"
      >
        <Flag code={country} className="h-5 w-7" />
        <span className="hidden sm:inline">{countryName(country)}</span>
      </button>
      {open && (
        <>
          <button type="button" aria-label="Close country list" className="fixed inset-0 z-20 cursor-default" onClick={() => setOpen(false)} />
          <div className={`absolute z-30 mt-2 w-[min(20rem,calc(100vw-2rem))] overflow-hidden rounded-2xl border-2 border-ink bg-card shadow-[6px_6px_0_#1a120b] ${align === "end" ? "right-0" : "left-0"}`}>
            <div className="border-b border-ink/10 p-2">
              <input
                ref={inputRef}
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search countries"
                className="w-full rounded-xl bg-paper px-3 py-2 text-sm outline-none"
              />
            </div>
            <ul role="listbox" className="max-h-72 overflow-auto py-1">
              {results.map((item) => (
                <li key={item.code}>
                  <button
                    type="button"
                    role="option"
                    aria-selected={item.code === country}
                    onClick={() => {
                      onChange(item.code);
                      setOpen(false);
                      setQuery("");
                    }}
                    className="flex w-full items-center gap-3 px-3 py-2 text-left text-sm hover:bg-paper"
                  >
                    <Flag code={item.code} className="h-5 w-7" />
                    <span className="flex-1">{item.name}</span>
                    <span className="text-ink/40">{item.code}</span>
                  </button>
                </li>
              ))}
              {results.length === 0 && <li className="px-3 py-6 text-center text-sm text-ink/50">No match</li>}
            </ul>
          </div>
        </>
      )}
    </div>
  );
}

export function OnlinePill({ count }: { count: number | null }) {
  return (
    <p
      data-testid="online"
      className="inline-flex items-center gap-2 rounded-full border border-ink/15 bg-white/80 px-3 py-1.5 text-sm font-medium"
    >
      <span className="relative flex h-2 w-2">
        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#1F9D55] opacity-60" />
        <span className="relative h-2 w-2 rounded-full bg-[#1F9D55]" />
      </span>
      {count === null ? "online" : `${count} online`}
    </p>
  );
}
