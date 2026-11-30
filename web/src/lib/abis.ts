import { parseAbi, parseAbiItem } from "viem";

export { vaultAbi } from "./vault-abi";

export const erc20Abi = parseAbi([
  "function balanceOf(address) view returns (uint256)",
  "function totalSupply() view returns (uint256)",
  "function decimals() view returns (uint8)",
  "function symbol() view returns (string)",
]);

/** Chainlink-style price feed. */
export const feedAbi = parseAbi([
  "function decimals() view returns (uint8)",
  "function latestRoundData() view returns (uint80, int256, uint256, uint256, uint80)",
]);

/** The two PoolManager pieces the site reads: raw storage (pool price) and the Swap event (volume). */
export const poolManagerAbi = parseAbi([
  "function extsload(bytes32 slot) view returns (bytes32)",
  "event Swap(bytes32 indexed id, address indexed sender, int128 amount0, int128 amount1, uint160 sqrtPriceX96, uint128 liquidity, int24 tick, uint24 fee)",
]);

export const burnEvent = parseAbiItem(
  "event Burn(uint256 indexed id, address indexed caller, uint256 quoteSpent, uint256 tokensBurned, uint256 bounty, uint256 timestamp)",
);

/** StockdripDisperse: the dividend payouts. */
export const disperseAbi = parseAbi([
  "function disperse(address asset, address[] to, uint256[] amounts, uint256 round)",
  "function disperseNative(address[] to, uint256[] amounts, uint256 round) payable",
  "event Round(uint256 indexed round, address indexed operator, address indexed asset, uint256 total, uint256 recipients)",
  "event Paid(uint256 indexed round, address indexed operator, address indexed to, address asset, uint256 amount)",
]);
export const roundEvent = disperseAbi[2];
export const paidEvent = disperseAbi[3];

export const transferEvent = parseAbiItem("event Transfer(address indexed from, address indexed to, uint256 value)");

export const erc20WriteAbi = parseAbi([
  "function approve(address spender, uint256 amount) returns (bool)",
  "function allowance(address owner, address spender) view returns (uint256)",
  "function transfer(address to, uint256 amount) returns (bool)",
]);

/** StockdripSwap: turns the holders' HYPE share into the payout stock. */
export const swapAbi = parseAbi([
  "function swap(uint256 minOut, address recipient, uint256 deadline) payable returns (uint256 out)",
  "function stock() view returns (address)",
  "event Swapped(address indexed sender, address indexed recipient, uint256 hypeIn, uint256 stockOut)",
]);
