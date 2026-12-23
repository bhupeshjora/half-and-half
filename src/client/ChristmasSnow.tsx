const FLAKES = Array.from({ length: 46 }, (_, index) => {
  const size = 16 + (index % 6) * 3;
  const left = `${(index * 19 + 4) % 100}%`;
  const delay = `${((index * 0.37) % 6).toFixed(2)}s`;
  const duration = `${7.5 + (index % 6) * 0.7}s`;
  const drift = `${(index % 2 === 0 ? 1 : -1) * (16 + (index % 5) * 7)}px`;
  const still = `${6 + ((index * 17) % 84)}%`;
  const spin = `${(index % 2 === 0 ? 1 : -1) * (140 + (index % 4) * 40)}deg`;
  return { left, size, delay, duration, drift, still, spin };
});

function SnowflakeMark() {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" className="xmas-flake-mark">
      <g fill="none" stroke="#fffdf8" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round">
        <path d="M16 3.2v25.6M5.1 9.4l21.8 13.2M5.1 22.6 26.9 9.4" />
        <path d="M16 7.2 13.2 4.6M16 7.2l2.8-2.6M16 24.8l-2.8 2.6M16 24.8l2.8 2.6" />
        <path d="M8.4 11.4 5.2 10.6M8.4 11.4 7.2 8.2M23.6 20.6l3.2.8M23.6 20.6l1.2 3.2" />
        <path d="M8.4 20.6 5.2 21.4M8.4 20.6 7.2 23.8M23.6 11.4l3.2-.8M23.6 11.4l1.2-3.2" />
      </g>
      <g fill="none" stroke="#1A120B" strokeWidth="1.55" strokeLinecap="round" strokeLinejoin="round">
        <path d="M16 3.2v25.6M5.1 9.4l21.8 13.2M5.1 22.6 26.9 9.4" />
        <path d="M16 7.2 13.2 4.6M16 7.2l2.8-2.6M16 24.8l-2.8 2.6M16 24.8l2.8 2.6" />
        <path d="M8.4 11.4 5.2 10.6M8.4 11.4 7.2 8.2M23.6 20.6l3.2.8M23.6 20.6l1.2 3.2" />
        <path d="M8.4 20.6 5.2 21.4M8.4 20.6 7.2 23.8M23.6 11.4l3.2-.8M23.6 11.4l1.2-3.2" />
      </g>
      <circle cx="16" cy="16" r="2.1" fill="#fffdf8" stroke="#1A120B" strokeWidth="1.3" />
    </svg>
  );
}

/** Landing-only snow. Pointer events pass through so play controls stay usable. */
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
            ["--spin" as string]: flake.spin,
          }}
        >
          <SnowflakeMark />
        </span>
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
