import { useEffect, useId, useRef, useState } from "react";
import { Flag } from "./FlagMark";
import { FooterOpenCredit, useFooterCredit } from "./liveSponsors";

/** Wallet addresses and the official token contract, copied verbatim. */
const EVM_ADDRESS = "0x3CD9d4B445B486B3997EffE350356Eabf08B0Af6";
const SOL_ADDRESS = "E81vuXe3iddgBkm3eoATyKPUhKyk4VreJxeKZhiZJ2cg";
export const TOKEN_CA = "7rBnpL5RwqKp1HFMwwMQHQsdmyeKrJVLzaYGqSNypump";
export const PUMP_URL = `https://pump.fun/coin/${TOKEN_CA}`;

async function copyText(value: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(value);
  } catch {
    const field = document.createElement("textarea");
    field.value = value;
    field.setAttribute("readonly", "");
    field.style.position = "fixed";
    field.style.left = "-9999px";
    document.body.appendChild(field);
    field.select();
    document.execCommand("copy");
    field.remove();
  }
}

export function QuietFooter({
  showOpenCredit = false,
  showBrand = false,
  flag,
}: {
  showOpenCredit?: boolean;
  showBrand?: boolean;
  flag?: string;
}) {
  const credit = useFooterCredit();
  const [open, setOpen] = useState(false);

  return (
    <>
      <footer
        data-testid={showOpenCredit ? "landing-footer" : undefined}
        className="flex shrink-0 flex-col items-center gap-2 px-4 pt-4 pb-[max(20px,env(safe-area-inset-bottom))] text-[13px] text-ink/45 min-[1024px]:flex-row min-[1024px]:flex-wrap min-[1024px]:justify-center"
      >
        {showOpenCredit ? (
          <div className="flex w-full max-w-sm flex-col items-center gap-2 text-[11px] tracking-wide text-ink/35">
            <div className="flex w-full items-center gap-3">
              <span className="h-px flex-1 bg-ink/15" />
              <span>— Halfandhalf.art —</span>
              <span className="h-px flex-1 bg-ink/15" />
            </div>
            <svg viewBox="0 0 240 16" aria-hidden="true" className="h-3 w-40 text-ink/15">
              <path d="M0 10c20-8 30 6 50 0s30-8 50 0 30 8 50 0 30-8 50 0 30 8 40 0" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
            </svg>
          </div>
        ) : null}
        <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1">
          {flag ? (
            <span className="inline-flex h-6 items-center rounded-full border border-ink/10 bg-white px-1.5" title={flag}>
              <Flag code={flag} className="h-3 w-4" />
            </span>
          ) : null}
          <a
            href="https://t.me/halfandhalfupdates"
            target="_blank"
            rel="noopener noreferrer"
            data-testid="telegram"
            className="hover:text-ink"
          >
            Telegram
          </a>
          <span aria-hidden="true">·</span>
          <button type="button" data-testid="donate" onClick={() => setOpen(true)} className="hover:text-ink">
            Support
          </button>
          <span aria-hidden="true">·</span>
          <a
            href="https://tally.so/r/rDlJ9p"
            target="_blank"
            rel="noopener noreferrer"
            data-testid="sponsor-link"
            className="hover:text-ink"
          >
            Sponsor
          </a>
          <span aria-hidden="true">·</span>
          <a href="/about" data-testid="about-link" className="whitespace-nowrap hover:text-ink">
            About
          </a>
          <span aria-hidden="true">·</span>
          <a href="/privacy" data-testid="privacy-link" className="whitespace-nowrap hover:text-ink">
            Privacy
          </a>
          <span aria-hidden="true">·</span>
          <a href="/terms" data-testid="terms-link" className="whitespace-nowrap hover:text-ink">
            Terms
          </a>
          {credit ? (
            <>
              <span aria-hidden="true">·</span>
              <a
                href={credit.url}
                target="_blank"
                rel="noopener noreferrer"
                data-testid="footer-credit"
                className="hover:text-ink"
              >
                Sponsored by {credit.brandName}
              </a>
            </>
          ) : null}
        </div>
        {!credit && showOpenCredit ? <FooterOpenCredit /> : null}
        {showBrand ? (
          <div className="flex w-full max-w-sm items-center gap-3 text-[11px] tracking-wide text-ink/35">
            <span className="h-px flex-1 bg-ink/15" />
            <span>— Halfandhalf.art —</span>
            <span className="h-px flex-1 bg-ink/15" />
          </div>
        ) : null}
      </footer>
      {open && <SupportDialog onClose={() => setOpen(false)} />}
    </>
  );
}

