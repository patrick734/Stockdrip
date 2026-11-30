import "server-only";
import { formatUnits, parseUnits, type Address, type Hex } from "viem";
import { DEAD, IS_LIVE, LAUNCH } from "@/config/launch";
import { burnEvent, erc20Abi, feedAbi, poolManagerAbi, roundEvent, vaultAbi } from "./abis";
import { publicClient } from "./chain";
import { prelaunchStats } from "./prelaunch";
import { logsInChunks } from "./logs";
import { payoutPoolId, price1per0, slot0Slot } from "./pool";
import type { Stats } from "./types";

type Cache<T> = { at: number; value: T } | null;
let core: Cache<Stats> = null;
let volume: Cache<Stats["volume24h"]> = null;
let ledger: Cache<Stats["ledger"]> = null;
let rounds: Cache<bigint | null> = null;

/** Dashboard stats: empty before launch, live Elysium reads after (cached: core 20s, ledger 60s, volume 5m). */
export async function getStats(): Promise<Stats> {
  if (!IS_LIVE) return prelaunchStats();
  if (core && Date.now() - core.at < 20_000) return core.value;
  const value = await readLive();
  core = { at: Date.now(), value };
  return value;
}

async function readLive(): Promise<Stats> {
  const c = publicClient();
  const token = LAUNCH.addresses.token as Address;
  const vault = LAUNCH.addresses.buybackVault as Address;
  const pm = LAUNCH.addresses.poolManager;
  const v = { address: vault, abi: vaultAbi } as const;

  const block = await c.getBlockNumber().catch(() => null);
  const [quoteAddr, quoteIsCurrency0, poolId, status, spent, burned, bounties, count, last, bountyBps, bountyCap, cooldown, impact] = await c.multicall({
    allowFailure: false,
    contracts: [
      { ...v, functionName: "quote" },
      { ...v, functionName: "quoteIsCurrency0" },
      { ...v, functionName: "poolId" },
      { ...v, functionName: "status" },
      { ...v, functionName: "totalQuoteSpent" },
      { ...v, functionName: "totalTokensBurned" },
      { ...v, functionName: "totalBounties" },
      { ...v, functionName: "burnCount" },
      { ...v, functionName: "lastBurnAt" },
      { ...v, functionName: "bountyBps" },
      { ...v, functionName: "bountyCap" },
      { ...v, functionName: "cooldown" },
      { ...v, functionName: "maxImpactBps" },
    ],
  });
  const nativeQuote = quoteAddr === "0x0000000000000000000000000000000000000000";
  const [decimals, symbol, supply, dead, inPool, quoteDecimals] = await c.multicall({
    allowFailure: false,
    contracts: [
      { address: token, abi: erc20Abi, functionName: "decimals" },
      { address: token, abi: erc20Abi, functionName: "symbol" },
      { address: token, abi: erc20Abi, functionName: "totalSupply" },
      { address: token, abi: erc20Abi, functionName: "balanceOf", args: [DEAD] },
      { address: token, abi: erc20Abi, functionName: "balanceOf", args: [pm] },
      nativeQuote ? { address: token, abi: erc20Abi, functionName: "decimals" } : { address: quoteAddr, abi: erc20Abi, functionName: "decimals" },
    ],
  });
  const qd = nativeQuote ? 18 : Number(quoteDecimals);
  const td = Number(decimals);

  // Token price in HYPE from the token pool's slot0, and the payout stock's price in HYPE from the swap pool's.
  const pay = LAUNCH.payout;
  const [raw, payRaw] = await Promise.all([
    c.readContract({ address: pm, abi: poolManagerAbi, functionName: "extsload", args: [slot0Slot(poolId as Hex)] }).catch(() => null),
    c.readContract({ address: pm, abi: poolManagerAbi, functionName: "extsload", args: [slot0Slot(payoutPoolId(pay.address, pay.pool))] }).catch(() => null),
  ]);
  let priceQuote: number | null = null;
  if (raw) {
    const p1per0 = quoteIsCurrency0 ? price1per0(raw, qd, td) : price1per0(raw, td, qd);
    priceQuote = p1per0 == null ? null : quoteIsCurrency0 ? 1 / p1per0 : p1per0;
  }
  const perQuote = payRaw ? price1per0(payRaw, 18, pay.decimals) : null; // stock per HYPE
  const hypeUsd = await quoteUsd();
  const payUsd = await payoutUsd(perQuote, hypeUsd.usd);

  const [balance, threshold, readyAt, canBurn, batch, maxBounty] = status;
  const deadN = Number(formatUnits(dead, td));
  const supplyN = Number(formatUnits(supply, td));
  const tokenUsd = priceQuote != null && hypeUsd.usd != null ? priceQuote * hypeUsd.usd : null;

  // Dividends: the dev wallet's payout rounds in the payout stock. Before the first round, estimated from what the
  // vault received and the split, valued at the swap pool's price.
  let dividendsTotal = await paidRounds(pay.address);
  const estimated = dividendsTotal == null;
  if (dividendsTotal == null) {
    const received = spent + bounties + balance; // HYPE
    const holdersHype = (received * BigInt(LAUNCH.fees.split.holders)) / BigInt(LAUNCH.fees.split.buyback);
    dividendsTotal = perQuote == null ? 0n : parseUnits((Number(formatUnits(holdersHype, qd)) * perQuote).toFixed(pay.decimals > 12 ? 12 : pay.decimals), pay.decimals);
  }
  const divN = Number(formatUnits(dividendsTotal, pay.decimals));

  return {
    live: true,
    updatedAt: Date.now(),
    chain: { ok: block != null, block: block == null ? null : Number(block) },
    quote: { symbol: LAUNCH.quote.symbol, address: nativeQuote ? null : quoteAddr, decimals: qd, usd: hypeUsd.usd, usdSource: hypeUsd.source },
    payout: { symbol: pay.symbol, address: pay.address, decimals: pay.decimals, perQuote, usd: payUsd.usd, usdSource: payUsd.source },
    token: {
      address: token,
      symbol,
      decimals: td,
      totalSupply: supply.toString(),
      deadBalance: dead.toString(),
      poolBalance: inPool.toString(),
      priceQuote,
      priceUsd: tokenUsd,
    },
    burned: { tokens: dead.toString(), pct: supplyN > 0 ? (deadN / supplyN) * 100 : 0, usd: tokenUsd == null ? null : deadN * tokenUsd },
    dividends: { total: dividendsTotal.toString(), usd: payUsd.usd == null ? null : divN * payUsd.usd, estimated },
    volume24h: await volume24h(poolId as Hex, quoteIsCurrency0, qd, hypeUsd.usd),
    vault: {
      address: vault,
      balance: balance.toString(),
      threshold: threshold.toString(),
      readyAt: Number(readyAt),
      canBurn,
      batch: batch.toString(),
      maxBounty: maxBounty.toString(),
      bountyBps: Number(bountyBps),
      bountyCap: bountyCap.toString(),
      cooldown: Number(cooldown),
      maxImpactBps: Number(impact),
      totalQuoteSpent: spent.toString(),
      totalTokensBurned: burned.toString(),
      totalBounties: bounties.toString(),
      burnCount: Number(count),
      lastBurnAt: Number(last),
      poolId: poolId as string,
    },
    ledger: await burnLedger(vault),
  };
}

