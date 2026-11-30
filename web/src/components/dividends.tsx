"use client";

import { useQuery } from "@tanstack/react-query";
import type { Address } from "viem";
import { useReadContract } from "wagmi";
import { ELYSIUM, IS_LIVE, LAUNCH } from "@/config/launch";
import { erc20Abi } from "@/lib/abis";
import { explorerTx } from "@/lib/chain";
import { feeBreakdown } from "@/lib/econ";
import { ago, amount, pct, toNum, usd } from "@/lib/format";
import { useReadyWallet, useStats } from "@/lib/hooks";
import type { HolderDividends } from "@/lib/types";
import { Section, Stat } from "./ui";

/**
 * The connected holder's balance, share of circulating supply and stock dividends. Dividends are airdropped by the
 * dev wallet each payout round, straight to holders' wallets: nothing to claim.
 */
export function Dividends() {
  const { data: s } = useStats();
  const { address, isConnected } = useReadyWallet();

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
  const pd = s?.payout.decimals ?? LAUNCH.payout.decimals;
  const sym = LAUNCH.payout.symbol;
  const balance = bal.data ?? null;
  const lifetime = paid.data ? BigInt(paid.data.lifetime) : null;
  const last = paid.data?.payouts[0] ?? null;

  const circulating = s ? BigInt(s.token.totalSupply) - BigInt(s.token.deadBalance) - BigInt(s.token.poolBalance) : 0n;
  const share = balance != null && circulating > 0n ? toNum(balance, td) / toNum(circulating, td) : null;
  const stockUsd = s?.payout.usd ?? null;
  const usdOf = (v: bigint | null) => (v == null || stockUsd == null ? null : toNum(v, pd) * stockUsd);
  // At today's volume: 24h HYPE volume × the holders' cut × your share, valued in the payout stock at the swap pool price.
  const perQuote = s?.payout.perQuote ?? null;
  const perDay = s?.volume24h && share != null && perQuote ? ((toNum(s.volume24h.quote, qd) * feeBreakdown().holders * share) / 100) * perQuote : null;

  return (
    <Section id="dividends" index="03" title="My dividends">
      {!IS_LIVE ? (
        <p className="text-sm leading-relaxed text-muted">
          Your ${LAUNCH.brand.ticker} balance and the {sym} paid to you show here once ${LAUNCH.brand.ticker} launches. Payouts go straight to holders&apos; wallets each
          round: nothing to claim.
        </p>
      ) : !isConnected ? (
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
              value={lifetime == null ? "—" : `${amount(lifetime, pd)} ${sym}`}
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
                Last payout {amount(BigInt(last.amount), pd)} {sym} · {last.timestamp ? ago(last.timestamp) : ""}
                {last.txHash && (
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
