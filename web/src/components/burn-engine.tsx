"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import type { Address } from "viem";
import { usePublicClient, useWriteContract } from "wagmi";
import { ELYSIUM, IS_LIVE, LAUNCH } from "@/config/launch";
import { vaultAbi } from "@/lib/abis";
import { explorerAddress, explorerTx } from "@/lib/chain";
import { ago, amount, short, toNum, usd } from "@/lib/format";
import { explain, useReadyWallet, useStats } from "@/lib/hooks";
import { Section } from "./ui";

/** Slippage the site allows on its own fresh quote when sending a burn. */
const SLIPPAGE_BPS = 100n;

function useNow() {
  const [now, setNow] = useState(() => Math.floor(Date.now() / 1000));
  useEffect(() => {
    const t = setInterval(() => setNow(Math.floor(Date.now() / 1000)), 1000);
    return () => clearInterval(t);
  }, []);
  return now;
}

/** Vault progress toward the next burn, the public Trigger Burn button, and the burn ledger. */
export function BurnEngine() {
  const { data: s } = useStats();
  const qc = useQueryClient();
  const { address, ensure } = useReadyWallet();
  const pc = usePublicClient({ chainId: ELYSIUM.id });
  const { writeContractAsync } = useWriteContract();
  const now = useNow();
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ text: string; tx?: string } | null>(null);

  // Before launch there's no vault yet: figures read "—".
  const v = IS_LIVE ? s?.vault : undefined;
  const qd = s?.quote.decimals ?? 18;
  const td = s?.token.decimals ?? 18;
  const sym = LAUNCH.quote.symbol;
  const balance = v ? toNum(v.balance, qd) : 0;
  const threshold = v ? toNum(v.threshold, qd) : 0;
  const progress = threshold > 0 ? Math.min(100, (balance / threshold) * 100) : balance > 0 ? 100 : 0;
  const coolingFor = v && v.readyAt > now ? v.readyAt - now : 0;
  const ready = !!v && balance > 0 && balance >= threshold && coolingFor === 0;
  const bounty = v ? toNum(v.maxBounty, qd) : 0;

  const trigger = async () => {
    setMsg(null);
    if (!IS_LIVE) return;
    try {
      setBusy("Preparing…");
      await ensure();
      const vault = LAUNCH.addresses.buybackVault as Address;
      // Quote the burn exactly as the chain would run it right now, then allow 1% for the next block.
      setBusy("Quoting…");
      const sim = await pc!.simulateContract({ address: vault, abi: vaultAbi, functionName: "triggerBurn", args: [0n], account: address });
      const expected = sim.result as bigint;
      const minOut = (expected * (10_000n - SLIPPAGE_BPS)) / 10_000n;
      setBusy("Confirm in wallet…");
      const hash = await writeContractAsync({ address: vault, abi: vaultAbi, functionName: "triggerBurn", args: [minOut], chainId: ELYSIUM.id });
      setBusy("Burning…");
      await pc!.waitForTransactionReceipt({ hash });
      setMsg({ text: `Burned about ${amount(expected, td)} ${LAUNCH.brand.ticker}${bounty > 0 ? ` and earned the bounty` : ""}.`, tx: hash });
      await qc.invalidateQueries({ queryKey: ["stats"] });
    } catch (e) {
      setMsg({ text: explain(e) });
    } finally {
      setBusy(null);
    }
  };

  const mm = Math.floor(coolingFor / 60);
  const ss = coolingFor % 60;
  return (
    <Section id="burn" index="04" title="Buyback & burn engine" right={IS_LIVE ? <span className="num text-[11px] text-muted">{v?.burnCount ?? 0} burns</span> : null}>
      <div className="grid gap-5 lg:grid-cols-[1.1fr_1fr]">
        <div>
          <div className="flex items-baseline justify-between gap-3">
            <span className="label">In the vault</span>
            <span className="num text-[12px] text-muted">
              {v ? `threshold ${amount(threshold)} ${sym}` : ""}
            </span>
          </div>
          <div className="num mt-1 text-[30px] font-semibold text-cyan">
            {v ? amount(balance) : "—"} <span className="text-[15px] text-soft">{sym}</span>
            {v && s?.quote.usd ? <span className="ml-2 text-[13px] text-muted">{usd(balance * s.quote.usd)}</span> : null}
          </div>
          <div className="mt-3 h-3 w-full border border-line bg-panel-2">
            <div className={`h-full ${ready ? "bg-emerald" : "bg-cyan"}`} style={{ width: `${progress}%` }} />
          </div>
          <div className="num mt-1.5 flex justify-between text-[11px] text-muted">
            <span>{v ? `${progress.toFixed(0)}% to the next burn` : "starts at launch"}</span>
            <span>{!v ? "" : coolingFor > 0 ? `cooldown ${mm}:${String(ss).padStart(2, "0")}` : ready ? "ready" : "collecting"}</span>
          </div>

          <button onClick={() => void trigger()} disabled={!IS_LIVE || !ready || !!busy} className="btn btn-emerald mt-5 h-12 w-full text-[13px]">
            {busy ?? (!IS_LIVE ? "Opens at launch" : ready ? "Trigger burn" : coolingFor > 0 ? "Cooling down" : "Below threshold")}
          </button>
          <p className="mt-2.5 text-[12.5px] leading-relaxed text-muted">
            Anyone can run the next burn. The vault buys ${LAUNCH.brand.ticker} with the {sym} it holds and sends 100% to the dead address
            {v && v.bountyBps > 0 ? `; you earn ${(v.bountyBps / 100).toFixed(2)}% of the batch (about ${amount(bounty, 0, 5)} ${sym}) for sending it.` : "."}
            {!IS_LIVE ? ` Burns start once $${LAUNCH.brand.ticker} launches.` : ""}
          </p>
          {msg && (
            <p className="num mt-2 text-[12px] text-amber">
              {msg.text}{" "}
              {msg.tx && (
                <a href={explorerTx(msg.tx)} target="_blank" rel="noreferrer" className="text-cyan underline">
                  View tx ↗
                </a>
              )}
            </p>
          )}

          <div className="mt-5 grid grid-cols-3 gap-2 text-center">
            {[
              [`${sym} spent`, v ? `${amount(BigInt(v.totalQuoteSpent), qd)} ${sym}` : "—"],
              ["Tokens burned", v ? amount(BigInt(v.totalTokensBurned), td) : "—"],
              ["Bounties paid", v ? `${amount(BigInt(v.totalBounties), qd)} ${sym}` : "—"],
            ].map(([k, val]) => (
              <div key={k} className="border border-line bg-panel-2 px-2 py-2.5">
                <div className="label !text-[9.5px]">{k}</div>
                <div className="num mt-1 truncate text-[13.5px] font-semibold">{val}</div>
              </div>
            ))}
          </div>
        </div>

        <div className="min-w-0">
          <div className="label">Burn ledger</div>
          <div className="mt-2 overflow-x-auto border border-line">
            <table className="num w-full min-w-[460px] text-left text-[12px]">
              <thead className="bg-panel-2 text-muted">
                <tr>
                  <th className="px-3 py-2 font-medium">#</th>
                  <th className="px-3 py-2 font-medium">Tx</th>
                  <th className="px-3 py-2 text-right font-medium">{sym} spent</th>
                  <th className="px-3 py-2 text-right font-medium">Burned</th>
                  <th className="px-3 py-2 text-right font-medium">When</th>
                </tr>
              </thead>
              <tbody>
                {(s?.ledger ?? []).length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-3 py-6 text-center text-muted">
                      No burns yet.
                    </td>
                  </tr>
                )}
                {(s?.ledger ?? []).slice(0, 12).map((b) => (
                  <tr key={b.txHash} className="border-t border-line">
                    <td className="px-3 py-2 text-muted">{b.id}</td>
                    <td className="px-3 py-2">
                      {IS_LIVE ? (
                        <a href={explorerTx(b.txHash)} target="_blank" rel="noreferrer" className="text-cyan hover:underline">
                          {short(b.txHash)}
                        </a>
                      ) : (
                        <span className="text-dim">{short(b.txHash)}</span>
                      )}
                    </td>
                    <td className="px-3 py-2 text-right">{amount(BigInt(b.quoteSpent), qd)}</td>
                    <td className="px-3 py-2 text-right text-cyan">{amount(BigInt(b.tokensBurned), td)}</td>
                    <td className="px-3 py-2 text-right text-muted">{ago(b.timestamp)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {v?.address && (
            <p className="num mt-2 text-[11px] text-muted">
              Vault{" "}
              <a href={explorerAddress(v.address)} target="_blank" rel="noreferrer" className="text-cyan hover:underline">
                {short(v.address)}
              </a>{" "}
              · max {v.maxImpactBps / 100}% price impact per burn
            </p>
          )}
        </div>
      </div>
    </Section>
  );
}
