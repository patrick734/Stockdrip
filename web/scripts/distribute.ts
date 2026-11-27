/**
 * Stockdrip payout round. Run it after claiming the creator fees on Montra into the dev wallet:
 *
 *   npm run distribute                  uses the dev wallet's whole stock balance
 *   npm run distribute -- --amount 2.5  uses 2.5 stock units
 *   npm run distribute -- --dry-run     shows the plan only (no key needed; uses dividends.devWallet)
 *   npm run distribute -- --resume 1764201234   finishes a round that stopped part-way
 *
 * It splits the amount by the config (50% holders / 30% buyback / 20% creator):
 *   1. snapshots holders from the token's Transfer history, re-reading every balance on-chain,
 *   2. pays the holders' share pro rata through StockdripDisperse, in batches (each payment logged on-chain),
 *   3. sends the buyback share to the BuybackAndBurnVault and triggers the burn (fresh quote, 1% slippage),
 *   4. keeps the creator share, or forwards it to dividends.creatorWallet.
 * Nothing is sent until you type YES. Progress is saved to payouts/<round>.json, so a round that stops can be resumed.
 *
 * The dev wallet's private key comes from DEV_PRIVATE_KEY or a hidden prompt. It's never written anywhere.
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import readline from "node:readline";
import { createWalletClient, formatUnits, getAddress, http, parseUnits, type Address, type Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { DEAD, ELYSIUM, LAUNCH } from "../src/config/launch";
import { disperseAbi, erc20Abi, erc20WriteAbi, transferEvent, vaultAbi } from "../src/lib/abis";
import { elysium, explorerTx, publicClient } from "../src/lib/chain";
import { logsInChunks } from "../src/lib/logs";

const ZERO = "0x0000000000000000000000000000000000000000";
const SLIPPAGE_BPS = 100n;

type Report = {
  round: number;
  createdAt: string;
  asset: string;
  symbol: string;
  decimals: number;
  amount: string;
  holders: { total: string; recipients: { address: string; amount: string; paid: boolean }[]; txs: string[] };
  buyback: { amount: string; deposited?: string; burned?: string; note?: string };
  creator: { amount: string; to: string; tx?: string; note?: string };
};

// ------------------------------------------------------------------ small helpers

const args = process.argv.slice(2);
const flag = (name: string) => args.includes(`--${name}`);
const opt = (name: string) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};
const lower = (a: string) => a.toLowerCase();
const line = (s = "") => console.log(s);
const fail = (msg: string): never => {
  console.error(`\n✖ ${msg}`);
  process.exit(1);
};

function ask(q: string, hidden = false): Promise<string> {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
  if (hidden) {
    // Don't echo what's typed (a private key).
    const r = rl as unknown as { _writeToOutput: (s: string) => void; output: NodeJS.WriteStream };
    r._writeToOutput = (s: string) => {
      if (s.includes(q)) r.output.write(q);
    };
  }
  return new Promise((resolve) =>
    rl.question(q, (a) => {
      rl.close();
      if (hidden) process.stdout.write("\n");
      resolve(a.trim());
    }),
  );
}

const reportPath = (round: number) => path.join(process.cwd(), "payouts", `${round}.json`);
async function save(r: Report) {
  await mkdir(path.dirname(reportPath(r.round)), { recursive: true });
  await writeFile(reportPath(r.round), JSON.stringify(r, null, 2));
}

// ------------------------------------------------------------------ main

/** Local testing only: STOCKDRIP_LOCAL_CONFIG=file.json overrides addresses/dividends (see contracts/script/local). */
async function localOverrides() {
  const file = process.env.STOCKDRIP_LOCAL_CONFIG;
  if (!file) return;
  const o = JSON.parse(await readFile(file, "utf8")) as { addresses?: object; dividends?: object };
  Object.assign(LAUNCH.addresses as object, o.addresses ?? {});
  Object.assign(LAUNCH.dividends as object, o.dividends ?? {});
  line(`(local test config from ${file})`);
}

