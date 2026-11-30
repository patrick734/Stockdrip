import type { Metadata } from "next";
import Link from "next/link";
import { Footer } from "@/components/footer";
import { Header } from "@/components/header";
import { WelcomeSteps } from "@/components/welcome-steps";
import { LAUNCH } from "@/config/launch";
import { feeBreakdown } from "@/lib/econ";

export const metadata: Metadata = { title: `Welcome · ${LAUNCH.brand.name}` };

export default function Welcome() {
  const f = feeBreakdown();
  const t = LAUNCH.brand.ticker;
  const sym = LAUNCH.payout.symbol;
  const faq = [
    [`What do I get for holding $${t}?`, `A share of the trading fees, swapped into ${sym} (a tokenized stock) and paid in proportion to how much $${t} you hold. On top of that, part of every fee buys $${t} back and burns it, so the supply shrinks over time.`],
    ["Do I need to claim or stake?", "No. Payouts go straight to holders' wallets each payout round. Keep the tokens in your own wallet and you're included."],
    ["Who is included in a payout?", `Wallets holding at least ${LAUNCH.dividends.minHolderTokens.toLocaleString("en-US")} $${t} when the round's snapshot is taken. The pool, the burn address and the project's own wallets are left out.`],
    ["How often are payouts?", "Whenever enough fees have built up to make a round worthwhile. Every payout and every burn is recorded on-chain and shown on the dashboard."],
  ];

  return (
    <div>
      <Header />
      <main className="mx-auto max-w-[1240px] px-4 pb-16 sm:px-6">
        <section className="py-10 sm:py-14">
          <span className="label !text-emerald">Welcome</span>
          <h1 className="mt-3 max-w-[860px] text-[32px] font-semibold leading-[1.08] tracking-tight sm:text-[46px]">
            Welcome to {LAUNCH.brand.name}. Hold <span className="text-emerald">${t}</span>, get paid in <span className="text-cyan">{sym}</span>.
          </h1>
          <p className="mt-4 max-w-[680px] text-[15.5px] leading-relaxed text-soft">
            ${t} trades against HYPE on Montra, with a {f.tier}% fee on every trade. {f.holders.toFixed(2)}% of each trade goes to holders, and {f.buyback.toFixed(2)}% buys $
            {t} back and burns it. Here&apos;s how to get started.
          </p>
        </section>

        <WelcomeSteps />

        <section className="panel mt-4 p-5">
          <span className="label">Where every trade&apos;s fee goes</span>
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {[
              ["Holders", f.holders, "text-emerald", `paid in ${sym}`],
              ["Buyback & burn", f.buyback, "text-cyan", `$${t} burned`],
              ["Creator", f.creator, "text-soft", "runs the project"],
              ["Montra", f.montra, "text-muted", "the launchpad"],
            ].map(([k, v, c, sub]) => (
              <div key={k as string} className="border border-line bg-panel-2 px-3.5 py-3">
                <div className="label">{k}</div>
                <div className={`num mt-1 text-[22px] font-semibold ${c}`}>{(v as number).toFixed(2)}%</div>
                <div className="num text-[11.5px] text-muted">{sub}</div>
              </div>
            ))}
          </div>
        </section>

        <section className="mt-4 grid gap-2.5 md:grid-cols-2">
          {faq.map(([q, a]) => (
            <div key={q} className="panel p-5">
              <b className="text-[15px]">{q}</b>
              <p className="mt-2 text-[14px] leading-relaxed text-soft">{a}</p>
            </div>
          ))}
        </section>

        <div className="mt-6 flex flex-wrap gap-2.5">
          <Link href="/" className="btn btn-emerald h-11 px-6">
            Open the dashboard
          </Link>
          <Link href="/docs" className="btn h-11 px-6">
            Read the docs
          </Link>
        </div>
      </main>
      <Footer />
    </div>
  );
}
