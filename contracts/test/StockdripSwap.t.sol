// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {SafeCast} from "@openzeppelin/contracts/utils/math/SafeCast.sol";
import {PoolManager} from "@uniswap/v4-core/src/PoolManager.sol";
import {IHooks} from "@uniswap/v4-core/src/interfaces/IHooks.sol";
import {PoolKey} from "@uniswap/v4-core/src/types/PoolKey.sol";
import {Currency} from "@uniswap/v4-core/src/types/Currency.sol";
import {ModifyLiquidityParams} from "@uniswap/v4-core/src/types/PoolOperation.sol";
import {PoolModifyLiquidityTest} from "@uniswap/v4-core/src/test/PoolModifyLiquidityTest.sol";
import {StockdripSwap} from "../src/StockdripSwap.sol";

contract SwapStock is ERC20 {
    constructor() ERC20("Wrapped NVIDIA xStock", "wNVDAx") {}

    function mint(address to, uint256 amount) external {
        _mint(to, amount);
    }
}

contract StockdripSwapTest is Test {
    // 1 HYPE = 0.425 wNVDAx, roughly the live Elysium pool: sqrt(0.425) * 2^96.
    uint160 constant SQRT_PRICE = 51650442762277840130286813184;

    PoolManager manager;
    PoolModifyLiquidityTest lp;
    SwapStock stock;
    PoolKey key;
    StockdripSwap swapper;
    address dev = makeAddr("dev");

    function setUp() public {
        manager = new PoolManager(address(this));
        lp = new PoolModifyLiquidityTest(manager);
        stock = new SwapStock();
        key = _pool(-887_220, 887_220, 1e21);
        swapper = new StockdripSwap(manager, key);
        vm.deal(dev, 1_000 ether);
    }

    receive() external payable {}

    function _pool(int24 lower, int24 upper, uint256 liquidity) internal returns (PoolKey memory k) {
        k = PoolKey({currency0: Currency.wrap(address(0)), currency1: Currency.wrap(address(stock)), fee: 3000, tickSpacing: 60, hooks: IHooks(address(0))});
        manager.initialize(k, SQRT_PRICE);
        stock.mint(address(this), 1e30);
        stock.approve(address(lp), type(uint256).max);
        vm.deal(address(this), 1e27);
        lp.modifyLiquidity{value: 1e26}(
            k, ModifyLiquidityParams({tickLower: lower, tickUpper: upper, liquidityDelta: SafeCast.toInt256(liquidity), salt: 0}), ""
        );
    }

    function test_swapsHypeForTheStock_toTheRecipient() public {
        address holderPool = makeAddr("payout wallet");
        vm.prank(dev);
        uint256 out = swapper.swap{value: 10 ether}(0, holderPool, block.timestamp);
        assertEq(stock.balanceOf(holderPool), out);
        // 10 HYPE * 0.425, less the 0.3% pool fee and a little price impact.
        assertApproxEqRel(out, 4.2375 ether, 0.01e18);
        assertEq(address(swapper).balance, 0, "holds no HYPE");
        assertEq(stock.balanceOf(address(swapper)), 0, "holds no stock");
    }

    function test_simulatedQuoteMatchesTheSwap() public {
        uint256 snap = vm.snapshotState();
        vm.prank(dev);
        uint256 quoted = swapper.swap{value: 3 ether}(0, dev, block.timestamp);
        vm.revertToState(snap);
        vm.prank(dev);
        uint256 out = swapper.swap{value: 3 ether}(quoted, dev, block.timestamp);
        assertEq(out, quoted);
    }

    function test_revert_slippage() public {
        vm.prank(dev);
        vm.expectRevert();
        swapper.swap{value: 1 ether}(1 ether, dev, block.timestamp); // 1 HYPE can't buy 1 wNVDAx at 0.425
    }

    function test_revert_expiredAndZero() public {
        vm.startPrank(dev);
        vm.expectRevert(StockdripSwap.Expired.selector);
        swapper.swap{value: 1 ether}(0, dev, block.timestamp - 1);
        vm.expectRevert(StockdripSwap.ZeroAmount.selector);
        swapper.swap(0, dev, block.timestamp);
        vm.stopPrank();
    }

    function test_refundsHypeThePoolCouldNotTake() public {
        // A thin pool with liquidity only near the price: a big swap runs out of it and stops early.
        manager = new PoolManager(address(this));
        lp = new PoolModifyLiquidityTest(manager);
        PoolKey memory thin = _pool(-9000, -7020, 1e18);
        StockdripSwap s = new StockdripSwap(manager, thin);
        uint256 before = dev.balance;
        vm.prank(dev);
        uint256 out = s.swap{value: 500 ether}(0, dev, block.timestamp);
        uint256 spent = before - dev.balance;
        assertGt(out, 0);
        assertLt(spent, 500 ether, "unused HYPE came back");
        assertEq(address(s).balance, 0);
    }

    function test_onlyNativeHypePools() public {
        PoolKey memory bad = key;
        bad.currency0 = Currency.wrap(address(stock));
        bad.currency1 = Currency.wrap(address(0));
        vm.expectRevert(StockdripSwap.NotNativePool.selector);
        new StockdripSwap(manager, bad);
    }

    function test_rejectsStrayHypeAndForeignCallbacks() public {
        vm.prank(dev);
        (bool ok,) = address(swapper).call{value: 1 ether}("");
        assertFalse(ok);
        vm.expectRevert(StockdripSwap.NotPoolManager.selector);
        swapper.unlockCallback(abi.encode(uint256(1), dev));
    }

    function testFuzz_swapDeliversExactlyWhatItReports(uint96 raw) public {
        uint256 amount = bound(uint256(raw), 1e12, 100 ether);
        vm.prank(dev);
        uint256 out = swapper.swap{value: amount}(0, dev, block.timestamp);
        assertEq(stock.balanceOf(dev), out);
        assertEq(address(swapper).balance, 0);
    }
}
