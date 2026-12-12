import { useEffect, useState } from "react";

/** Wallet addresses, copied verbatim. */
const EVM_ADDRESS = "0x3CD9d4B445B486B3997EffE350356Eabf08B0Af6";
const SOL_ADDRESS = "E81vuXe3iddgBkm3eoATyKPUhKyk4VreJxeKZhiZJ2cg";

export function SupportButton() {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        data-testid="donate"
        onClick={() => setOpen(true)}
        className="inline-flex items-center gap-2 rounded-full border border-ink/15 bg-white/80 px-3.5 py-1.5 text-sm font-medium text-ink shadow-sm"
      >
        <svg width="15" height="15" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2 4 4 0 0 1 7 2c0 5.6-7 10-7 10z" />
        </svg>
        Support
      </button>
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
