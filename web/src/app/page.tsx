import { BurnEngine } from "@/components/burn-engine";
import { Calculator } from "@/components/calculator";
import { Dividends } from "@/components/dividends";
import { Header } from "@/components/header";
import { Hero } from "@/components/hero";
import { Transparency } from "@/components/transparency";
import { Vote } from "@/components/vote";
import { LAUNCH } from "@/config/launch";

export default function Home() {
  const social = [
    ["Montra", LAUNCH.links.montraTrade],
    ["X", LAUNCH.links.x],
    ["Telegram", LAUNCH.links.telegram],
  ].filter(([, href]) => href);
  return (
    <div id="top">
      <Header />
      <main className="mx-auto max-w-[1240px] space-y-4 px-4 pb-16 sm:px-6">
        <Hero />
        <Dividends />
        <BurnEngine />
        <Calculator />
        <Vote />
        <Transparency />
      </main>
      <footer className="border-t border-line">
        <div className="num mx-auto flex max-w-[1240px] flex-wrap items-center justify-between gap-3 px-4 py-5 text-[11.5px] text-muted sm:px-6">
          <span>
            {LAUNCH.brand.name} · ${LAUNCH.brand.ticker} · Elysium mainnet
          </span>
          <span className="flex gap-4">
            {social.map(([label, href]) => (
              <a key={label} href={href} target="_blank" rel="noreferrer" className="hover:text-text">
                {label} ↗
              </a>
            ))}
          </span>
        </div>
      </footer>
    </div>
  );
}
