const FLAKES = [
  { left: "4%", size: 5, delay: "0s", duration: "11s", drift: "18px", still: "12%" },
  { left: "11%", size: 3, delay: "1.4s", duration: "14s", drift: "-12px", still: "28%" },
  { left: "18%", size: 6, delay: "0.6s", duration: "12s", drift: "22px", still: "8%" },
  { left: "26%", size: 4, delay: "2.2s", duration: "15s", drift: "-16px", still: "42%" },
  { left: "33%", size: 3, delay: "0.3s", duration: "10s", drift: "10px", still: "18%" },
  { left: "41%", size: 5, delay: "1.8s", duration: "13s", drift: "-20px", still: "55%" },
  { left: "48%", size: 4, delay: "2.8s", duration: "16s", drift: "14px", still: "22%" },
  { left: "56%", size: 6, delay: "0.9s", duration: "11.5s", drift: "-8px", still: "36%" },
  { left: "63%", size: 3, delay: "1.1s", duration: "14.5s", drift: "20px", still: "14%" },
  { left: "71%", size: 5, delay: "2.5s", duration: "12.5s", drift: "-18px", still: "48%" },
  { left: "78%", size: 4, delay: "0.4s", duration: "13.5s", drift: "12px", still: "26%" },
  { left: "85%", size: 6, delay: "1.6s", duration: "10.5s", drift: "-14px", still: "9%" },
  { left: "92%", size: 3, delay: "2.1s", duration: "15.5s", drift: "16px", still: "33%" },
  { left: "8%", size: 4, delay: "3.2s", duration: "17s", drift: "-10px", still: "62%" },
  { left: "52%", size: 3, delay: "3.6s", duration: "16.5s", drift: "8px", still: "70%" },
  { left: "88%", size: 4, delay: "3.9s", duration: "18s", drift: "-6px", still: "58%" },
] as const;

/** Light landing-only snow. Pointer events pass through so play controls stay usable. */
export function ChristmasSnow() {
  return (
    <div className="xmas-snow" data-testid="christmas-snow" aria-hidden="true">
      {FLAKES.map((flake, index) => (
        <span
          key={index}
          className="xmas-flake"
          style={{
            left: flake.left,
            width: flake.size,
            height: flake.size,
            animationDelay: flake.delay,
            animationDuration: flake.duration,
            ["--drift" as string]: flake.drift,
            ["--still-top" as string]: flake.still,
          }}
        />
      ))}
    </div>
  );
}

export function HollySprig({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 44 28" aria-hidden="true" className={className}>
      <path d="M8 18c6-10 12-12 16-8 2-8 10-10 14-4-6 2-8 8-6 14-8-2-14 0-18 6-2-6-6-8-6-8Z" fill="#1F9D55" stroke="#1A120B" strokeWidth="1.2" />
      <path d="M22 16c4-8 10-10 16-6-5 3-7 8-5 13-6-1-10 1-13 5-1-5-2-8 2-12Z" fill="#2F7D45" stroke="#1A120B" strokeWidth="1.2" />
      <circle cx="20" cy="18" r="2.4" fill="#E23A2B" stroke="#1A120B" strokeWidth="0.8" />
      <circle cx="25" cy="20" r="2.2" fill="#E23A2B" stroke="#1A120B" strokeWidth="0.8" />
    </svg>
  );
}
