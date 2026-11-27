import "server-only";
import { encodeAbiParameters, formatUnits, keccak256, type Address, type Hex } from "viem";
import { DEAD, IS_LIVE, LAUNCH } from "@/config/launch";
import { burnEvent, erc20Abi, feedAbi, poolManagerAbi, roundEvent, vaultAbi } from "./abis";
import { publicClient } from "./chain";
import { prelaunchStats } from "./prelaunch";
import { logsInChunks } from "./logs";
import type { Stats } from "./types";

const POOLS_SLOT = 6n; // Uniswap v4 PoolManager: mapping(PoolId => Pool.State) _pools
const Q96 = 2 ** 96;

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

  // Pool price from slot0 (the low 160 bits of the pool's first storage slot).
  const slot = keccak256(encodeAbiParameters([{ type: "bytes32" }, { type: "uint256" }], [poolId as Hex, POOLS_SLOT]));
  const raw = await c.readContract({ address: pm, abi: poolManagerAbi, functionName: "extsload", args: [slot] }).catch(() => null);
  let priceQuote: number | null = null;
  if (raw) {
    const sqrt = Number(BigInt(raw) & ((1n << 160n) - 1n)) / Q96;
    const [d0, d1] = quoteIsCurrency0 ? [qd, td] : [td, qd];
    const p1per0 = sqrt * sqrt * 10 ** (d0 - d1); // currency1 per currency0
    priceQuote = quoteIsCurrency0 ? (p1per0 > 0 ? 1 / p1per0 : null) : p1per0;
  }
  const stockUsd = await quoteUsd();

  const [balance, threshold, readyAt, canBurn, batch, maxBounty] = status;
  const deadN = Number(formatUnits(dead, td));
  const supplyN = Number(formatUnits(supply, td));
  const tokenUsd = priceQuote != null && stockUsd.usd != null ? priceQuote * stockUsd.usd : null;

  // Dividends: the dev wallet's payout rounds in this stock; before the first round, estimated from the vault and the split.
  let dividendsTotal = await paidRounds(nativeQuote ? "0x0000000000000000000000000000000000000000" : quoteAddr);
  const estimated = dividendsTotal == null;
  if (dividendsTotal == null) {
    const received = spent + bounties + balance;
    dividendsTotal = (received * BigInt(LAUNCH.fees.split.holders)) / BigInt(LAUNCH.fees.split.buyback);
  }
  const divN = Number(formatUnits(dividendsTotal, qd));

  return {
    live: true,
    updatedAt: Date.now(),
    chain: { ok: block != null, block: block == null ? null : Number(block) },
    quote: { symbol: LAUNCH.quote.symbol, address: nativeQuote ? null : quoteAddr, decimals: qd, usd: stockUsd.usd, usdSource: stockUsd.source },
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
    dividends: { totalQuote: dividendsTotal.toString(), usd: stockUsd.usd == null ? null : divN * stockUsd.usd, estimated },
    volume24h: await volume24h(poolId as Hex, quoteIsCurrency0, qd, stockUsd.usd),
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

async function quoteUsd(): Promise<{ usd: number | null; source: "feed" | "reference" }> {
  const feed = LAUNCH.quote.usdFeed;
  if (feed) {
    try {
      const c = publicClient();
      const [d, round] = await Promise.all([
        c.readContract({ address: feed as Address, abi: feedAbi, functionName: "decimals" }),
        c.readContract({ address: feed as Address, abi: feedAbi, functionName: "latestRoundData" }),
      ]);
      const answer = Number(round[1]) / 10 ** Number(d);
      if (answer > 0) return { usd: answer, source: "feed" };
    } catch {
      // fall back to the reference price
    }
  }
  return { usd: LAUNCH.quote.referenceUsd || null, source: "reference" };
}

/** Trading volume in the token's pool over the last 24h, in stock units, from the PoolManager's Swap events. */
async function volume24h(poolId: Hex, quoteIsCurrency0: boolean, qd: number, stockUsd: number | null): Promise<Stats["volume24h"]> {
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
    const value = { quote: total.toString(), usd: stockUsd == null ? null : n * stockUsd, swaps: logs.length };
    volume = { at: Date.now(), value };
    return value;
  } catch {
    return volume?.value ?? null;
  }
}

/** Total paid to holders by the dev wallet through DiviBurnDisperse, in `asset`. Null when not configured. */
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
