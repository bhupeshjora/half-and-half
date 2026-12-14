import { useEffect, useState } from "react";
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

export function QuietFooter({ showOpenCredit = false }: { showOpenCredit?: boolean }) {
  const credit = useFooterCredit();
  const [open, setOpen] = useState(false);

  return (
    <>
      <footer
        data-testid={showOpenCredit ? "landing-footer" : undefined}
        className="flex shrink-0 flex-col items-center gap-2 px-4 pt-4 pb-[max(20px,env(safe-area-inset-bottom))] text-[13px] text-ink/45 min-[1024px]:flex-row min-[1024px]:flex-wrap min-[1024px]:justify-center"
      >
        <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1">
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

export function TokenCaPill({ compact = false }: { compact?: boolean }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(timer);
  }, [copied]);
  return (
    <div className="flex w-full shrink-0 justify-center">
      <div
        data-testid="token-ca"
        title={TOKEN_CA}
        className="flex w-full max-w-full flex-col gap-1 rounded-2xl border-2 border-ink bg-white px-1.5 py-1 shadow-[3px_3px_0_#1a120b] sm:w-auto sm:flex-row sm:items-center sm:gap-1.5 sm:rounded-full sm:py-1 sm:pr-1 sm:pl-1"
      >
        <div className="flex items-center gap-1 sm:contents">
          <span className="rounded-full bg-ink px-2 py-1 text-[11px] font-bold tracking-wide text-[#FAF6EE] sm:px-2.5 sm:py-1.5 sm:text-xs">
            $HALF
          </span>
          <span className="text-[10px] font-bold tracking-wide text-ink sm:text-xs">CA:</span>
          <button
            type="button"
            data-testid="copy-ca"
            onClick={() => {
              void copyText(TOKEN_CA).then(() => setCopied(true));
            }}
            className="ml-auto grid h-7 shrink-0 place-items-center rounded-full bg-ink px-2.5 text-[11px] font-semibold text-[#FAF6EE] sm:order-4 sm:ml-0 sm:h-9 sm:px-3 sm:text-xs"
          >
            {copied ? "Copied ✓" : "Copy"}
          </button>
          {compact ? null : (
            <a
              href={PUMP_URL}
              target="_blank"
              rel="noopener noreferrer"
              data-testid="pump-fun"
              className="grid h-7 shrink-0 place-items-center rounded-full border border-ink/15 bg-[#FAF6EE] px-2 text-[11px] font-semibold text-ink sm:order-5 sm:h-9 sm:px-3 sm:text-xs"
            >
              pump.fun ↗
            </a>
          )}
        </div>
        <code
          data-testid="token-ca-address"
          className="block w-full text-center font-mono text-[10px] leading-none tracking-[-0.04em] whitespace-nowrap text-ink min-[360px]:text-[11px] min-[360px]:tracking-[-0.02em] sm:order-3 sm:w-auto sm:text-[13px] sm:tracking-normal"
        >
          {TOKEN_CA}
        </code>
      </div>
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