function SupportDialog({ onClose }: { onClose: () => void }) {
  const [copied, setCopied] = useState<"evm" | "sol" | null>(null);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(null), 1600);
    return () => window.clearTimeout(timer);
  }, [copied]);

  const copy = async (which: "evm" | "sol", value: string) => {
    await copyText(value);
    setCopied(which);
  };

  return (
    <div className="fixed inset-0 z-50 grid place-items-center px-4" role="presentation">
      <button type="button" aria-label="Close support dialog" className="absolute inset-0 bg-ink/40" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="support-title"
        data-testid="donate-dialog"
        className="relative w-[min(24rem,calc(100vw-2rem))] rounded-3xl border-2 border-ink bg-card p-5 shadow-[8px_8px_0_#1a120b]"
      >
        <h2 id="support-title" className="font-serif text-2xl leading-tight tracking-tight">
          Support Half & Half
        </h2>
        <p className="mt-1 text-sm text-ink/70">Help keep the servers running. Optional, and only if you want to.</p>
        <AddressRow
          label="EVM"
          hint="ETH, Base, and other EVM networks"
          address={EVM_ADDRESS}
          copied={copied === "evm"}
          testId="copy-evm"
          onCopy={() => void copy("evm", EVM_ADDRESS)}
        />
        <AddressRow
          label="Solana"
          hint="SOL"
          address={SOL_ADDRESS}
          copied={copied === "sol"}
          testId="copy-sol"
          onCopy={() => void copy("sol", SOL_ADDRESS)}
        />
        <div className="mt-4">
          <p className="text-sm font-semibold">$HALF token</p>
          <div className="mt-1.5 flex items-center gap-2 rounded-2xl border-2 border-ink bg-[#FAF6EE] p-1.5">
            <span className="shrink-0 rounded-full bg-ink px-2 py-1 text-[11px] font-bold text-[#FAF6EE]">CA:</span>
            <code title={TOKEN_CA} className="min-w-0 flex-1 break-all font-mono text-[12px] leading-snug text-ink">
              {TOKEN_CA}
            </code>
            <CopyCa />
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="mt-4 h-11 w-full rounded-full border-2 border-ink bg-white text-sm font-semibold"
        >
          Close
        </button>
      </div>
    </div>
  );
}

/** Footer line baked into the downloaded card. Full address, every character. */
export const CONTRACT_FOOTER = `$HALF CA: ${TOKEN_CA}`;

function SolanaMark({ gradientId }: { gradientId: string }) {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true" className="h-3.5 w-3.5 shrink-0">
      <defs>
        <linearGradient id={gradientId} x1="0" y1="16" x2="16" y2="0" gradientUnits="userSpaceOnUse">
          <stop stopColor="#9945FF" />
          <stop offset="0.5" stopColor="#14F195" />
          <stop offset="1" stopColor="#00C2FF" />
        </linearGradient>
      </defs>
      <rect width="16" height="16" rx="4" fill={`url(#${gradientId})`} />
      <path d="M4.2 10.6h7.1l-1.3 1.3H3L4.2 10.6Zm0-3.2h7.1L10 8.7H3l1.2-1.3Zm7.1-1.9H4.2L3 4.2h7.1L11.3 5.5Z" fill="#fff" />
    </svg>
  );
}

/** One-line contract strip. The full address stays visible and copies on tap. */
export function CaStrip({ className = "" }: { className?: string }) {
  const [copied, setCopied] = useState(false);
  const gradientId = useId().replace(/:/g, "");
  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 1600);
    return () => window.clearTimeout(timer);
  }, [copied]);
  const copy = () => {
    void copyText(TOKEN_CA).then(() => setCopied(true));
  };
  const control =
    "grid shrink-0 place-items-center rounded-full border border-[#2b2118]/20 bg-white text-[#2b2118] h-[22px] w-[22px] max-[327px]:h-[18px] max-[327px]:w-[18px] min-[375px]:h-6 min-[375px]:w-6";
  const icon = "h-[13px] w-[13px] max-[327px]:h-3 max-[327px]:w-3 min-[375px]:h-3.5 min-[375px]:w-3.5";
  return (
    <div
      data-testid="ca-strip"
      className={`flex h-[30px] w-full min-w-0 items-center rounded-full border border-[#2b2118]/15 bg-[#F6F1E7] pl-2 pr-1 ${className}`}
    >
      <span className="mr-1.5 hidden h-3.5 w-3.5 shrink-0 @[360px]:block" aria-hidden="true">
        <SolanaMark gradientId={gradientId} />
      </span>
      <button
        type="button"
        data-testid="ca-strip-address"
        data-full={TOKEN_CA}
        onClick={copy}
        className="mr-2 min-w-0 flex-1 whitespace-nowrap text-left font-mono text-[9px] leading-none tracking-normal text-[#2b2118] @[336px]:text-[10px] @[440px]:text-[13px]"
        style={{
          fontFamily: "ui-monospace, 'SF Mono', Menlo, Consolas, 'Roboto Mono', monospace",
          letterSpacing: "0px",
          transform: "none",
        }}
      >
        {TOKEN_CA}
      </button>
      <button
        type="button"
        data-testid="ca-strip-copy"
        aria-label={copied ? "Copied" : "Copy contract address"}
        onClick={copy}
        className={`relative mr-1 ${control}`}
      >
        {copied ? <span className="absolute -top-5 left-1/2 -translate-x-1/2 rounded-full bg-[#2b2118] px-1.5 py-0.5 text-[10px] leading-none font-semibold whitespace-nowrap text-[#F6F1E7]">Copied</span> : null}
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true" className={icon}>
          <rect x="8" y="8" width="12" height="12" rx="2" />
          <path d="M4 16V6a2 2 0 0 1 2-2h10" />
        </svg>
      </button>
      <a
        href={PUMP_URL}
        target="_blank"
        rel="noopener noreferrer"
        data-testid="ca-strip-pump"
        aria-label="pump.fun"
        className={control}
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true" className={icon}>
          <path d="M7 17 17 7" />
          <path d="M9 7h8v8" />
        </svg>
      </a>
    </div>
  );
}

