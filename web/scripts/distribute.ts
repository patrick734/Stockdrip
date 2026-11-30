/**
 * Stockdrip payout round. Run it after claiming the creator fees (HYPE) on Montra into the dev wallet:
 *
 *   npm run distribute                  uses the dev wallet's HYPE, keeping 0.05 for gas
 *   npm run distribute -- --amount 2.5  uses 2.5 HYPE
 *   npm run distribute -- --dry-run     shows the plan only (no key needed; uses dividends.devWallet)
 *   npm run distribute -- --resume 1764201234   finishes a round that stopped part-way
 *
 * It splits the HYPE by the config (50% holders / 30% buyback / 20% creator):
 *   1. snapshots holders from the token's Transfer history, re-reading every balance on-chain,
 *   2. swaps the holders' HYPE into the payout stock (e.g. wNVDAx) through StockdripSwap (fresh quote, 1% slippage),
 *   3. pays that stock pro rata through StockdripDisperse, in batches (each payment logged on-chain),
 *   4. sends the buyback share to the BuybackAndBurnVault and triggers the burn (fresh quote, 1% slippage),
 *   5. keeps the creator share, or forwards it to dividends.creatorWallet.
 * Nothing is sent until you type YES. Progress is saved to payouts/<round>.json, so a round that stops can be resumed
 * (a transaction that was sent but not confirmed is checked on resume, never sent twice).
 *
 * The dev wallet's private key comes from DEV_PRIVATE_KEY or a hidden prompt. It's never written anywhere.
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import readline from "node:readline";
import { createWalletClient, decodeEventLog, formatUnits, getAddress, http, parseUnits, type Address, type Hex, type TransactionReceipt } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { DEAD, ELYSIUM, LAUNCH } from "../src/config/launch";
import { disperseAbi, erc20Abi, erc20WriteAbi, swapAbi, transferEvent, vaultAbi } from "../src/lib/abis";
import { elysium, explorerTx, publicClient } from "../src/lib/chain";
import { logsInChunks } from "../src/lib/logs";

const ZERO = "0x0000000000000000000000000000000000000000";
const SLIPPAGE_BPS = 100n;
const GAS_RESERVE = parseUnits("0.05", 18);

type Report = {
  round: number;
  createdAt: string;
  /** HYPE paid out this round (wei). */
  amount: string;
  stock: { address: string; symbol: string; decimals: number };
  holders: {
    /** The holders' HYPE share, swapped into the stock. */
    hype: string;
    swap?: { tx: string; out?: string };
    /** Snapshot weights; amounts are filled in from the swap output. */
    snapshot: { address: string; balance: string }[];
    /** Stock paid to holders (sum of recipients). */
    total?: string;
    recipients: { address: string; amount: string; paid: boolean }[];
    txs: string[];
    /** A batch that was sent but not yet confirmed when the script stopped. */
    inflight?: { tx: string; addresses: string[] };
  };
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

/** Pro-rata amounts of `total` by snapshot balance, dropping payouts below `min`. */
function split(total: bigint, snapshot: Report["holders"]["snapshot"], min: bigint) {
  const sum = snapshot.reduce((s, h) => s + BigInt(h.balance), 0n);
  return snapshot
    .map((h) => ({ address: h.address, amount: sum === 0n ? 0n : (total * BigInt(h.balance)) / sum }))
    .filter((r) => r.amount > 0n && r.amount >= min)
    .sort((a, b) => (b.amount > a.amount ? 1 : -1));
}

/** The stock a StockdripSwap transaction delivered, from its Swapped event. */
function swapOut(receipt: TransactionReceipt, swapper: Address): bigint {
  for (const log of receipt.logs) {
    if (lower(log.address) !== lower(swapper)) continue;
    try {
      const ev = decodeEventLog({ abi: swapAbi, data: log.data, topics: log.topics });
      if (ev.eventName === "Swapped") return ev.args.stockOut;
    } catch {
      // not the Swapped event
    }
  }
  return fail(`No Swapped event in ${explorerTx(receipt.transactionHash)}.`);
}

