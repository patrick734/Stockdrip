import { LAUNCH } from "@/config/launch";
import type { Stats } from "./types";

/**
 * What the dashboard shows before the token launches (the token or vault address isn't set yet): no sample numbers,
 * just empty values that the components show as "—" or "No burns yet".
 */
export function prelaunchStats(): Stats {
  return {
    live: false,
    updatedAt: Date.now(),
    chain: { ok: true, block: null },
    quote: { symbol: LAUNCH.quote.symbol, address: null, decimals: LAUNCH.quote.decimals, usd: LAUNCH.quote.referenceUsd || null, usdSource: "reference" },
    payout: { symbol: LAUNCH.payout.symbol, address: LAUNCH.payout.address, decimals: LAUNCH.payout.decimals, perQuote: null, usd: null, usdSource: null },
    token: { address: null, symbol: LAUNCH.brand.ticker, decimals: 18, totalSupply: "0", deadBalance: "0", poolBalance: "0", priceQuote: null, priceUsd: null },
    burned: { tokens: "0", pct: 0, usd: null },
    dividends: { total: "0", usd: null, estimated: false },
    volume24h: null,
    vault: {
      address: null,
      balance: "0",
      threshold: "0",
      readyAt: 0,
      canBurn: false,
      batch: "0",
      maxBounty: "0",
      bountyBps: 0,
      bountyCap: "0",
      cooldown: 0,
      maxImpactBps: 0,
      totalQuoteSpent: "0",
      totalTokensBurned: "0",
      totalBounties: "0",
      burnCount: 0,
      lastBurnAt: 0,
      poolId: null,
    },
    ledger: [],
  };
}
