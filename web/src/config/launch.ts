/**
 * Every launch setting lives here. Until the token and vault addresses are set, the site shows its pre-launch state
 * (no figures yet, burns and payouts open at launch). Fill them in after launch and it switches to live on-chain reads
 * and writes on Elysium mainnet. Nothing else in the code needs to change.
 */

export type StockSymbol = "wNVDAx" | "wSPYx" | "wQQQx" | "EQTSLA" | "EQAAPL" | "EQSPCX" | "EQANT";

export const LAUNCH = {
  brand: {
    name: "Stockdrip",
    ticker: "SDRIP",
    tagline: "Hold the coin. Earn tokenized stocks + auto buyback & burn on every Montra trade.",
  },

  /** On-chain addresses on Elysium mainnet (chain 99901). Empty = not launched yet. */
  addresses: {
    /** The project's Montra token. */
    token: "0xe56A6D5cB3991976DDCc6E0c9EF6FCb3f92522DC" as `0x${string}` | "",
    /** The deployed BuybackAndBurnVault (contracts/script/Deploy.s.sol prints it). */
    buybackVault: "" as `0x${string}` | "",
    /** Block the vault was deployed at, so the burn ledger doesn't scan the whole chain. */
    vaultDeployBlock: 0,
    /** Uniswap v4 PoolManager on Elysium. */
    poolManager: "0xE2e105d3F7209A9DA11f83cCf3E7398a753823F1" as `0x${string}`,
    /** Team-lock contract or proof address, if any (the Titan Locker link below is shown either way). */
    teamLock: "" as `0x${string}` | "",
  },

  /** What the token is paired with on Montra: native HYPE. Trading fees, the buyback vault and the burns are in it. */
  quote: {
    symbol: "HYPE",
    name: "HYPE",
    decimals: 18,
    /**
     * USD price of HYPE. A Chainlink-style feed (latestRoundData + decimals) is used when set; otherwise
     * `referenceUsd` is shown and labelled as a reference price. With neither, USD values show as "—".
     */
    usdFeed: "" as `0x${string}` | "",
    referenceUsd: 0,
  },

  /**
   * The tokenized stock holders are paid in. Each payout round swaps the holders' HYPE share into it through
   * StockdripSwap (one fixed native HYPE / stock Uniswap v4 pool), then airdrops it.
   */
  payout: {
    symbol: "wNVDAx",
    name: "Wrapped NVIDIA xStock",
    address: "0x11265018bF2d5a99fb71EFaE73aD670203C1dF44" as `0x${string}`,
    decimals: 18,
    /** The HYPE / stock pool the swap uses (fee in hundredths of a bip). Its price also values the stock in HYPE. */
    pool: { fee: 3000, tickSpacing: 60, hooks: "0x0000000000000000000000000000000000000000" as `0x${string}` },
    /** Optional USD feed for the stock. Without one, its USD price is the pool price times the HYPE price. */
    usdFeed: "" as `0x${string}` | "",
  },

  /**
   * Dividends are airdropped by the dev wallet: after claiming the creator fees on Montra, run `npm run distribute`
   * (see web/scripts/distribute.ts). It swaps the holders' HYPE share into the payout stock and pays it pro rata through
   * StockdripDisperse, sends the buyback share to the vault and burns it, and keeps (or forwards) the creator share.
   */
  dividends: {
    /** StockdripDisperse contract (contracts/script/DeployDisperse.s.sol). */
    disperse: "0x8261c03c91091aD82d6e765133DD59E7b3371Cd2" as `0x${string}` | "",
    /** StockdripSwap contract (deployed by the same script): HYPE in, payout stock out. */
    swap: "0x4c168664011F53A251034DD9CC233944E450188b" as `0x${string}` | "",
    disperseDeployBlock: 13913999,
    /** The wallet that claims Montra fees and runs the script. Only its payouts count on the site. */
    devWallet: "0xDe9d09B07410f94984c5c16EA1D6A4DA10437505" as `0x${string}` | "",
    /** Where the creator share goes. Empty = it stays in the dev wallet. */
    creatorWallet: "" as `0x${string}` | "",
    /** The token's launch block: the holder snapshot reads transfers from here. */
    tokenDeployBlock: 14569339,
    /** Never paid dividends (the burn address, the pool, the vault and the dev wallet are always left out). */
    exclude: [] as `0x${string}`[],
    /** Holders with fewer tokens than this are skipped (saves gas on dust wallets). */
    minHolderTokens: 1_000,
    /** Payouts smaller than this many payout-stock units are skipped (they stay in the dev wallet for next time). */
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

  /** Tokenized stocks on Elysium holders can vote for (the next payout stock or bonus drop). */
  stocks: [
    { symbol: "wNVDAx", name: "Wrapped NVIDIA xStock" },
    { symbol: "wSPYx", name: "Wrapped SP500 xStock" },
    { symbol: "wQQQx", name: "Wrapped Nasdaq xStock" },
    { symbol: "EQTSLA", name: "EQX Tokenized TSLA" },
    { symbol: "EQAAPL", name: "EQX Tokenized AAPL" },
    { symbol: "EQSPCX", name: "EQX Tokenized SPCX" },
    { symbol: "EQANT", name: "EQX Tokenized ANT" },
  ] as { symbol: StockSymbol; name: string }[],

  /** The holder vote: which stock gets the next Stockdrip pool or bonus treasury drop. */
  vote: {
    round: "round-1",
    question: "Which stock should Stockdrip pay out next, or use for a bonus drop?",
    /** Holders need at least this many tokens to vote (live mode). Votes are weighted by balance. */
    minTokens: 1,
  },

  links: {
    /** The site's own address: share cards and links on X point here. NEXT_PUBLIC_SITE_URL overrides it. */
    site: process.env.NEXT_PUBLIC_SITE_URL || "https://stocksdrip.fun",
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
