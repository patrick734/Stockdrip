// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {SafeCast} from "@openzeppelin/contracts/utils/math/SafeCast.sol";
import {IPoolManager} from "@uniswap/v4-core/src/interfaces/IPoolManager.sol";
import {IHooks} from "@uniswap/v4-core/src/interfaces/IHooks.sol";
import {IUnlockCallback} from "@uniswap/v4-core/src/interfaces/callback/IUnlockCallback.sol";
import {PoolKey} from "@uniswap/v4-core/src/types/PoolKey.sol";
import {Currency} from "@uniswap/v4-core/src/types/Currency.sol";
import {BalanceDelta} from "@uniswap/v4-core/src/types/BalanceDelta.sol";
import {SwapParams} from "@uniswap/v4-core/src/types/PoolOperation.sol";
import {TickMath} from "@uniswap/v4-core/src/libraries/TickMath.sol";

/**
 * @title StockdripSwap
 * @notice Turns the holders' share of the creator fees (native HYPE) into the dividend stock (e.g. wNVDAx) before a
 *         payout round. Swaps exactly the HYPE sent through one fixed Uniswap v4 pool (native HYPE / stock), straight
 *         on the PoolManager, and sends the stock to `recipient`. HYPE the pool could not take is refunded.
 *         It has no owner and holds nothing between calls; anyone can use it.
 */
contract StockdripSwap is IUnlockCallback, ReentrancyGuard {
    using SafeERC20 for IERC20;

    IPoolManager public immutable poolManager;
    /// @notice The stock the HYPE is swapped into (the pool's currency1).
    address public immutable stock;
    uint24 public immutable fee;
    int24 public immutable tickSpacing;
    address public immutable hooks;

    event Swapped(address indexed sender, address indexed recipient, uint256 hypeIn, uint256 stockOut);

    error NotNativePool();
    error NotPoolManager();
    error ZeroAmount();
    error Expired();
    error Slippage(uint256 out, uint256 minOut);
    error RefundFailed();

    constructor(IPoolManager poolManager_, PoolKey memory key) {
        if (!key.currency0.isAddressZero() || Currency.unwrap(key.currency1) == address(0)) revert NotNativePool();
        poolManager = poolManager_;
        stock = Currency.unwrap(key.currency1);
        fee = key.fee;
        tickSpacing = key.tickSpacing;
        hooks = address(key.hooks);
    }

    /// @dev HYPE comes back only from the PoolManager (never in practice: the input is settled exactly).
    receive() external payable {
        if (msg.sender != address(poolManager)) revert NotPoolManager();
    }

    function poolKey() public view returns (PoolKey memory) {
        return PoolKey({
            currency0: Currency.wrap(address(0)),
            currency1: Currency.wrap(stock),
            fee: fee,
            tickSpacing: tickSpacing,
            hooks: IHooks(hooks)
        });
    }

    /// @notice Swaps all the HYPE sent for the stock, delivered to `recipient`. Simulate it first to get the quote.
    function swap(uint256 minOut, address recipient, uint256 deadline) external payable nonReentrant returns (uint256 out) {
        if (block.timestamp > deadline) revert Expired();
        if (msg.value == 0) revert ZeroAmount();
        (uint256 paid, uint256 got) = abi.decode(poolManager.unlock(abi.encode(msg.value, recipient)), (uint256, uint256));
        out = got;
        if (out < minOut) revert Slippage(out, minOut);
        if (paid < msg.value) {
            (bool ok,) = msg.sender.call{value: msg.value - paid}("");
            if (!ok) revert RefundFailed();
        }
        emit Swapped(msg.sender, recipient, paid, out);
    }

    function unlockCallback(bytes calldata data) external returns (bytes memory) {
        if (msg.sender != address(poolManager)) revert NotPoolManager();
        (uint256 amountIn, address recipient) = abi.decode(data, (uint256, address));
        BalanceDelta delta = poolManager.swap(
            poolKey(),
            SwapParams({zeroForOne: true, amountSpecified: -SafeCast.toInt256(amountIn), sqrtPriceLimitX96: TickMath.MIN_SQRT_PRICE + 1}),
            ""
        );
        int128 a0 = delta.amount0();
        int128 a1 = delta.amount1();
        // Signs are checked before each cast: HYPE is owed by us (negative), the stock is owed to us (positive).
        // forge-lint: disable-next-line(unsafe-typecast)
        uint256 paid = a0 < 0 ? uint256(uint128(-a0)) : 0;
        // forge-lint: disable-next-line(unsafe-typecast)
        uint256 got = a1 > 0 ? uint256(uint128(a1)) : 0;
        if (paid != 0) poolManager.settle{value: paid}();
        if (got != 0) poolManager.take(Currency.wrap(stock), recipient, got);
        return abi.encode(paid, got);
    }
}

