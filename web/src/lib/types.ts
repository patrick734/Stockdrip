/** Everything the dashboard shows that isn't specific to the connected wallet. Big numbers are decimal strings. */
export type Stats = {
  live: boolean;
  updatedAt: number;
  chain: { ok: boolean; block: number | null };
  quote: { symbol: string; address: string | null; decimals: number; usd: number | null; usdSource: "feed" | "reference" | "demo" };
  token: {
    address: string | null;
    symbol: string;
    decimals: number;
    totalSupply: string;
    deadBalance: string;
    poolBalance: string;
    /** Price of one token in stock units, and in USD. */
    priceQuote: number | null;
    priceUsd: number | null;
  };
  burned: { tokens: string; pct: number; usd: number | null };
  dividends: { totalQuote: string; usd: number | null; estimated: boolean };
  volume24h: { quote: string; usd: number | null; swaps: number } | null;
  vault: {
    address: string | null;
    balance: string;
    threshold: string;
    readyAt: number;
    canBurn: boolean;
    batch: string;
    maxBounty: string;
    bountyBps: number;
    bountyCap: string;
    cooldown: number;
    maxImpactBps: number;
    totalQuoteSpent: string;
    totalTokensBurned: string;
    totalBounties: string;
    burnCount: number;
    lastBurnAt: number;
    poolId: string | null;
  };
  ledger: { id: number; txHash: string; caller: string; quoteSpent: string; tokensBurned: string; bounty: string; timestamp: number }[];
};

export type Tally = {
  round: string;
  question: string;
  options: { symbol: string; name: string; votes: number; weight: number }[];
  totalVoters: number;
  live: boolean;
};

/** One holder's airdropped dividends (from the dev wallet's StockdripDisperse rounds). */
export type HolderDividends = {
  asset: string;
  lifetime: string;
  payouts: { round: string; amount: string; txHash: string; timestamp: number }[];
};
