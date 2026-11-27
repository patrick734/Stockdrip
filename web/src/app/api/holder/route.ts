import { NextResponse } from "next/server";
import { getAddress, isAddress, type Address } from "viem";
import { IS_LIVE, LAUNCH } from "@/config/launch";
import { paidEvent, vaultAbi } from "@/lib/abis";
import { publicClient } from "@/lib/chain";
import { logsInChunks } from "@/lib/logs";
import type { HolderDividends } from "@/lib/types";

export const dynamic = "force-dynamic";

const cache = new Map<string, { at: number; value: HolderDividends }>();

/** A holder's dividends from the dev wallet's payout rounds: lifetime total and the latest payouts. */
export async function GET(req: Request) {
  const who = new URL(req.url).searchParams.get("address");
  if (!who || !isAddress(who)) return NextResponse.json({ error: "Bad address." }, { status: 400 });
  const d = LAUNCH.dividends;
  if (!IS_LIVE || !d.disperse || !d.devWallet) return NextResponse.json({ asset: "", lifetime: "0", payouts: [] } satisfies HolderDividends);

  const address = getAddress(who);
  const hit = cache.get(address);
  if (hit && Date.now() - hit.at < 30_000) return NextResponse.json(hit.value);
  try {
    const c = publicClient();
    const asset = (await c.readContract({ address: LAUNCH.addresses.buybackVault as Address, abi: vaultAbi, functionName: "quote" })) as Address;
    const latest = await c.getBlockNumber();
    const logs = await logsInChunks(BigInt(d.disperseDeployBlock || 0), latest, (a, b) =>
      c.getLogs({ address: d.disperse as Address, event: paidEvent, args: { operator: d.devWallet as Address, to: address }, fromBlock: a, toBlock: b }),
    );
    const mine = logs.filter((l) => l.args.asset?.toLowerCase() === asset.toLowerCase());
    const lifetime = mine.reduce((s, l) => s + (l.args.amount ?? 0n), 0n);
    const recent = mine.slice(-10).reverse();
    const times = await Promise.all(recent.map((l) => c.getBlock({ blockNumber: l.blockNumber! }).then((b) => Number(b.timestamp)).catch(() => 0)));
    const value: HolderDividends = {
      asset,
      lifetime: lifetime.toString(),
      payouts: recent.map((l, i) => ({ round: String(l.args.round), amount: String(l.args.amount), txHash: l.transactionHash!, timestamp: times[i] })),
    };
    cache.set(address, { at: Date.now(), value });
    return NextResponse.json(value);
  } catch (e) {
    console.error("holder", e);
    return NextResponse.json({ error: "Couldn't read payouts right now." }, { status: 502 });
  }
}
