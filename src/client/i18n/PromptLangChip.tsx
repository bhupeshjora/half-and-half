import { useEffect, useId, useRef, useState } from "react";
import { PROMPT_LANGS } from "./promptLang";
import { usePromptLang } from "./usePromptText";

function GlobeIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="h-3.5 w-3.5 shrink-0">
      <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <path
        d="M3 12h18M12 3c2.4 2.7 3.6 5.7 3.6 9s-1.2 6.3-3.6 9c-2.4-2.7-3.6-5.7-3.6-9s1.2-6.3 3.6-9z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
      />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true" className="h-3.5 w-3.5 shrink-0">
      <path d="M3 8.5 6.2 12 13 4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** Compact header control for the prompt language. The rest of the UI stays English. */
export function PromptLangChip() {
  const { lang, setLang, options } = usePromptLang();
  const current = options.find((option) => option.id === lang) ?? PROMPT_LANGS[0];
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const listId = useId();

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    const onPointer = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onPointer);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", onPointer);
    };
  }, [open]);

  return (
    <div ref={root} className="relative shrink-0">
      <button
        type="button"
        data-testid="prompt-lang"
        aria-label={`Prompt language, ${current.label}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => setOpen((value) => !value)}
        className="inline-flex h-7 items-center gap-1 rounded-full border border-ink/15 bg-white/80 px-1.5 text-[11px] font-semibold tracking-wide"
      >
        <GlobeIcon />
        {current.code}
      </button>
      {open ? (
        <div
          id={listId}
          role="listbox"
          aria-label="Prompt language"
          data-testid="prompt-lang-menu"
          className="absolute right-0 top-[calc(100%+6px)] z-40 w-44 rounded-2xl border border-ink/15 bg-white py-1 text-left shadow-[3px_3px_0_#1a120b]"
        >
          {options.map((option) => {
            const selected = option.id === lang;
            return (
              <button
                key={option.id}
                type="button"
                role="option"
                aria-selected={selected}
                data-testid={`prompt-lang-${option.id}`}
                onClick={() => {
                  setLang(option.id);
                  setOpen(false);
                }}
                className="flex w-full items-center justify-between gap-2 px-3 py-1.5 text-sm font-medium"
              >
                <span>{option.label}</span>
                {selected ? <CheckIcon /> : <span className="h-3.5 w-3.5" />}
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
