/**
 * Every launch setting lives here. Leave an address empty ("") and the site runs in Pre-Launch Demo Mode with
 * sample numbers; fill in the token and vault addresses after launch and it switches to live on-chain reads and
 * writes on Elysium mainnet. Nothing else in the code needs to change.
 */

export type StockSymbol = "NVDA" | "NVDA3L" | "TSLA" | "SPX" | "NDX" | "SPACEX" | "ANT3L";

export const LAUNCH = {
  brand: {
    name: "Stockdrip",
    ticker: "SDRIP",
    tagline: "Hold the coin. Earn tokenized stocks + auto buyback & burn on every Montra trade.",
  },

  /** On-chain addresses on Elysium mainnet (chain 99901). Empty = not launched yet (demo mode). */
  addresses: {
    /** The project's Montra token. */
    token: "" as `0x${string}` | "",
    /** The deployed BuybackAndBurnVault (contracts/script/Deploy.s.sol prints it). */
    buybackVault: "" as `0x${string}` | "",
    /** Block the vault was deployed at, so the burn ledger doesn't scan the whole chain. */
    vaultDeployBlock: 0,
    /** Uniswap v4 PoolManager on Elysium. */
    poolManager: "0xE2e105d3F7209A9DA11f83cCf3E7398a753823F1" as `0x${string}`,
    /** Team-lock contract or proof address, if any (the Titan Locker link below is shown either way). */
    teamLock: "" as `0x${string}` | "",
  },

  /** The tokenized stock the token is paired with on Montra (fees and dividends are paid in it). */
  quote: {
    symbol: "NVDA" as StockSymbol,
    name: "Tokenized NVIDIA",
    /** The stock token's address on Elysium (read from the vault once it's set). */
    address: "" as `0x${string}` | "",
    decimals: 18,
    /**
     * USD price of one stock token. A Chainlink-style feed (latestRoundData + decimals) is used when set; otherwise
     * `referenceUsd` is shown and labelled as a reference price. Set at least one before launch.
     */
    usdFeed: "" as `0x${string}` | "",
    referenceUsd: 180,
  },

  /**
   * Dividends are airdropped by the dev wallet: after claiming the creator fees on Montra, run `npm run distribute`
   * (see web/scripts/distribute.ts). It pays the holders' share pro rata through the StockdripDisperse contract, sends
   * the buyback share to the vault and burns it, and keeps (or forwards) the creator share.
   */
  dividends: {
    /** StockdripDisperse contract (contracts/script/DeployDisperse.s.sol). */
    disperse: "" as `0x${string}` | "",
    disperseDeployBlock: 0,
    /** The wallet that claims Montra fees and runs the script. Only its payouts count on the site. */
    devWallet: "" as `0x${string}` | "",
    /** Where the creator share goes. Empty = it stays in the dev wallet. */
    creatorWallet: "" as `0x${string}` | "",
    /** The token's launch block: the holder snapshot reads transfers from here. */
    tokenDeployBlock: 0,
    /** Never paid dividends (the burn address, the pool, the vault and the dev wallet are always left out). */
    exclude: [] as `0x${string}`[],
    /** Holders with fewer tokens than this are skipped (saves gas on dust wallets). */
    minHolderTokens: 1_000,
    /** Payouts smaller than this many stock units are skipped (they stay in the dev wallet for next time). */
    minPayout: 0.000001,
    /** Holders paid per transaction. */
    batchSize: 150,
  },

  /** Fee split on the 2% pool tier, in percent of each trade. Holders + buyback + creator = the creator side. */
  fees: {
    poolTierPct: 2,
    montraPct: 0.4,
    split: { holders: 50, buyback: 30, creator: 20 },
  },

  /** Supported Montra quote stocks (for the vote and the calculator). */
  stocks: [
    { symbol: "NVDA", name: "NVIDIA" },
    { symbol: "NVDA3L", name: "NVIDIA 3x Long" },
    { symbol: "TSLA", name: "Tesla" },
    { symbol: "SPX", name: "S&P 500" },
    { symbol: "NDX", name: "Nasdaq-100" },
    { symbol: "SPACEX", name: "SpaceX" },
    { symbol: "ANT3L", name: "ANT 3x Long" },
  ] as { symbol: StockSymbol; name: string }[],

  /** The holder vote: which stock gets the next Stockdrip pool or bonus treasury drop. */
  vote: {
    round: "round-1",
    question: "Which Montra stock gets the next Stockdrip pool or bonus treasury drop?",
    /** Holders need at least this many tokens to vote (live mode). Votes are weighted by balance. */
    minTokens: 1,
  },

  /** Who runs the site, for the Terms and Privacy pages. Empty = "the Stockdrip team", contact through X. */
  legal: {
    entity: "",
    email: "",
    /** e.g. "England and Wales". Empty = the governing-law section is left out. */
    jurisdiction: "",
  },

  links: {
    montraTrade: "https://montramarkets.xyz",
    titanLocker: "",
    x: "",
    telegram: "",
  },
} as const;

/** Elysium mainnet (Kinetiq's Hyperliquid L2). */
export const ELYSIUM = {
  id: 99901,
  name: "Elysium",
  rpc: process.env.NEXT_PUBLIC_ELYSIUM_RPC_URL || "https://rpc.elysium.kinetiq.xyz",
  explorer: "https://elysium.kinetiq.xyz/explorer",
  multicall3: "0xcA11bde05977b3631167028862bE2a173976CA11" as `0x${string}`,
} as const;

export const DEAD = "0x000000000000000000000000000000000000dEaD" as const;

/** Live once the token and the vault are both set. */
export const IS_LIVE = Boolean(LAUNCH.addresses.token && LAUNCH.addresses.buybackVault);
