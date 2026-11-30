import { encodeAbiParameters, keccak256, type Address, type Hex } from "viem";

const POOLS_SLOT = 6n; // Uniswap v4 PoolManager: mapping(PoolId => Pool.State) _pools
const Q96 = 2 ** 96;
const ZERO = "0x0000000000000000000000000000000000000000";

/** A Uniswap v4 pool id: keccak256(abi.encode(PoolKey)). */
export function poolId(key: { currency0: Address; currency1: Address; fee: number; tickSpacing: number; hooks: Address }): Hex {
  return keccak256(
    encodeAbiParameters(
      [{ type: "address" }, { type: "address" }, { type: "uint24" }, { type: "int24" }, { type: "address" }],
      [key.currency0, key.currency1, key.fee, key.tickSpacing, key.hooks],
    ),
  );
}

/** Storage slot holding a pool's slot0 (sqrtPriceX96 in the low 160 bits), for PoolManager.extsload. */
export function slot0Slot(id: Hex): Hex {
  return keccak256(encodeAbiParameters([{ type: "bytes32" }, { type: "uint256" }], [id, POOLS_SLOT]));
}

/** currency1 per currency0, in whole units, from a raw slot0 word. Null for an uninitialised pool. */
export function price1per0(raw: Hex, d0: number, d1: number): number | null {
  const sqrt = Number(BigInt(raw) & ((1n << 160n) - 1n)) / Q96;
  const p = sqrt * sqrt * 10 ** (d0 - d1);
  return p > 0 ? p : null;
}

/** The native HYPE / stock pool the payout swap uses (HYPE, address zero, always sorts first). */
export function payoutPoolId(stock: Address, pool: { fee: number; tickSpacing: number; hooks: Address }): Hex {
  return poolId({ currency0: ZERO, currency1: stock, fee: pool.fee, tickSpacing: pool.tickSpacing, hooks: pool.hooks });
}
