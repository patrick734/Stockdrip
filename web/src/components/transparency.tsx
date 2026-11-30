"use client";

import { DEAD, IS_LIVE, LAUNCH } from "@/config/launch";
import { explorerAddress } from "@/lib/chain";
import { useStats } from "@/lib/hooks";
import { Section } from "./ui";

/** Every contract a holder might want to check, linked to the Elysium explorer, plus the launch guarantees. */
export function Transparency() {
  const { data: s } = useStats();
  const a = LAUNCH.addresses;
  const rows: { label: string; address?: string; href?: string; note?: string }[] = [
    { label: `${LAUNCH.brand.ticker} token`, address: a.token || undefined },
    { label: "Montra Uniswap v4 pool", address: a.poolManager, note: s?.vault.poolId ? `pool id ${s.vault.poolId.slice(0, 10)}…${s.vault.poolId.slice(-6)}` : "PoolManager · pool id after launch" },
    { label: "Dev wallet (claims fees, runs payouts)", address: LAUNCH.dividends.devWallet || undefined },
    { label: `HYPE → ${LAUNCH.payout.symbol} swap (StockdripSwap)`, address: LAUNCH.dividends.swap || undefined },
    { label: "Dividend payouts (StockdripDisperse)", address: LAUNCH.dividends.disperse || undefined },
    { label: "Buyback & Burn Vault", address: a.buybackVault || undefined },
    { label: `${LAUNCH.payout.symbol} (dividend stock)`, address: LAUNCH.payout.address },
    { label: "Burn address", address: DEAD },
    { label: "Titan Locker team lock", href: LAUNCH.links.titanLocker || undefined, address: a.teamLock || undefined },
  ];
  const badges = ["Locked v4 LP", "Zero mint", "Zero pause", "On-chain payouts & burns"];

  return (
    <Section id="proof" index="07" title="Transparency & verification">
      <div className="flex flex-wrap gap-2">
        {badges.map((b) => (
          <span key={b} className="chip border-emerald/40 text-emerald">
            <svg width="11" height="11" viewBox="0 0 12 12" fill="none" aria-hidden="true">
              <path d="M2 6.5l2.5 2.5L10 3" stroke="currentColor" strokeWidth="1.8" />
            </svg>
            {b}
          </span>
        ))}
      </div>
      <div className="mt-4 divide-y divide-line border border-line">
        {rows.map((r) => {
          const link = r.href ?? (r.address ? explorerAddress(r.address) : undefined);
          return (
            <div key={r.label} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-3.5 py-2.5">
              <span className="text-[13.5px] text-soft">{r.label}</span>
              <span className="num flex min-w-0 items-center gap-3 text-[12px]">
                {r.note && <span className="text-dim">{r.note}</span>}
                {link ? (
                  <a href={link} target="_blank" rel="noreferrer" className="truncate text-cyan hover:underline">
                    {r.address ?? "Open ↗"}
                    {r.address ? " ↗" : ""}
                  </a>
                ) : (
                  <span className="text-dim">{IS_LIVE ? "not set" : "set at launch"}</span>
                )}
              </span>
            </div>
          );
        })}
      </div>
      <p className="mt-3 text-[12.5px] leading-relaxed text-muted">
        Montra launches into a locked Uniswap v4 pool with the whole supply in it: no bonding curve, and the token has no mint, pause or blacklist. The dev wallet claims the
        creator fees and runs each payout round: holders are paid through StockdripDisperse (every payment is logged on-chain), and the buyback share goes to the vault, which can
        only buy ${LAUNCH.brand.ticker} and send it to the burn address. The vault&apos;s owner can tune limits but can never withdraw the stock or the token.
      </p>
    </Section>
  );
}
