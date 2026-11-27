"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useSignMessage } from "wagmi";
import { IS_LIVE, LAUNCH } from "@/config/launch";
import { amount } from "@/lib/format";
import { explain, useReadyWallet, useTally } from "@/lib/hooks";
import { voteMessage } from "@/lib/vote-message";
import { Section } from "./ui";

/** Holders sign (no gas) to pick which stock gets the next Stockdrip pool or treasury drop. */
export function Vote() {
  const { address, isConnected, ensure } = useReadyWallet();
  const { data: t } = useTally(address);
  const qc = useQueryClient();
  const { signMessageAsync } = useSignMessage();
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const totalWeight = t?.options.reduce((a, o) => a + o.weight, 0) ?? 0;
  const leader = t?.options.reduce((a, o) => (o.weight > a.weight ? o : a), t.options[0]);

  const vote = async (choice: string) => {
    setMsg(null);
    try {
      setBusy(choice);
      await ensure();
      const who = address;
      if (!who) throw new Error("Connect your wallet first.");
      const issued = new Date().toISOString();
      const signature = await signMessageAsync({ message: voteMessage({ round: LAUNCH.vote.round, choice, address: who, issued }) });
      const r = await fetch("/api/votes", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ address: who, choice, issued, signature }) });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error ?? "Your vote wasn't saved.");
      qc.setQueryData(["tally", who], j);
      setMsg(`Vote recorded: ${choice}.`);
    } catch (e) {
      setMsg(explain(e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <Section
      id="vote"
      index="06"
      title="Holder vote"
      right={<span className="num text-[11px] text-muted">{t ? `${t.totalVoters} voter${t.totalVoters === 1 ? "" : "s"} · ${LAUNCH.vote.round}` : ""}</span>}
    >
      <p className="max-w-[720px] text-[14.5px] leading-relaxed text-soft">{LAUNCH.vote.question}</p>
      <p className="mt-1 text-[12.5px] text-muted">
        Sign a message with your wallet: free, no transaction. {IS_LIVE ? `Weighted by your ${LAUNCH.brand.ticker} balance; vote again to change it.` : "Before launch, every signed vote counts once."}
      </p>
      <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        {(t?.options ?? LAUNCH.stocks.map((s) => ({ ...s, votes: 0, weight: 0 }))).map((o) => {
          const share = totalWeight > 0 ? (o.weight / totalWeight) * 100 : 0;
          const mine = t?.mine === o.symbol;
          return (
            <button
              key={o.symbol}
              onClick={() => void vote(o.symbol)}
              disabled={!!busy}
              className={`relative overflow-hidden border px-3.5 py-3 text-left transition-colors ${mine ? "border-emerald" : "border-line hover:border-line-2"} bg-panel-2`}
            >
              <span className="absolute inset-y-0 left-0 bg-emerald/10" style={{ width: `${share}%` }} />
              <span className="relative flex items-baseline justify-between gap-2">
                <b className="num text-[15px]">{o.symbol}</b>
                <span className="num text-[12px] text-muted">{share.toFixed(1)}%</span>
              </span>
              <span className="relative mt-0.5 flex items-baseline justify-between gap-2 text-[12px] text-muted">
                <span className="truncate">{o.name}</span>
                <span className="num">{IS_LIVE ? amount(o.weight) : o.votes}</span>
              </span>
              {mine && <span className="num relative mt-1.5 block text-[10.5px] tracking-[0.12em] text-emerald">YOUR VOTE</span>}
              {busy === o.symbol && <span className="num relative mt-1.5 block text-[10.5px] text-cyan">SIGN IN WALLET…</span>}
            </button>
          );
        })}
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[12.5px]">
        <span className="text-muted">{leader && totalWeight > 0 ? `Leading: ${leader.symbol} (${leader.name})` : "No votes yet."}</span>
        {!isConnected && <span className="text-muted">Connecting happens when you pick a stock.</span>}
      </div>
      {msg && <p className="num mt-2 text-[12px] text-amber">{msg}</p>}
    </Section>
  );
}
