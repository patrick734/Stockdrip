import { LAUNCH } from "@/config/launch";

/** The Stockdrip mark: a drop with a rising chart inside (dividends that grow). Drawn on a 64 grid. */
export function LogoMark({ size = 32, glow = false }: { size?: number; glow?: boolean }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      style={glow ? { filter: "drop-shadow(0 0 10px rgba(52,211,153,0.45))" } : undefined}
    >
      <path d="M32 5C32 5 12 29 12 41a20 20 0 0 0 40 0C52 29 32 5 32 5z" stroke="#34D399" strokeWidth={4} strokeLinejoin="round" />
      <path d="M21 47l8-8 6 5 9-11" stroke="#22D3EE" strokeWidth={4} strokeLinecap="round" strokeLinejoin="round" />
      <path d="M38 33h6v6" stroke="#22D3EE" strokeWidth={4} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** The brand name as a logo, from the launch config: "Stock" + "drip" in emerald when the name ends in "drip". */
export function Wordmark({ className = "" }: { className?: string }) {
  const name = LAUNCH.brand.name;
  const cut = name.toLowerCase().endsWith("drip") ? name.length - 4 : name.length;
  return (
    <span className={`font-semibold tracking-tight ${className}`}>
      {name.slice(0, cut)}
      <span className="text-emerald">{name.slice(cut)}</span>
    </span>
  );
}
