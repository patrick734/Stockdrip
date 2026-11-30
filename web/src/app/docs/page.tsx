import type { Metadata } from "next";
import Link from "next/link";
import { Bullets, Code, DocLayout, type DocSection } from "@/components/doc-layout";
import { DEAD, ELYSIUM, LAUNCH } from "@/config/launch";
import { explorerAddress } from "@/lib/chain";
import { feeBreakdown } from "@/lib/econ";

export const metadata: Metadata = { title: `Docs · ${LAUNCH.brand.name}` };

const A = ({ address, label }: { address?: string; label?: string }) =>
  address ? (
    <a href={explorerAddress(address)} target="_blank" rel="noreferrer" className="num break-all text-cyan hover:underline">
      {label ?? address}
    </a>
  ) : (
    <span className="num text-dim">set at launch</span>
  );

export default function Docs() {
  const t = LAUNCH.brand.ticker;
  const sym = LAUNCH.payout.symbol;
  const pair = LAUNCH.quote.symbol;
  const f = feeBreakdown();
  const d = LAUNCH.dividends;
  const sp = LAUNCH.fees.split;

  const sections: DocSection[] = [
    {
      id: "overview",
      title: `What ${LAUNCH.brand.name} is`,
      body: (
        <>
          <p>
            {LAUNCH.brand.name} (${t}) is a token on Montra Markets, on Elysium mainnet (Kinetiq&apos;s Hyperliquid L2, chain {ELYSIUM.id}). It&apos;s paired with {pair}
            in a locked Uniswap v4 pool that holds the whole supply: no bonding curve, no presale, and the token can&apos;t be minted, paused or blacklisted.
          </p>
          <p>
            Every trade pays a {f.tier}% fee in {pair}. Holders get a share of it, swapped into {sym} ({LAUNCH.payout.name}, a tokenized stock), and another share buys ${t} back and burns it. Hold the token and both work for you
            without any action on your part.
          </p>
        </>
      ),
    },
    {
      id: "fees",
      title: "Where each trade's fee goes",
      body: (
        <>
          <p>
            Montra keeps {f.montra.toFixed(2)}% of each trade, fixed on-chain. The remaining {(f.tier - f.montra).toFixed(2)}% (the creator side) is claimed by the project&apos;s dev
            wallet and split in every payout round:
          </p>
          <div className="overflow-x-auto border border-line">
            <table className="num w-full min-w-[460px] text-left text-[13px]">
              <thead className="bg-panel-2 text-muted">
                <tr>
                  <th className="px-3 py-2 font-medium">Share</th>
                  <th className="px-3 py-2 font-medium">Of the creator side</th>
                  <th className="px-3 py-2 font-medium">Of each trade</th>
                  <th className="px-3 py-2 font-medium">Goes to</th>
                </tr>
              </thead>
              <tbody>
                {[
                  ["Holders", sp.holders, f.holders, `Holders, paid in ${sym}`],
                  ["Buyback & burn", sp.buyback, f.buyback, `Buys $${t}, sent to the burn address`],
                  ["Creator", sp.creator, f.creator, "The project's own costs"],
                ].map(([k, a, b, c]) => (
                  <tr key={k as string} className="border-t border-line">
                    <td className="px-3 py-2 text-text">{k}</td>
                    <td className="px-3 py-2">{a}%</td>
                    <td className="px-3 py-2">{(b as number).toFixed(2)}%</td>
                    <td className="px-3 py-2 text-soft">{c}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      ),
    },
    {
      id: "dividends",
      title: "Dividends",
      body: (
        <>
          <p>
            Dividends are paid in payout rounds. After claiming the creator fees from Montra, the dev wallet runs a round: it takes a snapshot of every ${t} holder, works out
            each holder&apos;s share of the holders&apos; {sp.holders}%, swaps that {pair} into {sym} and pays it straight to their wallets. There&apos;s nothing to claim and nothing to stake.
          </p>
          <Bullets
            items={[
              <>Your payout is proportional to your balance at the round&apos;s snapshot, compared with every other eligible holder.</>,
              <>
                Holders need at least <b className="text-text">{d.minHolderTokens.toLocaleString("en-US")} ${t}</b> at the snapshot. Payouts smaller than {d.minPayout} {sym} are
                skipped (they roll into the next round), so gas isn&apos;t spent on dust.
              </>,
              <>The pool, the burn address, the buyback vault and the project&apos;s own wallets are never included.</>,
              <>
                Payments go through the <b className="text-text">StockdripDisperse</b> contract, which records each one on-chain (round, payer, holder, amount). The
                dashboard&apos;s &ldquo;Dividends received&rdquo; adds up yours, counting only payments from the project&apos;s dev wallet.
              </>,
            ]}
          />
        </>
      ),
    },
    {
      id: "burn",
      title: "Buyback & burn",
      body: (
        <>
          <p>
            The buyback share goes to the <b className="text-text">BuybackAndBurnVault</b>. When its balance reaches the threshold, a burn buys ${t} in the Montra pool with the
            vault&apos;s {pair} and sends every token bought straight from the pool to the burn address ({DEAD.slice(0, 6)}…{DEAD.slice(-4)}). Those tokens can never move again.
          </p>
          <Bullets
            items={[
              <><b className="text-text">Threshold:</b> a burn needs at least this much {pair} in the vault.</>,
              <><b className="text-text">Batch limit and cooldown:</b> cap how much one burn spends and how often burns run.</>,
              <><b className="text-text">Price-impact limit:</b> a burn stops if it would move the price further than the limit; whatever isn&apos;t spent stays for the next burn.</>,
              <><b className="text-text">Minimum out:</b> every burn is quoted right before it&apos;s sent and reverts if it would get fewer tokens than that quote allows.</>,
            ]}
          />
          <p>The live settings and every past burn are on the dashboard&apos;s Burn engine.</p>
        </>
      ),
    },
    {
      id: "trigger",
      title: "Running a burn yourself",
      body: (
        <>
          <p>Anyone can run the next burn once the vault is ready, and earn a small bounty in {pair} for it (if the bounty is switched on).</p>
          <Bullets
            items={[
              <>Open the <Link href="/#burn" className="text-cyan hover:underline">Burn engine</Link>. The bar shows how close the vault is to its threshold.</>,
              <>When it says <b className="text-text">Trigger burn</b>, click it. The site quotes the burn, then your wallet asks you to confirm.</>,
              <>The tokens bought go straight to the burn address, the bounty goes to you, and the burn appears in the ledger.</>,
            ]}
          />
          <p>You only pay the network fee in HYPE. If the price moves before your transaction lands, it reverts instead of burning at a worse price.</p>
        </>
      ),
    },
    {
      id: "calculator",
      title: "How the calculator works",
      body: (
        <>
          <p>The calculator estimates what a holding earns at a given daily volume:</p>
          <Code>{`daily dividends = daily volume × holders' share of each trade × your % of supply\nmonthly burn    = daily volume × buyback share × 30 ÷ token price`}</Code>
          <p>
            It assumes dividends are shared in proportion to holdings across the whole supply, and uses the current {sym} and ${t} prices. Other fee tiers keep the same split
            (Montra&apos;s cut stays 20% of the tier). Real payouts depend on actual volume and on who is eligible at each snapshot.
          </p>
        </>
      ),
    },
    {
      id: "vote",
      title: "Holder vote",
      body: (
        <>
          <p>{LAUNCH.vote.question}</p>
          <Bullets
            items={[
              <>You vote by signing a message in your wallet. It&apos;s free: no transaction and no gas.</>,
              <>Votes are weighted by your ${t} balance (at least {LAUNCH.vote.minTokens} ${t}). Vote again to change your choice; your latest vote counts.</>,
              <>The vote is a signal to the team, not an on-chain decision.</>,
            ]}
          />
        </>
      ),
    },
    {
      id: "contracts",
      title: "Contracts & addresses",
      body: (
        <div className="space-y-2">
          {[
            [`$${t} token`, LAUNCH.addresses.token],
            ["BuybackAndBurnVault", LAUNCH.addresses.buybackVault],
            ["StockdripSwap", d.swap],
            ["StockdripDisperse", d.disperse],
            [LAUNCH.payout.symbol, LAUNCH.payout.address],
            ["Dev wallet", d.devWallet],
            ["Uniswap v4 PoolManager", LAUNCH.addresses.poolManager],
            ["Burn address", DEAD],
          ].map(([k, v]) => (
            <div key={k} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-line pb-2">
              <span className="text-text">{k}</span>
              <A address={v || undefined} />
            </div>
          ))}
          <p className="pt-1">
            All verified on the <a href={ELYSIUM.explorer} target="_blank" rel="noreferrer" className="text-cyan hover:underline">Elysium explorer</a>.
          </p>
        </div>
      ),
    },
    {
      id: "safety",
      title: "What the team can and can't do",
      body: (
        <Bullets
          items={[
            <>The token has no mint, pause or blacklist, and its pool is locked by Montra.</>,
            <>The vault can only buy ${t} and send it to the burn address. Its owner can tune the threshold, batch, cooldown, bounty and impact limit within hard caps, but can never withdraw the {pair} or the ${t} it holds.</>,
            <>The disperse contract holds nothing and has no owner; it only moves the payer&apos;s own funds.</>,
            <>Payout rounds are run by the dev wallet. Each one is public: you can check every payment and every burn on the explorer.</>,
          ]}
        />
      ),
    },
    {
      id: "operators",
      title: "For the team: running a payout round",
      body: (
        <>
          <p>After claiming the creator fees on Montra into the dev wallet, from the project&apos;s <span className="num">web</span> folder:</p>
          <Code>{`npm run distribute -- --dry-run     # the plan only: amounts, holders, batches\nnpm run distribute                  # asks for the dev wallet key (hidden), then YES\nnpm run distribute -- --amount 2.5  # pay out a set amount instead of the whole balance\nnpm run distribute -- --resume <round>  # finish a round that stopped part-way`}</Code>
          <p>
            The script splits the HYPE {sp.holders}/{sp.buyback}/{sp.creator}, swaps the holders&apos; share into {sym} through StockdripSwap (1% slippage limit), pays holders in batches of {d.batchSize}, sends the buyback share to the vault and burns it with a
            fresh quote, and keeps (or forwards) the creator share. Progress is saved after every step, so a round is never paid twice.
          </p>
        </>
      ),
    },
    {
      id: "faq",
      title: "FAQ",
      body: (
        <div className="space-y-4">
          {[
            ["I hold the token but got nothing.", `Check you held at least ${d.minHolderTokens.toLocaleString("en-US")} $${t} at the last round's snapshot, in a regular wallet (not an exchange). Your payouts are listed on the dashboard under My dividends.`],
            ["Can I see every payout?", "Yes. Every payment is an on-chain event from the StockdripDisperse contract, and every burn is in the vault's ledger."],
            ["Why is the burn button greyed out?", "The vault is either below its threshold or in its cooldown. The bar shows which, and when it's ready."],
            [`What is ${sym}?`, `${LAUNCH.payout.name}, a tokenized stock on Elysium. The holders' share of the fees is swapped into it through the HYPE / ${sym} Uniswap v4 pool, then paid out.`],
          ].map(([q, a]) => (
            <div key={q}>
              <b className="text-text">{q}</b>
              <p className="mt-1">{a}</p>
            </div>
          ))}
        </div>
      ),
    },
  ];

  return (
    <DocLayout
      label="Documentation"
      title={`How ${LAUNCH.brand.name} works`}
      summary={
        <>
          Hold ${t}. Each payout round pays holders in {sym} and burns ${t} with part of the fees, all on-chain. New here?{" "}
          <Link href="/welcome" className="text-emerald hover:underline">
            Start with the welcome guide
          </Link>
          .
        </>
      }
      sections={sections}
    />
  );
}