async function readFeed(feed: string): Promise<number | null> {
  if (!feed) return null;
  try {
    const c = publicClient();
    const [d, round] = await Promise.all([
      c.readContract({ address: feed as Address, abi: feedAbi, functionName: "decimals" }),
      c.readContract({ address: feed as Address, abi: feedAbi, functionName: "latestRoundData" }),
    ]);
    const answer = Number(round[1]) / 10 ** Number(d);
    return answer > 0 ? answer : null;
  } catch {
    return null;
  }
}

/** HYPE in USD: the feed when set, else the reference price. */
async function quoteUsd(): Promise<{ usd: number | null; source: "feed" | "reference" }> {
  const fed = await readFeed(LAUNCH.quote.usdFeed);
  if (fed != null) return { usd: fed, source: "feed" };
  return { usd: LAUNCH.quote.referenceUsd || null, source: "reference" };
}

/** The payout stock in USD: its own feed when set, else its HYPE price in the swap pool times HYPE in USD. */
async function payoutUsd(perQuote: number | null, hypeUsd: number | null): Promise<{ usd: number | null; source: "feed" | "pool" | null }> {
  const fed = await readFeed(LAUNCH.payout.usdFeed);
  if (fed != null) return { usd: fed, source: "feed" };
  if (perQuote && hypeUsd != null) return { usd: hypeUsd / perQuote, source: "pool" };
  return { usd: null, source: null };
}

