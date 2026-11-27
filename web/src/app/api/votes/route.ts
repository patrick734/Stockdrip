import { NextResponse } from "next/server";
import { formatUnits, getAddress, isAddress, isHex, verifyMessage, type Address, type Hex } from "viem";
import { IS_LIVE, LAUNCH } from "@/config/launch";
import { erc20Abi } from "@/lib/abis";
import { publicClient } from "@/lib/chain";
import { voteMessage } from "@/lib/vote-message";
import { listVotes, saveVote } from "@/lib/votes-store.server";
import type { Tally } from "@/lib/types";

export const dynamic = "force-dynamic";

const FRESH_MS = 10 * 60 * 1000;

async function tally(): Promise<Tally> {
  const votes = await listVotes(LAUNCH.vote.round);
  return {
    round: LAUNCH.vote.round,
    question: LAUNCH.vote.question,
    live: IS_LIVE,
    totalVoters: votes.length,
    options: LAUNCH.stocks.map((s) => {
      const mine = votes.filter((v) => v.choice === s.symbol);
      return { symbol: s.symbol, name: s.name, votes: mine.length, weight: mine.reduce((a, v) => a + v.weight, 0) };
    }),
  };
}

/** The tally; with ?address=0x… it also says what that wallet voted. */
export async function GET(req: Request) {
  const t = await tally();
  const who = new URL(req.url).searchParams.get("address");
  let mine: string | null = null;
  if (who && isAddress(who)) mine = (await listVotes(LAUNCH.vote.round)).find((v) => v.address === who.toLowerCase())?.choice ?? null;
  return NextResponse.json({ ...t, mine }, { headers: { "cache-control": "no-store" } });
}

/**
 * Cast or change a vote. The body carries the address, the choice, when it was signed and the EIP-191 signature of
 * voteMessage(...). Live, the signature is checked on Elysium (so smart-contract wallets work too) and the vote is
 * weighted by the voter's token balance; before launch every signed vote counts as 1.
 */
export async function POST(req: Request) {
  const b = (await req.json().catch(() => null)) as { address?: string; choice?: string; issued?: string; signature?: string } | null;
  if (!b?.address || !isAddress(b.address) || !b.choice || !b.issued || !b.signature || !isHex(b.signature)) {
    return NextResponse.json({ error: "Bad vote." }, { status: 400 });
  }
  if (!LAUNCH.stocks.some((s) => s.symbol === b.choice)) return NextResponse.json({ error: "Unknown choice." }, { status: 400 });
  const issued = Date.parse(b.issued);
  if (!Number.isFinite(issued) || Math.abs(Date.now() - issued) > FRESH_MS) {
    return NextResponse.json({ error: "That signature expired. Sign again." }, { status: 400 });
  }
  const address = getAddress(b.address) as Address;
  const message = voteMessage({ round: LAUNCH.vote.round, choice: b.choice, address, issued: b.issued });

  let ok = false;
  try {
    ok = IS_LIVE
      ? await publicClient().verifyMessage({ address, message, signature: b.signature as Hex })
      : await verifyMessage({ address, message, signature: b.signature as Hex });
  } catch {
    ok = false;
  }
  if (!ok) return NextResponse.json({ error: "The signature doesn't match that wallet." }, { status: 401 });

  let weight = 1;
  if (IS_LIVE) {
    const c = publicClient();
    const token = LAUNCH.addresses.token as Address;
    const [bal, dec] = await Promise.all([
      c.readContract({ address: token, abi: erc20Abi, functionName: "balanceOf", args: [address] }),
      c.readContract({ address: token, abi: erc20Abi, functionName: "decimals" }),
    ]);
    weight = Number(formatUnits(bal, dec));
    if (weight < LAUNCH.vote.minTokens) {
      return NextResponse.json({ error: `Hold at least ${LAUNCH.vote.minTokens} ${LAUNCH.brand.ticker} to vote.` }, { status: 403 });
    }
  }

  await saveVote(LAUNCH.vote.round, { address: address.toLowerCase(), choice: b.choice, weight, signature: b.signature, issued: b.issued, at: Date.now() });
  return NextResponse.json({ ...(await tally()), mine: b.choice });
}
