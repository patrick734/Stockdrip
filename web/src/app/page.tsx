import { BurnEngine } from "@/components/burn-engine";
import { Calculator } from "@/components/calculator";
import { Dividends } from "@/components/dividends";
import { Header } from "@/components/header";
import { Hero } from "@/components/hero";
import { Transparency } from "@/components/transparency";
import { Vote } from "@/components/vote";
import { Footer } from "@/components/footer";
import { WelcomeBanner } from "@/components/welcome-banner";

export default function Home() {
  return (
    <div id="top">
      <Header />
      <main className="mx-auto max-w-[1240px] space-y-4 px-4 pb-16 sm:px-6">
        <WelcomeBanner />
        <Hero />
        <Dividends />
        <BurnEngine />
        <Calculator />
        <Vote />
        <Transparency />
      </main>
      <Footer />
    </div>
  );
}
