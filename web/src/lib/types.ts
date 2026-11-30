/** Everything the dashboard shows that isn't specific to the connected wallet. Big numbers are decimal strings. */
export type Stats = {
  live: boolean;
  updatedAt: number;
  chain: { ok: boolean; block: number | null };
  /** The pool's quote asset (native HYPE): fees, the vault, burns and volume are in it. */
  quote: { symbol: string; address: string | null; decimals: number; usd: number | null; usdSource: "feed" | "reference" };
  /** The stock holders are paid in. `perQuote` is how much of it one HYPE buys in the swap pool. */
  payout: { symbol: string; address: string; decimals: number; perQuote: number | null; usd: number | null; usdSource: "feed" | "pool" | null };
  token: {
    address: string | null;
    symbol: string;
    decimals: number;
    totalSupply: string;
    deadBalance: string;
    poolBalance: string;
    /** Price of one token in HYPE, and in USD. */
    priceQuote: number | null;
    priceUsd: number | null;
  };
  burned: { tokens: string; pct: number; usd: number | null };
  /** Paid to holders so far, in payout-stock units (estimated from the vault before the first round). */
  dividends: { total: string; usd: number | null; estimated: boolean };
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
