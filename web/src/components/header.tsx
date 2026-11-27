"use client";

import Link from "next/link";
import { useState } from "react";
import { useAccount, useConnect, useDisconnect, useSwitchChain } from "wagmi";
import { ELYSIUM, IS_LIVE, LAUNCH } from "@/config/launch";
import { useStats, explain } from "@/lib/hooks";
import { short } from "@/lib/format";
import { DemoBadge } from "./ui";

const NAV = [
  ["Metrics", "/#metrics"],
  ["My dividends", "/#dividends"],
  ["Burn engine", "/#burn"],
  ["Calculator", "/#calculator"],
  ["Vote", "/#vote"],
  ["Proof", "/#proof"],
] as const;

/** Brand, network status, wallet, and the way to Montra. */
export function Header() {
  const { address, isConnected, chainId } = useAccount();
  const { connectAsync, connectors, isPending } = useConnect();
  const { disconnect } = useDisconnect();
  const { switchChainAsync, isPending: switching } = useSwitchChain();
  const { data: stats } = useStats();
  const [err, setErr] = useState<string | null>(null);
  const wrongChain = isConnected && chainId !== ELYSIUM.id;

  const connect = async () => {
    setErr(null);
    try {
      const c = connectors[0];
      if (!c) throw new Error("No browser wallet found. Install MetaMask, Rabby or OKX Wallet.");
      await connectAsync({ connector: c, chainId: ELYSIUM.id });
    } catch (e) {
      setErr(explain(e));
    }
  };
  const toElysium = async () => {
    setErr(null);
    try {
      await switchChainAsync({ chainId: ELYSIUM.id });
    } catch (e) {
      setErr(explain(e));
    }
  };

  return (
    <header className="sticky top-0 z-30 border-b border-line bg-bg/90 backdrop-blur">
      <div className="mx-auto flex max-w-[1240px] flex-wrap items-center gap-x-4 gap-y-2.5 px-4 py-3 sm:px-6">
        <Link href="/" className="flex items-center gap-2.5">
          <span className="grid h-8 w-8 place-items-center border border-emerald/60 text-emerald">
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <path d="M2 13V6l3 3 3-6 3 6 3-3v7z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
            </svg>
          </span>
          <span className="leading-tight">
            <b className="block text-[15px] tracking-tight">{LAUNCH.brand.name}</b>
            <span className="num block text-[11px] text-muted">${LAUNCH.brand.ticker}</span>
          </span>
        </Link>

        <span className={`chip ${stats?.chain.ok === false ? "border-red/50 text-red" : "border-emerald/40 text-emerald"}`}>
          <span className="dot !h-1.5 !w-1.5" />
          Elysium · {ELYSIUM.id}
          {stats?.chain.block ? <span className="text-muted">#{stats.chain.block.toLocaleString("en-US")}</span> : null}
        </span>
        {IS_LIVE ? (
          <span className="chip border-cyan/40 text-cyan">
            <span className="dot !h-1.5 !w-1.5" /> Live on-chain
          </span>
        ) : (
          <DemoBadge />
        )}


        <div className="ml-auto flex items-center gap-2">
          <a href={LAUNCH.links.montraTrade} target="_blank" rel="noreferrer" className="btn btn-cyan hidden sm:inline-flex">
            Trade on Montra ↗
          </a>
          {wrongChain ? (
            <button onClick={() => void toElysium()} disabled={switching} className="btn border-amber/60 text-amber">
              {switching ? "Switching…" : "Switch to Elysium"}
            </button>
          ) : isConnected && address ? (
            <button onClick={() => disconnect()} className="btn" title="Disconnect">
              <span className="dot !h-1.5 !w-1.5 text-emerald" />
              {short(address)}
            </button>
          ) : (
            <button onClick={() => void connect()} disabled={isPending} className="btn btn-emerald">
              {isPending ? "Connecting…" : "Connect wallet"}
            </button>
          )}
        </div>
      </div>
      {err && <p className="num mx-auto max-w-[1240px] px-4 pb-2 text-[11.5px] text-amber sm:px-6">{err}</p>}
      <nav className="border-t border-line">
        <div className="no-scrollbar mx-auto flex max-w-[1240px] gap-6 overflow-x-auto px-4 sm:px-6">
          {NAV.map(([label, href], i) => (
            <a key={href} href={href} className="num flex h-9 flex-none items-center gap-2 text-[11.5px] tracking-[0.08em] text-muted hover:text-text">
              <span className="text-dim">{String(i + 2).padStart(2, "0")}</span>
              {label.toUpperCase()}
            </a>
          ))}
          <span className="ml-auto flex flex-none items-center gap-5">
            <Link href="/welcome" className="num flex h-9 items-center text-[11.5px] tracking-[0.08em] text-emerald hover:text-text">
              NEW HERE?
            </Link>
            <Link href="/docs" className="num flex h-9 items-center text-[11.5px] tracking-[0.08em] text-cyan hover:text-text">
              DOCS
            </Link>
          </span>
        </div>
      </nav>
    </header>
  );
}
