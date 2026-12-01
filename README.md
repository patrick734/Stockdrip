# Stockdrip ($SDRIP)

Hold the coin. Earn tokenized stocks + auto buyback & burn on every Montra trade.

Stockdrip is a Montra Markets token on **Elysium mainnet** (Kinetiq's Hyperliquid L2, chain 99901), paired with native
HYPE. Every trade pays a 2% fee in HYPE: Montra keeps 0.4%, and the 1.6% creator side goes to the dev wallet. Each
**payout round** (one terminal command) splits the HYPE the dev wallet claimed:

| Share | Where it goes | How |
|---|---|---|
| 50% | Holders, in wNVDAx | Swapped into wNVDAx through `StockdripSwap`, then airdropped pro rata through `StockdripDisperse`; every payment logged on-chain |
| 30% | Buyback & burn | Sent to `BuybackAndBurnVault`, which buys $SDRIP in the Montra pool and sends all of it to `0x…dEaD` |
| 20% | Creator | Stays in the dev wallet, or goes to a separate creator wallet |

| Folder | What's in it |
|---|---|
| `contracts/` | Foundry: `BuybackAndBurnVault`, `StockdripSwap`, `StockdripDisperse`, tests, deploy and verify scripts |
| `web/` | Next.js site: dashboard, `/welcome`, `/docs`, `/terms`, `/privacy`; and `scripts/distribute.ts`, the payout round |

## The contracts

**BuybackAndBurnVault** receives native HYPE (or a token quote) and, once its balance reaches the threshold, anyone can call
`triggerBurn(minTokensOut)`. It swaps through the Uniswap v4 PoolManager directly (unlock → swap → settle → take), and
the bought tokens go from the pool straight to the burn address. Guards on every burn:

- `minTokensOut` from the caller (the site and the script quote it from a simulation right before sending),
- `maxImpactBps`: the swap stops at that price move; the rest waits for the next burn,
- a pool hook can never make the vault pay more than the batch, plus `maxBatch` and `cooldown`,
- an optional caller bounty (at most 1%, with a cap), so anyone is paid to run burns from the site.

The owner (use a multisig) can tune those settings within hard limits and rescue unrelated tokens, but can **never**
withdraw the HYPE or $SDRIP. `renounceOwnership()` makes the settings permanent.

**StockdripSwap** turns HYPE into the payout stock: it swaps exactly the HYPE sent through one fixed native HYPE /
stock Uniswap v4 pool (by default HYPE / wNVDAx at 0.3%, the deepest on Elysium), straight on the PoolManager, with a
minimum out and a deadline, and refunds any HYPE the pool couldn't take. No owner, holds nothing between calls.

**StockdripDisperse** pays many holders in one transaction, from the sender's wallet straight to each holder. It holds
nothing and has no owner; the site only counts payouts sent by the configured dev wallet.

## Tests

```bash
cd contracts && npm install && forge test        # 44 tests, against a real Uniswap v4 PoolManager
cd ../web && npm install && npm run typecheck && npm run build
```

The vault tests run real v4 swaps: the quote as either currency, native HYPE, a pool with a fee-taking hook, threshold,
cooldown, bounty and cap, slippage, batch and impact limits, owner limits, rescue, the fee source, and a fuzz test.

The swap tests cover delivery to the recipient, a simulated quote matching the real swap, slippage, deadline, the
refund on a thin pool, and a fuzz test.

To run a whole payout round on a local chain (HYPE pool, HYPE / wNVDAx pool, holders, dev wallet, vault, swap, disperse), see
`contracts/script/local/LocalScenario.s.sol`; `npm run distribute` reads its addresses from `STOCKDRIP_LOCAL_CONFIG`.

## Launch runbook

Commands run from `contracts/` unless noted. Keep keys in Foundry's encrypted keystore, never in files:

```bash
cast wallet import deployer --interactive
```

1. **Launch $SDRIP on Montra** paired with HYPE, on the 2% tier, with the creator fees going to the dev wallet.
2. **Find the pool key** from the launch transaction:
   ```bash
   cp deploy.env.example deploy.env      # then fill TOKEN and OWNER (QUOTE is already native HYPE)
   ./script/find-pool.sh <launch tx hash> # prints POOL_FEE, TICK_SPACING, HOOKS for deploy.env
   ```
3. **Deploy and verify the vault.** The script refuses to deploy unless the key matches an initialized pool:
   ```bash
   set -a; . ./deploy.env; set +a
   forge script script/Deploy.s.sol --rpc-url elysium --broadcast --account deployer
   ./script/verify.sh <vault address>
   ```
4. **Deploy and verify the payout contracts** (swap + disperse; these can go out before the token launches):
   ```bash
   forge script script/DeployDisperse.s.sol --rpc-url elysium --broadcast --account deployer
   ./script/verify.sh disperse <disperse address>
   ./script/verify.sh swap <swap address>
   ```
5. **Fill in `web/src/config/launch.ts`**:
   - `addresses`: the token, the vault and `vaultDeployBlock`, and `teamLock` if there is one;
   - `dividends`: `disperse`, `swap`, `disperseDeployBlock`, `devWallet`, `tokenDeployBlock`, and any wallets to leave out of
     dividends (`exclude`, for example team or treasury wallets);
   - `quote`: a HYPE price source (`usdFeed`, or a `referenceUsd` that the site labels as a reference price);
   - `payout`: already wNVDAx and its pool; change it only to pay in another stock (then redeploy the swap with
     `PAYOUT_STOCK`, `PAYOUT_POOL_FEE`, `PAYOUT_POOL_SPACING` and `PAYOUT_POOL_HOOKS`);
   - `links`: the site (`https://stocksdrip.fun`, used for share cards on X), Titan Locker, X and Telegram (the Terms
     and Privacy pages point people to your X account).

   The site goes live (on-chain numbers, burns, payouts) as soon as the token and vault addresses are set.
6. **Put the site online.**
   - **On a VPS:** `cd web && npm ci && npm run build && npm start`.
   - **On Vercel:** set `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` so votes persist; without them, votes
     go to `web/.data/votes.json`.
   - **Domain:** add `stocksdrip.fun` (and `www`) to the Vercel project and point the DNS at Vercel.
   - **RPC:** optionally set `ELYSIUM_RPC_URL` to a private RPC.
7. **Run a payout round** whenever fees have built up. Claim the creator fees on Montra into the dev wallet first, then
   run:
   ```bash
   cd web
   npm run distribute -- --dry-run      # the plan: amounts, holders, batches. Nothing sent.
   npm run distribute                   # asks for the dev wallet key (hidden), then for YES
   ```
   The script:
   - snapshots holders from the token's transfer history and re-reads every balance on-chain;
   - leaves out the burn address, the pool, the vault, the dev wallet and anything in `exclude`;
   - swaps the holders' HYPE into wNVDAx (fresh quote, 1% slippage limit) and pays them in batches;
   - sends the buyback share to the vault and burns it with a fresh quote;
   - forwards the creator share if `creatorWallet` is set.

   Progress is saved to `web/payouts/<round>.json`. If a round stops part-way, run
   `npm run distribute -- --resume <round>`; a sent swap or batch is checked, never sent twice.

## Not verified from here

Montra's documentation site couldn't be reached from the build environment. The Montra-specific details are settings
in the config rather than assumptions in the code:
- the pool key (from `find-pool.sh`);
- the stock's address and price source;
- the wallets to exclude.

Before the first real payout:
- run `--dry-run` on mainnet;
- run one small burn, to see how Montra's pool hook behaves with the vault's swap.

The Uniswap v4 PoolManager address on Elysium (`0xE2e1…23F1`) comes from earlier Elysium work, and the deploy script
checks it has code and the pool exists before deploying.