async function main() {
  await localOverrides();
  const d = LAUNCH.dividends;
  const token = LAUNCH.addresses.token as Address;
  const vault = LAUNCH.addresses.buybackVault as Address;
  if (!token || !vault) fail("Set addresses.token and addresses.buybackVault in src/config/launch.ts first.");
  if (!d.disperse) fail("Set dividends.disperse (StockdripDisperse) in src/config/launch.ts first.");
  const dryRun = flag("dry-run");
  const c = publicClient();

  const chainId = await c.getChainId().catch(() => fail(`Can't reach Elysium at ${ELYSIUM.rpc}.`));
  if (chainId !== ELYSIUM.id) fail(`The RPC is on chain ${chainId}, not Elysium (${ELYSIUM.id}).`);

  // Who's paying.
  let account: ReturnType<typeof privateKeyToAccount> | null = null;
  let dev: Address;
  if (dryRun) {
    dev = (d.devWallet || fail("Dry run: set dividends.devWallet so the plan can use its balance.")) as Address;
  } else {
    let key = process.env.DEV_PRIVATE_KEY?.trim() || (await ask("Dev wallet private key (hidden): ", true));
    if (!key.startsWith("0x")) key = `0x${key}`;
    if (!/^0x[0-9a-fA-F]{64}$/.test(key)) fail("That isn't a private key (64 hex characters).");
    account = privateKeyToAccount(key as Hex);
    dev = account.address;
    if (d.devWallet && lower(d.devWallet) !== lower(dev)) fail(`That key is for ${dev}, but dividends.devWallet is ${d.devWallet}. The site only counts the configured wallet's payouts.`);
  }
  const wallet = account ? createWalletClient({ account, chain: elysium, transport: http(process.env.ELYSIUM_RPC_URL || ELYSIUM.rpc) }) : null;

  // What's being paid out.
  const quote = (await c.readContract({ address: vault, abi: vaultAbi, functionName: "quote" })) as Address;
  const native = quote === ZERO;
  const [qd, symbol, td, tokenSymbol] = await Promise.all([
    native ? 18 : c.readContract({ address: quote, abi: erc20Abi, functionName: "decimals" }).then(Number),
    native ? "HYPE" : c.readContract({ address: quote, abi: erc20Abi, functionName: "symbol" }),
    c.readContract({ address: token, abi: erc20Abi, functionName: "decimals" }).then(Number),
    c.readContract({ address: token, abi: erc20Abi, functionName: "symbol" }),
  ]);
  const stockBalance = native ? await c.getBalance({ address: dev }) : await c.readContract({ address: quote, abi: erc20Abi, functionName: "balanceOf", args: [dev] });
  const hype = await c.getBalance({ address: dev });
  const fmtQ = (v: bigint) => `${formatUnits(v, qd)} ${symbol}`;

  // Resume an earlier round, or plan a new one.
  let report: Report;
  const resume = opt("resume");
  if (resume) {
    report = JSON.parse(await readFile(reportPath(Number(resume)), "utf8").catch(() => fail(`No saved round ${resume} in payouts/.`))) as Report;
    line(`Resuming round ${report.round} (${fmtQ(BigInt(report.amount))}).`);
  } else {
    const amountArg = opt("amount");
    const amount = amountArg ? parseUnits(amountArg, qd) : native ? stockBalance - parseUnits("0.05", 18) : stockBalance;
    if (amount <= 0n) fail(`The dev wallet has no ${symbol} to pay out. Claim the creator fees on Montra first.`);
    if (amount > stockBalance) fail(`The dev wallet holds ${fmtQ(stockBalance)}, less than ${fmtQ(amount)}.`);
    const { holders: hPct, buyback: bPct } = LAUNCH.fees.split;
    const holdersAmount = (amount * BigInt(hPct)) / 100n;
    const buybackAmount = (amount * BigInt(bPct)) / 100n;
    const creatorAmount = amount - holdersAmount - buybackAmount;

    // Holder snapshot: everyone who ever received the token, then each balance read at one block.
    line(`Reading ${tokenSymbol} holders from block ${d.tokenDeployBlock}…`);
    const at = await c.getBlockNumber();
    const transfers = await logsInChunks(BigInt(d.tokenDeployBlock || 0), at, (a, b) => c.getLogs({ address: token, event: transferEvent, fromBlock: a, toBlock: b }));
    const excluded = new Set(
      [DEAD, ZERO, LAUNCH.addresses.poolManager, vault, d.disperse, dev, d.creatorWallet, LAUNCH.addresses.teamLock, ...d.exclude].filter(Boolean).map((a) => lower(a as string)),
    );
    const candidates = [...new Set(transfers.map((l) => lower(l.args.to as string)))].filter((a) => !excluded.has(a)) as Address[];
    const balances: bigint[] = [];
    for (let i = 0; i < candidates.length; i += 400) {
      const chunk = candidates.slice(i, i + 400);
      const res = await c.multicall({ allowFailure: false, blockNumber: at, contracts: chunk.map((a) => ({ address: token, abi: erc20Abi, functionName: "balanceOf" as const, args: [a] as const })) });
      balances.push(...(res as bigint[]));
    }
    const minTokens = parseUnits(String(d.minHolderTokens), td);
    const eligible = candidates.map((a, i) => ({ address: a, balance: balances[i] })).filter((h) => h.balance >= minTokens);
    const totalEligible = eligible.reduce((s, h) => s + h.balance, 0n);
    if (totalEligible === 0n) fail("No holders qualify (check dividends.minHolderTokens and tokenDeployBlock).");
    const minPayout = parseUnits(String(d.minPayout), qd);
    const recipients = eligible
      .map((h) => ({ address: getAddress(h.address), amount: (holdersAmount * h.balance) / totalEligible }))
      .filter((r) => r.amount >= minPayout)
      .sort((a, b) => (b.amount > a.amount ? 1 : -1));
    const holdersTotal = recipients.reduce((s, r) => s + r.amount, 0n);

    report = {
      round: Math.floor(Date.now() / 1000),
      createdAt: new Date().toISOString(),
      asset: quote,
      symbol,
      decimals: qd,
      amount: amount.toString(),
      holders: { total: holdersTotal.toString(), recipients: recipients.map((r) => ({ address: r.address, amount: r.amount.toString(), paid: false })), txs: [] },
      buyback: { amount: buybackAmount.toString() },
      creator: { amount: creatorAmount.toString(), to: d.creatorWallet || dev },
    };
    line(`Snapshot at block ${at}: ${eligible.length} holders qualify, ${recipients.length} get a payout (${candidates.length - eligible.length} below ${d.minHolderTokens} ${tokenSymbol}).`);
  }

  // The plan.
  const pending = report.holders.recipients.filter((r) => !r.paid);
  const batches = Math.ceil(pending.length / d.batchSize);
  line();
  line(`══ Stockdrip payout round ${report.round} ══`);
  line(`Dev wallet       ${dev}   (${formatUnits(hype, 18)} HYPE for gas)`);
  line(`Paying out       ${fmtQ(BigInt(report.amount))}  of ${fmtQ(stockBalance)} held`);
  line(`Holders ${LAUNCH.fees.split.holders}%      ${fmtQ(BigInt(report.holders.total))} to ${report.holders.recipients.length} holders, ${pending.length} still to pay, in ${batches} transaction${batches === 1 ? "" : "s"}`);
  for (const r of pending.slice(0, 5)) line(`                   ${r.address}  ${fmtQ(BigInt(r.amount))}`);
  if (pending.length > 5) line(`                   … and ${pending.length - 5} more`);
  line(`Buyback ${LAUNCH.fees.split.buyback}%      ${fmtQ(BigInt(report.buyback.amount))} → vault ${vault}, then burn${report.buyback.burned ? " (done)" : ""}`);
  line(`Creator ${LAUNCH.fees.split.creator}%      ${fmtQ(BigInt(report.creator.amount))} → ${lower(report.creator.to) === lower(dev) ? "stays in the dev wallet" : report.creator.to}`);
  line();
  if (hype === 0n) fail("The dev wallet has no HYPE for gas.");
  if (dryRun) {
    line("Dry run: nothing sent.");
    return;
  }
  await save(report);
  if (!flag("yes") && (await ask("Type YES to send: ")) !== "YES") fail("Cancelled. Nothing was sent.");

  const w = wallet!;
  const wait = async (hash: Hex, what: string) => {
    const r = await c.waitForTransactionReceipt({ hash });
    if (r.status !== "success") fail(`${what} failed on-chain: ${explorerTx(hash)}`);
    line(`  ✓ ${what}  ${explorerTx(hash)}`);
  };

  // 1. Holders.
  if (pending.length) {
    const need = pending.reduce((s, r) => s + BigInt(r.amount), 0n);
    if (!native) {
      const allowance = await c.readContract({ address: quote, abi: erc20WriteAbi, functionName: "allowance", args: [dev, d.disperse as Address] });
      if (allowance < need) await wait(await w.writeContract({ address: quote, abi: erc20WriteAbi, functionName: "approve", args: [d.disperse as Address, need] }), `Approved ${fmtQ(need)} for payouts`);
    }
    for (let i = 0; i < pending.length; i += d.batchSize) {
      const batch = pending.slice(i, i + d.batchSize);
      const to = batch.map((r) => r.address as Address);
      const amounts = batch.map((r) => BigInt(r.amount));
      const sum = amounts.reduce((s, a) => s + a, 0n);
      const hash = native
        ? await w.writeContract({ address: d.disperse as Address, abi: disperseAbi, functionName: "disperseNative", args: [to, amounts, BigInt(report.round)], value: sum })
        : await w.writeContract({ address: d.disperse as Address, abi: disperseAbi, functionName: "disperse", args: [quote, to, amounts, BigInt(report.round)] });
      await wait(hash, `Paid ${batch.length} holder${batch.length === 1 ? "" : "s"} ${fmtQ(sum)} (batch ${i / d.batchSize + 1}/${batches})`);
      for (const r of batch) r.paid = true;
      report.holders.txs.push(hash);
      await save(report);
    }
  }

  // 2. Buyback: deposit into the vault, then burn if the vault is ready.
  if (!report.buyback.deposited && BigInt(report.buyback.amount) > 0n) {
    const amt = BigInt(report.buyback.amount);
    const hash = native
      ? await w.sendTransaction({ to: vault, value: amt })
      : await w.writeContract({ address: quote, abi: erc20WriteAbi, functionName: "transfer", args: [vault, amt] });
    await wait(hash, `Sent ${fmtQ(amt)} to the buyback vault`);
    report.buyback.deposited = hash;
    await save(report);
  }
  if (report.buyback.deposited && !report.buyback.burned) {
    const [, threshold, readyAt, canBurn] = (await c.readContract({ address: vault, abi: vaultAbi, functionName: "status" })) as readonly [bigint, bigint, bigint, boolean, bigint, bigint];
    if (!canBurn) {
      const now = BigInt(Math.floor(Date.now() / 1000));
      report.buyback.note = readyAt > now ? `Vault cooling down until ${new Date(Number(readyAt) * 1000).toISOString()}; anyone can trigger the burn on the site after that.` : `Vault is below its ${fmtQ(threshold)} threshold; it burns once more arrives.`;
      line(`  • ${report.buyback.note}`);
    } else {
      const sim = await c.simulateContract({ address: vault, abi: vaultAbi, functionName: "triggerBurn", args: [0n], account: dev });
      const expected = sim.result as bigint;
      const minOut = (expected * (10_000n - SLIPPAGE_BPS)) / 10_000n;
      const hash = await w.writeContract({ address: vault, abi: vaultAbi, functionName: "triggerBurn", args: [minOut] });
      await wait(hash, `Burned about ${formatUnits(expected, td)} ${tokenSymbol}`);
      report.buyback.burned = hash;
    }
    await save(report);
  }

  // 3. Creator share.
  const creatorAmt = BigInt(report.creator.amount);
  if (!report.creator.tx && lower(report.creator.to) !== lower(dev) && creatorAmt > 0n) {
    const hash = native
      ? await w.sendTransaction({ to: report.creator.to as Address, value: creatorAmt })
      : await w.writeContract({ address: quote, abi: erc20WriteAbi, functionName: "transfer", args: [report.creator.to as Address, creatorAmt] });
    await wait(hash, `Sent ${fmtQ(creatorAmt)} to the creator wallet`);
    report.creator.tx = hash;
    await save(report);
  } else if (lower(report.creator.to) === lower(dev)) {
    report.creator.note = "Kept in the dev wallet.";
  }
  await save(report);

  line();
  line(`Round ${report.round} done. Report: payouts/${report.round}.json`);
}

main().catch((e) => (process.env.DEBUG && console.error(e), fail(e instanceof Error ? (e as { shortMessage?: string }).shortMessage || e.message : String(e))));
