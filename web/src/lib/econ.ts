import { LAUNCH } from "@/config/launch";

/**
 * The fee split as shares of each trade, in percent. On the 2% tier: 0.4% Montra, and the 1.6% creator side split
 * 50 / 30 / 20 between holders, the buyback vault and the creator. Other tiers keep the same proportions (Montra's
 * cut stays 20% of the tier), which is an assumption the calculator states.
 */
export function feeBreakdown(tierPct: number = LAUNCH.fees.poolTierPct) {
  const montraShare = LAUNCH.fees.montraPct / LAUNCH.fees.poolTierPct;
  const montra = tierPct * montraShare;
  const creatorSide = tierPct - montra;
  const { holders, buyback, creator } = LAUNCH.fees.split;
  return {
    tier: tierPct,
    montra,
    holders: (creatorSide * holders) / 100,
    buyback: (creatorSide * buyback) / 100,
    creator: (creatorSide * creator) / 100,
  };
}

export type Projection = {
  dividendsUsd: { day: number; week: number; month: number };
  dividendShares: { day: number; week: number; month: number };
  burnMonthTokens: number;
  burnMonthPctSupply: number;
};

/**
 * What a holder with `holdingPct` of the supply earns at `dailyVolumeUsd`, and how much supply the buyback burns
 * in a month. Dividends are pro rata to holdings among all holders (an approximation of Montra's Holder Rewards).
 */
export function project(p: { holdingPct: number; dailyVolumeUsd: number; tierPct: number; stockUsd: number; tokenUsd: number; totalSupply: number }): Projection {
  const f = feeBreakdown(p.tierPct);
  const holdersDayUsd = (p.dailyVolumeUsd * f.holders) / 100;
  const mineDay = holdersDayUsd * (p.holdingPct / 100);
  const buybackMonthUsd = ((p.dailyVolumeUsd * f.buyback) / 100) * 30;
  const burnMonthTokens = p.tokenUsd > 0 ? buybackMonthUsd / p.tokenUsd : 0;
  const shares = (x: number) => (p.stockUsd > 0 ? x / p.stockUsd : 0);
  return {
    dividendsUsd: { day: mineDay, week: mineDay * 7, month: mineDay * 30 },
    dividendShares: { day: shares(mineDay), week: shares(mineDay * 7), month: shares(mineDay * 30) },
    burnMonthTokens,
    burnMonthPctSupply: p.totalSupply > 0 ? (burnMonthTokens / p.totalSupply) * 100 : 0,
  };
}
