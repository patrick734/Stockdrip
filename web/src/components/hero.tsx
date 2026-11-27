"use client";

import { LAUNCH } from "@/config/launch";
import { feeBreakdown } from "@/lib/econ";
import { amount, pct, usd } from "@/lib/format";
import { useStats } from "@/lib/hooks";
import { Stat } from "./ui";

/** Headline, live metrics and the fee split. Before launch the metrics read "—" (nothing is made up). */
export function Hero() {
  const { data: s } = useStats();
  const live = s?.live ? s : null;
  const f = feeBreakdown();
  const q = LAUNCH.quote;
  const stockName = LAUNCH.stocks.find((x) => x.symbol === q.symbol)?.name ?? q.name;
  const bars = [
    { label: "Holders", value: f.holders, color: "bg-emerald", text: "text-emerald" },
    { label: "Buyback & burn", value: f.buyback, color: "bg-cyan", text: "text-cyan" },
    { label: "Creator", value: f.creator, color: "bg-soft", text: "text-soft" },
    { label: "Montra", value: f.montra, color: "bg-dim", text: "text-muted" },
  ];

  return (
    <div id="metrics" className="scroll-mt-20">
      <div className="py-8 sm:py-12">
        <span className="label !text-cyan">Montra Markets · Elysium mainnet</span>
        <h1 className="mt-3 max-w-[900px] text-[32px] font-semibold leading-[1.08] tracking-tight sm:text-[48px]">
          Hold the coin. Earn <span className="text-emerald">tokenized stocks</span> + auto <span className="text-cyan">buyback & burn</span> on every Montra trade.
        </h1>
        <p className="mt-4 max-w-[680px] text-[15px] leading-relaxed text-soft">
          Every trade of ${LAUNCH.brand.ticker} pays a {f.tier}% fee in {stockName}. Each payout round sends half of the creator side to holders as {q.symbol}, pro rata, and
          uses 30% to buy ${LAUNCH.brand.ticker} back and burn it. All on-chain, all visible below.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        <Stat label="Quote stock asset" value={q.symbol} sub={`${stockName}${s?.quote.usd ? ` · ${usd(s.quote.usd, false)}${s.quote.usdSource === "reference" ? " ref." : ""}` : ""}`} />
        <Stat
          label="Stock dividends paid"
          accent="emerald"
          value={live ? `${amount(BigInt(live.dividends.totalQuote), live.quote.decimals)} ${q.symbol}` : "—"}
          sub={live ? `${usd(live.dividends.usd)}${live.dividends.estimated ? " · est. from split" : ""}` : "from launch"}
        />
        <Stat
          label="Supply burned"
          accent="cyan"
          value={live ? pct(live.burned.pct) : "—"}
          sub={live ? `${amount(BigInt(live.burned.tokens), live.token.decimals)} ${LAUNCH.brand.ticker} · ${usd(live.burned.usd)}` : "from launch"}
        />
        <Stat
          label="24h Montra volume"
          value={live?.volume24h ? usd(live.volume24h.usd) : "—"}
          sub={live?.volume24h ? `${amount(BigInt(live.volume24h.quote), live.quote.decimals)} ${q.symbol} · ${live.volume24h.swaps.toLocaleString("en-US")} swaps` : live ? " " : "from launch"}
        />
      </div>

      <div className="panel mt-2.5 p-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <span className="label">Fee split · {f.tier}% of every trade</span>
          <span className="num text-[11px] text-muted">Montra&apos;s {f.montra.toFixed(1)}% fixed on-chain · rest split each payout round</span>
        </div>
        <div className="mt-3 flex h-2.5 w-full overflow-hidden bg-line">
          {bars.map((b) => (
            <span key={b.label} className={b.color} style={{ width: `${(b.value / f.tier) * 100}%` }} />
          ))}
        </div>
        <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-4">
          {bars.map((b) => (
            <div key={b.label} className="flex items-baseline justify-between gap-2 border-l border-line pl-2.5">
              <span className="text-[12.5px] text-soft">{b.label}</span>
              <span className={`num text-[13px] font-semibold ${b.text}`}>{b.value.toFixed(2)}%</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
