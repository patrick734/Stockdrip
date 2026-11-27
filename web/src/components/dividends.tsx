"use client";

import { useQuery } from "@tanstack/react-query";
import { parseUnits, type Address } from "viem";
import { useReadContract } from "wagmi";
import { ELYSIUM, IS_LIVE, LAUNCH } from "@/config/launch";
import { erc20Abi } from "@/lib/abis";
import { explorerTx } from "@/lib/chain";
import { feeBreakdown } from "@/lib/econ";
import { ago, amount, pct, toNum, usd } from "@/lib/format";
import { useReadyWallet, useStats } from "@/lib/hooks";
import type { HolderDividends } from "@/lib/types";
import { DemoBadge, Section, Stat } from "./ui";

/**
 * The connected holder's balance, share of circulating supply and stock dividends. Dividends are airdropped by the
 * dev wallet each payout round, straight to holders' wallets: nothing to claim.
 */
export function Dividends() {
  const { data: s } = useStats();
  const { address, isConnected } = useReadyWallet();
  const demo = !IS_LIVE;

  const bal = useReadContract({
    address: LAUNCH.addresses.token as Address,
    abi: erc20Abi,
    functionName: "balanceOf",
    args: address ? [address] : undefined,
    chainId: ELYSIUM.id,
    query: { enabled: IS_LIVE && !!address, refetchInterval: 20_000 },
  });
  const paid = useQuery<HolderDividends>({
    queryKey: ["holder", address],
    enabled: IS_LIVE && !!address,
    queryFn: async () => {
      const r = await fetch(`/api/holder?address=${address}`, { cache: "no-store" });
      if (!r.ok) throw new Error("holder");
      return r.json();
    },
    refetchInterval: 60_000,
  });

  const td = s?.token.decimals ?? 18;
  const qd = s?.quote.decimals ?? 18;
  const sym = LAUNCH.quote.symbol;
  const now = Math.floor(Date.now() / 1000);
  // Demo: a sample holder with 0.5% of supply.
  const balance = demo ? parseUnits("5000000", 18) : (bal.data ?? null);
  const lifetime = demo ? parseUnits("0.1875", 18) : paid.data ? BigInt(paid.data.lifetime) : null;
  const last = demo ? { amount: parseUnits("0.0124", 18).toString(), txHash: "", timestamp: now - 6 * 3600 } : (paid.data?.payouts[0] ?? null);

  const circulating = s ? BigInt(s.token.totalSupply) - BigInt(s.token.deadBalance) - BigInt(s.token.poolBalance) : 0n;
  const share = balance != null && circulating > 0n ? toNum(balance, td) / toNum(circulating, td) : null;
  const stockUsd = s?.quote.usd ?? null;
  const usdOf = (v: bigint | null) => (v == null || stockUsd == null ? null : toNum(v, qd) * stockUsd);
  // At today's volume: 24h volume × the holders' cut × your share of what's eligible.
  const perDay = s?.volume24h && share != null ? (toNum(s.volume24h.quote, qd) * feeBreakdown().holders * share) / 100 : null;

  return (
    <Section id="dividends" index="03" title="My dividends" right={demo ? <DemoBadge /> : null}>
      {!demo && !isConnected ? (
        <p className="text-sm text-muted">
          Connect your wallet to see your {LAUNCH.brand.ticker} balance and the {sym} paid to you.
        </p>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
            <Stat
              label={`${LAUNCH.brand.ticker} balance`}
              value={balance == null ? "—" : amount(balance, td)}
              sub={s?.token.priceUsd && balance != null ? usd(toNum(balance, td) * s.token.priceUsd) : " "}
            />
            <Stat label="Share of circulating" value={pct(share == null ? null : share * 100, 3)} sub="excl. burned & pool" />
            <Stat
              label="Dividends received"
              accent="emerald"
              value={lifetime == null ? "—" : `${amount(lifetime, qd)} ${sym}`}
              sub={lifetime == null ? " " : `${usd(usdOf(lifetime))} lifetime`}
            />
            <Stat
              label="Est. at today's volume"
              value={perDay == null ? "—" : `${amount(perDay, 0, 5)} ${sym}`}
              sub={perDay == null || stockUsd == null ? "per day" : `${usd(perDay * stockUsd, false)} per day`}
            />
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 border border-line bg-panel-2 px-3.5 py-3 text-[13px]">
            <span className="chip border-emerald/40 text-emerald">Auto-paid</span>
            <span className="text-soft">
              Paid in {sym} straight to your wallet each payout round, pro rata to your {LAUNCH.brand.ticker}. Nothing to claim.
            </span>
            {last && (
              <span className="num ml-auto text-[12px] text-muted">
                Last payout {amount(BigInt(last.amount), qd)} {sym} · {last.timestamp ? ago(last.timestamp) : ""}
                {last.txHash && !demo && (
                  <>
                    {" "}
                    ·{" "}
                    <a href={explorerTx(last.txHash)} target="_blank" rel="noreferrer" className="text-cyan hover:underline">
                      tx ↗
                    </a>
                  </>
                )}
              </span>
            )}
          </div>
        </>
      )}
    </Section>
  );
}
