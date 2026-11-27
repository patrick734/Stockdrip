"use client";

import { useState } from "react";
import { LAUNCH } from "@/config/launch";
import { feeBreakdown, project } from "@/lib/econ";
import { amount, toNum, usd } from "@/lib/format";
import { useStats } from "@/lib/hooks";
import { Section } from "./ui";

// Log-scale sliders: position 0..1000 -> value.
const logScale = (min: number, max: number) => ({
  toValue: (p: number) => min * Math.pow(max / min, p / 1000),
  toPos: (v: number) => (Math.log(v / min) / Math.log(max / min)) * 1000,
});
const HOLD = logScale(0.01, 10); // % of supply
const VOL = logScale(50_000, 5_000_000); // USD per day
const TIERS = [1, 2, 3] as const;

const fmtPct = (v: number) => (v < 0.1 ? v.toFixed(3) : v < 1 ? v.toFixed(2) : v.toFixed(1));
const fmtShares = (v: number) => (v >= 100 ? v.toFixed(1) : v >= 1 ? v.toFixed(3) : v.toFixed(5));

/** What holding X% of the supply earns at a given daily volume, and how fast the buyback burns supply. */
export function Calculator() {
  const { data: s } = useStats();
  const [holdPos, setHoldPos] = useState(() => HOLD.toPos(0.5));
  const [volPos, setVolPos] = useState(() => VOL.toPos(500_000));
  const [tier, setTier] = useState<number>(LAUNCH.fees.poolTierPct);
  const [copied, setCopied] = useState(false);

  const holdingPct = HOLD.toValue(holdPos);
  const dailyVolumeUsd = Math.round(VOL.toValue(volPos) / 1000) * 1000;
  // No stock price yet (no feed or reference set): USD figures still work, share counts show "—".
  const stockUsd = s?.quote.usd ?? 0;
  const tokenUsd = s?.token.priceUsd ?? 0;
  const totalSupply = s ? toNum(s.token.totalSupply, s.token.decimals) : 1_000_000_000;
  const p = project({ holdingPct, dailyVolumeUsd, tierPct: tier, stockUsd, tokenUsd, totalSupply });
  const f = feeBreakdown(tier);
  const sym = LAUNCH.quote.symbol;
  const t = LAUNCH.brand.ticker;

  const copy = async () => {
    const lines = [
      `$${t} · ${LAUNCH.brand.name}`,
      `At ${usd(dailyVolumeUsd)}/day of Montra volume (${tier}% pool):`,
      `• Holding ${fmtPct(holdingPct)}% earns ~${usd(p.dividendsUsd.day, false)}/day in $${sym} (${usd(p.dividendsUsd.month)}/mo${stockUsd > 0 ? `, ${fmtShares(p.dividendShares.month)} shares` : ""})`,
      tokenUsd > 0 ? `• Buyback burns ~${amount(p.burnMonthTokens)} $${t}/mo (${p.burnMonthPctSupply.toFixed(2)}% of supply)` : `• ${f.buyback.toFixed(2)}% of every trade buys $${t} back and burns it`,
      `Hold the coin. Earn tokenized stocks + auto buyback & burn on every Montra trade.`,
      typeof window !== "undefined" ? window.location.origin : "",
    ].filter(Boolean);
    await navigator.clipboard.writeText(lines.join("\n"));
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <Section id="calculator" index="05" title="Dividend & burn calculator">
      <div className="grid gap-6 lg:grid-cols-[1fr_1.1fr]">
        <div className="space-y-6">
          <label className="block">
            <span className="flex items-baseline justify-between">
              <span className="label">Your holdings</span>
              <b className="num text-[15px] text-emerald">{fmtPct(holdingPct)}% of supply</b>
            </span>
            <input type="range" min={0} max={1000} value={holdPos} onChange={(e) => setHoldPos(Number(e.target.value))} className="mt-2.5 w-full" />
            <span className="num flex justify-between text-[10.5px] text-dim">
              <span>0.01%</span>
              <span>10%</span>
            </span>
          </label>
          <label className="block">
            <span className="flex items-baseline justify-between">
              <span className="label">Daily Montra volume</span>
              <b className="num text-[15px] text-cyan">{usd(dailyVolumeUsd)}</b>
            </span>
            <input type="range" min={0} max={1000} value={volPos} onChange={(e) => setVolPos(Number(e.target.value))} className="mt-2.5 w-full" />
            <span className="num flex justify-between text-[10.5px] text-dim">
              <span>$50K</span>
              <span>$5M</span>
            </span>
          </label>
          <div>
            <span className="label">Pool fee tier</span>
            <div className="mt-2 grid grid-cols-3 border border-line">
              {TIERS.map((x) => (
                <button key={x} onClick={() => setTier(x)} className={`num h-10 text-[13px] font-semibold ${tier === x ? "bg-emerald text-[#03140d]" : "text-muted hover:text-text"}`}>
                  {x}%
                </button>
              ))}
            </div>
            <p className="num mt-2 text-[11px] leading-relaxed text-dim">
              Holders {f.holders.toFixed(2)}% · buyback {f.buyback.toFixed(2)}% · creator {f.creator.toFixed(2)}% · Montra {f.montra.toFixed(2)}% of each trade.
            </p>
          </div>
        </div>

        <div>
          <div className="grid grid-cols-3 gap-2">
            {(["day", "week", "month"] as const).map((k) => (
              <div key={k} className="border border-line bg-panel-2 px-3 py-3">
                <div className="label">{k === "day" ? "Daily" : k === "week" ? "Weekly" : "Monthly"}</div>
                <div className="num mt-1.5 text-[20px] font-semibold text-emerald">{usd(p.dividendsUsd[k], false)}</div>
                <div className="num mt-0.5 text-[11.5px] text-muted">
                  {stockUsd > 0 ? `${fmtShares(p.dividendShares[k])} ${sym}` : `— ${sym}`}
                </div>
              </div>
            ))}
          </div>
          <div className="mt-2 border border-line bg-panel-2 px-3.5 py-3">
            <div className="label">Projected supply burned per month</div>
            <div className="num mt-1.5 text-[20px] font-semibold text-cyan">
              {tokenUsd > 0 ? `${amount(p.burnMonthTokens)} ${t}` : "—"}
              {tokenUsd > 0 && <span className="ml-2 text-[13px] text-soft">{p.burnMonthPctSupply.toFixed(2)}% of supply</span>}
            </div>
            <div className="num mt-0.5 text-[11.5px] text-muted">{usd(((dailyVolumeUsd * f.buyback) / 100) * 30)} of buybacks a month at today&apos;s price</div>
          </div>
          <button onClick={() => void copy()} className="btn btn-cyan mt-3 h-11 w-full">
            {copied ? "Copied" : "Copy stats for X"}
          </button>
          <p className="mt-2 text-[11.5px] leading-relaxed text-dim">
            Based on today&apos;s {sym}
            {tokenUsd > 0 ? ` and $${t}` : ""} price, with dividends shared pro rata by holdings.
          </p>
        </div>
      </div>
    </Section>
  );
}
