import { parseUnits } from "viem";
import { LAUNCH } from "@/config/launch";
import type { Stats } from "./types";

const e = (v: number | string, d = 18) => parseUnits(String(v), d).toString();

/**
 * Sample numbers for Pre-Launch Demo Mode, so the page can be reviewed before the token exists. Every screen that
 * shows them carries the DEMO badge, and nothing here is ever sent to a wallet.
 */
export function demoStats(): Stats {
  const now = Math.floor(Date.now() / 1000);
  const stockUsd = 180; // a sample stock price, used only in demo mode
  const tokenPriceQuote = 0.0000042; // stock per token
  const ledger = Array.from({ length: 8 }, (_, i) => {
    const spent = 0.62 + ((i * 37) % 10) / 40;
    return {
      id: 8 - i,
      txHash: `0xdemo${String(8 - i).padStart(60, "0")}`,
      caller: `0x${"ab12cd34".repeat(5)}`,
      quoteSpent: e(spent.toFixed(4)),
      tokensBurned: e(Math.round(spent / tokenPriceQuote)),
      bounty: e((spent * 0.005).toFixed(6)),
      timestamp: now - (i * 5 + 2) * 3600,
    };
  });
  const burnedTokens = 1_912_000;
  const supply = 1_000_000_000;
  return {
    live: false,
    updatedAt: Date.now(),
    chain: { ok: true, block: null },
    quote: { symbol: LAUNCH.quote.symbol, address: null, decimals: 18, usd: stockUsd, usdSource: "demo" },
    token: {
      address: null,
      symbol: LAUNCH.brand.ticker,
      decimals: 18,
      totalSupply: e(supply),
      deadBalance: e(burnedTokens),
      poolBalance: e(612_000_000),
      priceQuote: tokenPriceQuote,
      priceUsd: tokenPriceQuote * stockUsd,
    },
    burned: { tokens: e(burnedTokens), pct: (burnedTokens / supply) * 100, usd: burnedTokens * tokenPriceQuote * stockUsd },
    dividends: { totalQuote: e("12.84"), usd: 12.84 * stockUsd, estimated: false },
    volume24h: { quote: e("1810"), usd: 1810 * stockUsd, swaps: 1243 },
    vault: {
      address: null,
      balance: e("0.38"),
      threshold: e("0.5"),
      readyAt: 0,
      canBurn: false,
      batch: e("0.38"),
      maxBounty: e("0.0019"),
      bountyBps: 50,
      bountyCap: e("0.1"),
      cooldown: 3600,
      maxImpactBps: 300,
      totalQuoteSpent: e("7.71"),
      totalTokensBurned: e(burnedTokens),
      totalBounties: e("0.0386"),
      burnCount: 8,
      lastBurnAt: now - 2 * 3600,
      poolId: null,
    },
    ledger,
  };
}