/** Trading volume in the token's pool over the last 24h, in HYPE, from the PoolManager's Swap events. */
async function volume24h(poolId: Hex, quoteIsCurrency0: boolean, qd: number, hypeUsd: number | null): Promise<Stats["volume24h"]> {
  if (volume && Date.now() - volume.at < 300_000) return volume.value;
  try {
    const c = publicClient();
    const latest = await c.getBlock();
    const probe = await c.getBlock({ blockNumber: latest.number > 2000n ? latest.number - 2000n : 0n });
    const secPerBlock = Math.max(0.05, Number(latest.timestamp - probe.timestamp) / Number(latest.number - probe.number || 1n));
    const from = latest.number - BigInt(Math.ceil(86_400 / secPerBlock));
    const logs = await logsInChunks(from > 0n ? from : 0n, latest.number, (a, b) =>
      c.getLogs({ address: LAUNCH.addresses.poolManager, event: poolManagerAbi[1], args: { id: poolId }, fromBlock: a, toBlock: b }),
    );
    let total = 0n;
    for (const l of logs) {
      const q = quoteIsCurrency0 ? l.args.amount0! : l.args.amount1!;
      total += q < 0n ? -q : q;
    }
    const n = Number(formatUnits(total, qd));
    const value = { quote: total.toString(), usd: hypeUsd == null ? null : n * hypeUsd, swaps: logs.length };
    volume = { at: Date.now(), value };
    return value;
  } catch {
    return volume?.value ?? null;
  }
}

/** Total paid to holders by the dev wallet through StockdripDisperse, in `asset`. Null when not configured. */
async function paidRounds(asset: Address): Promise<bigint | null> {
  const d = LAUNCH.dividends;
  if (!d.disperse || !d.devWallet) return null;
  if (rounds && Date.now() - rounds.at < 60_000) return rounds.value;
  try {
    const c = publicClient();
    const latest = await c.getBlockNumber();
    const logs = await logsInChunks(BigInt(d.disperseDeployBlock || 0), latest, (a, b) =>
      c.getLogs({ address: d.disperse as Address, event: roundEvent, args: { operator: d.devWallet as Address, asset }, fromBlock: a, toBlock: b }),
    );
    const value = logs.reduce((sum, l) => sum + (l.args.total ?? 0n), 0n);
    rounds = { at: Date.now(), value };
    return value;
  } catch {
    return rounds?.value ?? null;
  }
}

async function burnLedger(vault: Address): Promise<Stats["ledger"]> {
  if (ledger && Date.now() - ledger.at < 60_000) return ledger.value;
  try {
    const c = publicClient();
    const latest = await c.getBlockNumber();
    const logs = await logsInChunks(BigInt(LAUNCH.addresses.vaultDeployBlock || 0), latest, (a, b) =>
      c.getLogs({ address: vault, event: burnEvent, fromBlock: a, toBlock: b }),
    );
    const value = logs
      .map((l) => ({
        id: Number(l.args.id),
        txHash: l.transactionHash!,
        caller: l.args.caller!,
        quoteSpent: l.args.quoteSpent!.toString(),
        tokensBurned: l.args.tokensBurned!.toString(),
        bounty: l.args.bounty!.toString(),
        timestamp: Number(l.args.timestamp),
      }))
      .sort((a, b) => b.id - a.id)
      .slice(0, 50);
    ledger = { at: Date.now(), value };
    return value;
  } catch {
    return ledger?.value ?? [];
  }
}
