"use client";

import Link from "next/link";
import { useState } from "react";
import { useAccount } from "wagmi";
import { ELYSIUM, LAUNCH } from "@/config/launch";
import { explain, useReadyWallet } from "@/lib/hooks";

/** The four steps from zero to earning, with the wallet and network steps done right here. */
export function WelcomeSteps() {
  const { isConnected, chainId } = useAccount();
  const { ensure } = useReadyWallet();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const ready = isConnected && chainId === ELYSIUM.id;
  const sym = LAUNCH.payout.symbol;
  const pair = LAUNCH.quote.symbol;
  const t = LAUNCH.brand.ticker;

  const connect = async () => {
    setMsg(null);
    setBusy(true);
    try {
      await ensure();
    } catch (e) {
      setMsg(explain(e));
    } finally {
      setBusy(false);
    }
  };

  const steps = [
    {
      title: "Connect a wallet on Elysium",
      body: "Elysium is Kinetiq's Hyperliquid L2 (chain 99901). One click adds it to MetaMask, Rabby or OKX Wallet and switches to it.",
      action: (
        <button onClick={() => void connect()} disabled={busy || ready} className={`btn ${ready ? "border-emerald/50 text-emerald" : "btn-emerald"}`}>
          {ready ? "✓ Connected to Elysium" : busy ? "Check your wallet…" : "Connect & add Elysium"}
        </button>
      ),
    },
    {
      title: "Get HYPE on Elysium",
      body: `$${t} is bought with HYPE, and every transaction on Elysium pays a small fee in HYPE. Bridge HYPE to Elysium from HyperEVM, or have someone send you some on Elysium.`,
    },
    {
      title: `Buy $${t} on Montra`,
      body: `$${t} trades on Montra Markets, paired with ${pair}. The pool is locked and holds the whole supply: there's no presale and no team mint.`,
      action: (
        <a href={LAUNCH.links.montraTrade} target="_blank" rel="noreferrer" className="btn btn-cyan">
          Trade on Montra ↗
        </a>
      ),
    },
    {
      title: "Hold. Dividends arrive on their own",
      body: `Each payout round, holders are paid in ${sym} straight to their wallets, pro rata, and part of the fees buys $${t} back and burns it. Nothing to claim or stake.`,
      action: (
        <Link href="/#dividends" className="btn">
          See my dividends
        </Link>
      ),
    },
  ];

  return (
    <div>
      <ol className="grid gap-2.5 md:grid-cols-2">
        {steps.map((s, i) => (
          <li key={s.title} className="panel flex flex-col p-5">
            <span className="num text-[12px] text-cyan">{String(i + 1).padStart(2, "0")}</span>
            <b className="mt-2 text-[17px] tracking-tight">{s.title}</b>
            <p className="mt-2 flex-1 text-[14px] leading-relaxed text-soft">{s.body}</p>
            {s.action && <div className="mt-4">{s.action}</div>}
          </li>
        ))}
      </ol>
      {msg && <p className="num mt-3 text-[12px] text-amber">{msg}</p>}
    </div>
  );
}
