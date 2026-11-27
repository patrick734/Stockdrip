"use client";

import { useQuery } from "@tanstack/react-query";
import { BaseError, ContractFunctionRevertedError, UserRejectedRequestError } from "viem";
import { useAccount, useConnect, useSwitchChain } from "wagmi";
import { ELYSIUM } from "@/config/launch";
import type { Stats, Tally } from "./types";

export function useStats() {
  return useQuery<Stats>({
    queryKey: ["stats"],
    queryFn: async () => {
      const r = await fetch("/api/stats", { cache: "no-store" });
      if (!r.ok) throw new Error("stats");
      return r.json();
    },
    refetchInterval: 15_000,
  });
}

export function useTally(address?: string) {
  return useQuery<Tally & { mine?: string | null }>({
    queryKey: ["tally", address ?? ""],
    queryFn: async () => {
      const r = await fetch(`/api/votes${address ? `?address=${address}` : ""}`, { cache: "no-store" });
      if (!r.ok) throw new Error("tally");
      return r.json();
    },
    refetchInterval: 30_000,
  });
}

/** Connected, and on Elysium: connects or switches (adding the network to the wallet if needed) first. */
export function useReadyWallet() {
  const { address, isConnected, chainId } = useAccount();
  const { connectAsync, connectors } = useConnect();
  const { switchChainAsync } = useSwitchChain();
  const onElysium = chainId === ELYSIUM.id;
  const ensure = async () => {
    if (!isConnected) {
      const c = connectors[0];
      if (!c) throw new Error("No browser wallet found. Install MetaMask, Rabby or OKX Wallet.");
      await connectAsync({ connector: c, chainId: ELYSIUM.id });
    }
    if (chainId !== ELYSIUM.id) await switchChainAsync({ chainId: ELYSIUM.id });
  };
  return { address, isConnected, onElysium, ensure };
}

const FRIENDLY: Record<string, string> = {
  BelowThreshold: "Not enough stock in the vault yet. It burns once the threshold is reached.",
  CoolingDown: "The last burn was too recent. Try again when the cooldown ends.",
  Slippage: "The price moved before your transaction. Try again for a fresh quote.",
  NothingBought: "The pool price is at the vault's impact limit right now. Try again shortly.",
  Overpaid: "The pool asked for more than the batch. Nothing was spent.",
};

/** Turns wallet and contract errors into a sentence a holder can act on. */
export function explain(e: unknown): string {
  if (e instanceof BaseError) {
    if (e.walk((x) => x instanceof UserRejectedRequestError)) return "You cancelled it in your wallet.";
    const revert = e.walk((x) => x instanceof ContractFunctionRevertedError) as ContractFunctionRevertedError | null;
    const name = revert?.data?.errorName;
    if (name && FRIENDLY[name]) return FRIENDLY[name];
    if (/insufficient funds/i.test(e.message)) return "Not enough HYPE in your wallet for gas.";
    return e.shortMessage || e.message;
  }
  return e instanceof Error ? e.message : "Something went wrong.";
}