/** Header chip. The full contract opens in a popover; the downloaded card still prints it. */
export function HalfChip() {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const gradientId = useId().replace(/:/g, "");
  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 1600);
    return () => window.clearTimeout(timer);
  }, [copied]);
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
    <div className="relative shrink-0" ref={root}>
      <button
        type="button"
        data-testid="token-ca"
        title={TOKEN_CA}
        aria-expanded={open}
        aria-label="$HALF token"
        onClick={() => setOpen((value) => !value)}
        className="inline-flex h-7 items-center gap-1 rounded-full border border-ink/20 bg-white px-1.5 text-[11px] font-semibold shadow-[0_1px_0_rgba(26,18,11,0.06)] sm:h-8 sm:px-2 sm:text-xs"
      >
        <SolanaMark gradientId={gradientId} />
        $HALF
        <svg viewBox="0 0 16 16" aria-hidden="true" className="h-3 w-3 text-ink/55">
          <path d="M4 6.5 8 10.5 12 6.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      </button>
      {open ? (
        <div
          data-testid="token-ca-popover"
          className="absolute right-0 top-[calc(100%+8px)] z-50 w-[min(16rem,calc(100vw-2rem))] rounded-2xl border border-ink/15 bg-white p-3 text-left shadow-[0_10px_28px_rgba(26,18,11,0.1)]"
        >
          <p className="text-sm font-semibold">$HALF on Solana</p>
          <code
            data-testid="token-ca-address"
            data-full={TOKEN_CA}
            className="mt-1.5 block font-mono text-[11px] leading-snug break-all text-ink select-all"
          >
            {TOKEN_CA}
          </code>
          <div className="mt-2.5 flex items-center gap-2">
            <button
              type="button"
              data-testid="copy-ca"
              onClick={() => {
                void copyText(TOKEN_CA).then(() => setCopied(true));
              }}
              className="h-8 rounded-full bg-ink px-3 text-xs font-semibold text-paper"
            >
              {copied ? "Copied" : "Copy"}
            </button>
            <a
              href={PUMP_URL}
              target="_blank"
              rel="noopener noreferrer"
              data-testid="pump-fun"
              className="text-xs font-semibold text-ink underline-offset-2 hover:underline"
            >
              pump.fun ↗
            </a>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function CopyCa() {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(timer);
  }, [copied]);
  return (
    <button
      type="button"
      data-testid="copy-ca-dialog"
      onClick={() => {
        void copyText(TOKEN_CA).then(() => setCopied(true));
      }}
      className="h-10 shrink-0 rounded-full bg-ink px-3 text-xs font-semibold text-[#FAF6EE]"
    >
      {copied ? "Copied ✓" : "Copy"}
    </button>
  );
}

function AddressRow({
  label,
  hint,
  address,
  copied,
  testId,
  onCopy,
}: {
  label: string;
  hint: string;
  address: string;
  copied: boolean;
  testId: string;
  onCopy: () => void;
}) {
  return (
    <div className="mt-4">
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-sm font-semibold">{label}</p>
        <p className="text-xs text-ink/50">{hint}</p>
      </div>
      <div className="mt-1.5 flex items-start gap-2">
        <code className="min-w-0 flex-1 break-all rounded-2xl border border-ink/15 bg-paper px-3 py-2 font-mono text-[12px] leading-snug">
          {address}
        </code>
        <button
          type="button"
          data-testid={testId}
          onClick={onCopy}
          className="h-10 shrink-0 rounded-full bg-ink px-3 text-xs font-semibold text-paper"
        >
          {copied ? "Copied!" : "Copy"}
        </button>
      </div>
    </div>
  );
}