// ------------------------------------------------------------------ main

/** Local testing only: STOCKDRIP_LOCAL_CONFIG=file.json overrides addresses/dividends/payout (see contracts/script/local). */
async function localOverrides() {
  const file = process.env.STOCKDRIP_LOCAL_CONFIG;
  if (!file) return;
  const o = JSON.parse(await readFile(file, "utf8")) as { addresses?: object; dividends?: object; payout?: object };
  Object.assign(LAUNCH.addresses as object, o.addresses ?? {});
  Object.assign(LAUNCH.dividends as object, o.dividends ?? {});
  Object.assign(LAUNCH.payout as object, o.payout ?? {});
  line(`(local test config from ${file})`);
}

async function main() {
  await localOverrides();
  const d = LAUNCH.dividends;
  const token = LAUNCH.addresses.token as Address;
  const vault = LAUNCH.addresses.buybackVault as Address;
  const swapper = d.swap as Address;
  if (!token || !vault) fail("Set addresses.token and addresses.buybackVault in src/config/launch.ts first.");
  if (!d.disperse || !d.swap) fail("Set dividends.disperse and dividends.swap (contracts/script/DeployDisperse.s.sol prints both) in src/config/launch.ts first.");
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

  // The pair must be native HYPE, and the swap must deliver the configured payout stock.
  const [quote, stock] = await Promise.all([
    c.readContract({ address: vault, abi: vaultAbi, functionName: "quote" }) as Promise<Address>,
    c.readContract({ address: swapper, abi: swapAbi, functionName: "stock" }),
  ]);
  if (quote !== ZERO) fail(`The vault's quote is ${quote}, not native HYPE. This script pays out a HYPE-paired token.`);
  if (lower(stock) !== lower(LAUNCH.payout.address)) fail(`dividends.swap delivers ${stock}, but payout.address is ${LAUNCH.payout.address}.`);
  const [sd, stockSymbol, td, tokenSymbol] = await Promise.all([
    c.readContract({ address: stock, abi: erc20Abi, functionName: "decimals" }).then(Number),
    c.readContract({ address: stock, abi: erc20Abi, functionName: "symbol" }),
    c.readContract({ address: token, abi: erc20Abi, functionName: "decimals" }).then(Number),
    c.readContract({ address: token, abi: erc20Abi, functionName: "symbol" }),
  ]);
  const hype = await c.getBalance({ address: dev });
  const fmtH = (v: bigint) => `${formatUnits(v, 18)} HYPE`;
  const fmtS = (v: bigint) => `${formatUnits(v, sd)} ${stockSymbol}`;
  const minPayout = parseUnits(String(d.minPayout), sd);
  const deadline = () => BigInt(Math.floor(Date.now() / 1000) + 600);

  // Resume an earlier round, or plan a new one.
  let report: Report;
  const resume = opt("resume");
  if (resume) {
    report = JSON.parse(await readFile(reportPath(Number(resume)), "utf8").catch(() => fail(`No saved round ${resume} in payouts/.`))) as Report;
    line(`Resuming round ${report.round} (${fmtH(BigInt(report.amount))}).`);
  } else {
    const amountArg = opt("amount");
    const amount = amountArg ? parseUnits(amountArg, 18) : hype - GAS_RESERVE;
    if (amount <= 0n) fail("The dev wallet has no HYPE to pay out. Claim the creator fees on Montra first.");
    if (amount + GAS_RESERVE > hype) fail(`The dev wallet holds ${fmtH(hype)}: not enough for ${fmtH(amount)} plus ${fmtH(GAS_RESERVE)} for gas.`);
    const { holders: hPct, buyback: bPct } = LAUNCH.fees.split;
    const holdersHype = (amount * BigInt(hPct)) / 100n;
    const buybackAmount = (amount * BigInt(bPct)) / 100n;
    const creatorAmount = amount - holdersHype - buybackAmount;

    // Holder snapshot: everyone who ever received the token, then each balance read at one block.
    line(`Reading ${tokenSymbol} holders from block ${d.tokenDeployBlock}…`);
    const at = await c.getBlockNumber();
    const transfers = await logsInChunks(BigInt(d.tokenDeployBlock || 0), at, (a, b) => c.getLogs({ address: token, event: transferEvent, fromBlock: a, toBlock: b }));
    const excluded = new Set(
      [DEAD, ZERO, LAUNCH.addresses.poolManager, vault, d.disperse, d.swap, dev, d.creatorWallet, LAUNCH.addresses.teamLock, ...d.exclude]
        .filter(Boolean)
        .map((a) => lower(a as string)),
    );
    const candidates = [...new Set(transfers.map((l) => lower(l.args.to as string)))].filter((a) => !excluded.has(a)) as Address[];
    const balances: bigint[] = [];
    for (let i = 0; i < candidates.length; i += 400) {
      const chunk = candidates.slice(i, i + 400);
      const res = await c.multicall({ allowFailure: false, blockNumber: at, contracts: chunk.map((a) => ({ address: token, abi: erc20Abi, functionName: "balanceOf" as const, args: [a] as const })) });
      balances.push(...(res as bigint[]));
    }
    const minTokens = parseUnits(String(d.minHolderTokens), td);
    const eligible = candidates.map((a, i) => ({ address: getAddress(a), balance: balances[i] })).filter((h) => h.balance >= minTokens);
    if (eligible.length === 0) fail("No holders qualify (check dividends.minHolderTokens and tokenDeployBlock).");

    report = {
      round: Math.floor(Date.now() / 1000),
      createdAt: new Date().toISOString(),
      amount: amount.toString(),
      stock: { address: stock, symbol: stockSymbol, decimals: sd },
      holders: { hype: holdersHype.toString(), snapshot: eligible.map((h) => ({ address: h.address, balance: h.balance.toString() })), recipients: [], txs: [] },
      buyback: { amount: buybackAmount.toString() },
      creator: { amount: creatorAmount.toString(), to: d.creatorWallet || dev },
    };
    line(`Snapshot at block ${at}: ${eligible.length} holders qualify (${candidates.length - eligible.length} below ${d.minHolderTokens} ${tokenSymbol}).`);
  }

  // The plan. Before the swap, the stock amounts are a live quote of it.
  const holdersHype = BigInt(report.holders.hype);
  let stockOut = report.holders.swap?.out ? BigInt(report.holders.swap.out) : null;
  let quoted: bigint | null = null;
  if (stockOut == null && !report.holders.swap && holdersHype > 0n) {
    const sim = await c.simulateContract({ address: swapper, abi: swapAbi, functionName: "swap", args: [0n, dev, deadline()], value: holdersHype, account: dev });
    quoted = sim.result;
  }
  const preview = report.holders.recipients.length ? report.holders.recipients.map((r) => ({ ...r, amount: BigInt(r.amount) })) : split(stockOut ?? quoted ?? 0n, report.holders.snapshot, minPayout).map((r) => ({ ...r, paid: false }));
  const pending = preview.filter((r) => !r.paid);
  const batches = Math.ceil(pending.length / d.batchSize);
  line();
  line(`══ Stockdrip payout round ${report.round} ══`);
  line(`Dev wallet       ${dev}   (${fmtH(hype)})`);
  line(`Paying out       ${fmtH(BigInt(report.amount))}`);
  line(
    `Holders ${LAUNCH.fees.split.holders}%      ${fmtH(holdersHype)} → ${stockOut != null ? fmtS(stockOut) : quoted != null ? `about ${fmtS(quoted)} (live quote, 1% slippage limit)` : "swap sent, checking"} via ${swapper}`,
  );
  line(`                 to ${preview.length} holders, ${pending.length} still to pay, in ${batches} transaction${batches === 1 ? "" : "s"}`);
  for (const r of pending.slice(0, 5)) line(`                   ${r.address}  ${fmtS(r.amount)}`);
  if (pending.length > 5) line(`                   … and ${pending.length - 5} more`);
  line(`Buyback ${LAUNCH.fees.split.buyback}%      ${fmtH(BigInt(report.buyback.amount))} → vault ${vault}, then burn${report.buyback.burned ? " (done)" : ""}`);
  line(`Creator ${LAUNCH.fees.split.creator}%      ${fmtH(BigInt(report.creator.amount))} → ${lower(report.creator.to) === lower(dev) ? "stays in the dev wallet" : report.creator.to}`);
  line();
  if (dryRun) {
    line("Dry run: nothing sent.");
    return;
  }
  await save(report);
  if (!flag("yes") && (await ask("Type YES to send: ")) !== "YES") fail("Cancelled. Nothing was sent.");

  const w = wallet!;
  const confirm = async (hash: Hex, what: string) => {
    const r = await c.waitForTransactionReceipt({ hash });
    if (r.status !== "success") fail(`${what} failed on-chain: ${explorerTx(hash)}`);
    line(`  ✓ ${what}  ${explorerTx(hash)}`);
    return r;
  };

  // 1. Swap the holders' HYPE into the stock. The tx hash is saved before waiting, so a resume never swaps twice.
  if (holdersHype > 0n && !report.holders.swap?.out) {
    if (!report.holders.swap) {
      const sim = await c.simulateContract({ address: swapper, abi: swapAbi, functionName: "swap", args: [0n, dev, deadline()], value: holdersHype, account: dev });
      const minOut = (sim.result * (10_000n - SLIPPAGE_BPS)) / 10_000n;
      const hash = await w.writeContract({ address: swapper, abi: swapAbi, functionName: "swap", args: [minOut, dev, deadline()], value: holdersHype });
      report.holders.swap = { tx: hash };
      await save(report);
    }
    const receipt = await c.waitForTransactionReceipt({ hash: report.holders.swap.tx as Hex });
    if (receipt.status !== "success") {
      report.holders.swap = undefined; // reverted: nothing was swapped, so a resume may try again
      await save(report);
      fail(`The swap failed on-chain (price moved past the 1% limit?): ${explorerTx(receipt.transactionHash)}. Resume to try again with a fresh quote.`);
    }
    stockOut = swapOut(receipt, swapper);
    report.holders.swap = { tx: receipt.transactionHash, out: stockOut.toString() };
    line(`  ✓ Swapped ${fmtH(holdersHype)} for ${fmtS(stockOut)}  ${explorerTx(receipt.transactionHash)}`);
    await save(report);
  }
  if (!report.holders.recipients.length && stockOut != null) {
    const recipients = split(stockOut, report.holders.snapshot, minPayout);
    report.holders.recipients = recipients.map((r) => ({ address: r.address, amount: r.amount.toString(), paid: false }));
    report.holders.total = recipients.reduce((s, r) => s + r.amount, 0n).toString();
    await save(report);
  }

  // 2. Pay the holders in the stock. A batch sent before a stop is checked on resume instead of being re-sent.
  const recipients = report.holders.recipients;
  if (report.holders.inflight) {
    const { tx, addresses } = report.holders.inflight;
    const r = await c.waitForTransactionReceipt({ hash: tx as Hex });
    if (r.status === "success") {
      for (const x of recipients) if (addresses.includes(x.address)) x.paid = true;
      report.holders.txs.push(tx);
      line(`  ✓ Earlier batch confirmed  ${explorerTx(tx)}`);
    }
    report.holders.inflight = undefined;
    await save(report);
  }
  const todo = recipients.filter((r) => !r.paid);
  if (todo.length) {
    const need = todo.reduce((s, r) => s + BigInt(r.amount), 0n);
    const allowance = await c.readContract({ address: stock, abi: erc20WriteAbi, functionName: "allowance", args: [dev, d.disperse as Address] });
    if (allowance < need) await confirm(await w.writeContract({ address: stock, abi: erc20WriteAbi, functionName: "approve", args: [d.disperse as Address, need] }), `Approved ${fmtS(need)} for payouts`);
    const n = Math.ceil(todo.length / d.batchSize);
    for (let i = 0; i < todo.length; i += d.batchSize) {
      const batch = todo.slice(i, i + d.batchSize);
      const amounts = batch.map((r) => BigInt(r.amount));
      const sum = amounts.reduce((s, a) => s + a, 0n);
      const hash = await w.writeContract({ address: d.disperse as Address, abi: disperseAbi, functionName: "disperse", args: [stock, batch.map((r) => r.address as Address), amounts, BigInt(report.round)] });
      report.holders.inflight = { tx: hash, addresses: batch.map((r) => r.address) };
      await save(report);
      await confirm(hash, `Paid ${batch.length} holder${batch.length === 1 ? "" : "s"} ${fmtS(sum)} (batch ${i / d.batchSize + 1}/${n})`);
      for (const r of batch) r.paid = true;
      report.holders.txs.push(hash);
      report.holders.inflight = undefined;
      await save(report);
    }
  }

  // 3. Buyback: deposit the HYPE into the vault, then burn if the vault is ready.
  if (!report.buyback.deposited && BigInt(report.buyback.amount) > 0n) {
    const amt = BigInt(report.buyback.amount);
    const hash = await w.sendTransaction({ to: vault, value: amt });
    report.buyback.deposited = hash;
    await save(report);
    await confirm(hash, `Sent ${fmtH(amt)} to the buyback vault`);
  }
  if (report.buyback.deposited && !report.buyback.burned) {
    const [, threshold, readyAt, canBurn] = (await c.readContract({ address: vault, abi: vaultAbi, functionName: "status" })) as readonly [bigint, bigint, bigint, boolean, bigint, bigint];
    if (!canBurn) {
      const now = BigInt(Math.floor(Date.now() / 1000));
      report.buyback.note = readyAt > now ? `Vault cooling down until ${new Date(Number(readyAt) * 1000).toISOString()}; anyone can trigger the burn on the site after that.` : `Vault is below its ${fmtH(threshold)} threshold; it burns once more arrives.`;
      line(`  • ${report.buyback.note}`);
    } else {
      const sim = await c.simulateContract({ address: vault, abi: vaultAbi, functionName: "triggerBurn", args: [0n], account: dev });
      const expected = sim.result as bigint;
      const minOut = (expected * (10_000n - SLIPPAGE_BPS)) / 10_000n;
      const hash = await w.writeContract({ address: vault, abi: vaultAbi, functionName: "triggerBurn", args: [minOut] });
      await confirm(hash, `Burned about ${formatUnits(expected, td)} ${tokenSymbol}`);
      report.buyback.burned = hash;
    }
    await save(report);
  }

  // 4. Creator share (HYPE).
  const creatorAmt = BigInt(report.creator.amount);
  if (!report.creator.tx && lower(report.creator.to) !== lower(dev) && creatorAmt > 0n) {
    const hash = await w.sendTransaction({ to: report.creator.to as Address, value: creatorAmt });
    report.creator.tx = hash;
    await save(report);
    await confirm(hash, `Sent ${fmtH(creatorAmt)} to the creator wallet`);
  } else if (lower(report.creator.to) === lower(dev)) {
    report.creator.note = "Kept in the dev wallet.";
  }
  await save(report);

  line();
  line(`Round ${report.round} done. Report: payouts/${report.round}.json`);
}

main().catch((e) => (process.env.DEBUG && console.error(e), fail(e instanceof Error ? (e as { shortMessage?: string }).shortMessage || e.message : String(e))));
