// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Script, console2} from "forge-std/Script.sol";
import {IPoolManager} from "@uniswap/v4-core/src/interfaces/IPoolManager.sol";
import {IHooks} from "@uniswap/v4-core/src/interfaces/IHooks.sol";
import {PoolKey} from "@uniswap/v4-core/src/types/PoolKey.sol";
import {PoolIdLibrary} from "@uniswap/v4-core/src/types/PoolId.sol";
import {Currency} from "@uniswap/v4-core/src/types/Currency.sol";
import {StateLibrary} from "@uniswap/v4-core/src/libraries/StateLibrary.sol";
import {StockdripDisperse} from "../src/StockdripDisperse.sol";
import {StockdripSwap} from "../src/StockdripSwap.sol";

/**
 * Deploys the payout contracts on Elysium mainnet: StockdripDisperse (pays holders) and StockdripSwap (turns the
 * holders' HYPE share into the dividend stock first). Both can go out before the token launches.
 *
 *   forge script script/DeployDisperse.s.sol --rpc-url elysium --broadcast --account deployer
 *
 * The swap pool defaults to native HYPE / wNVDAx at 0.3% (the deepest one on Elysium). Override with
 * PAYOUT_STOCK, PAYOUT_POOL_FEE, PAYOUT_POOL_SPACING and PAYOUT_POOL_HOOKS.
 */
contract DeployDisperse is Script {
    using PoolIdLibrary for PoolKey;
    using StateLibrary for IPoolManager;

    address constant POOL_MANAGER = 0xE2e105d3F7209A9DA11f83cCf3E7398a753823F1;
    address constant WNVDAX = 0x11265018bF2d5a99fb71EFaE73aD670203C1dF44;

    function run() external returns (StockdripDisperse d, StockdripSwap s) {
        if (block.chainid != 99901 && !vm.envOr("ALLOW_OTHER_CHAIN", false)) revert("Not Elysium mainnet (chain 99901)");
        IPoolManager pm = IPoolManager(vm.envOr("POOL_MANAGER", POOL_MANAGER));
        PoolKey memory key = PoolKey({
            currency0: Currency.wrap(address(0)),
            currency1: Currency.wrap(vm.envOr("PAYOUT_STOCK", WNVDAX)),
            fee: uint24(vm.envOr("PAYOUT_POOL_FEE", uint256(3000))),
            tickSpacing: int24(int256(vm.envOr("PAYOUT_POOL_SPACING", uint256(60)))),
            hooks: IHooks(vm.envOr("PAYOUT_POOL_HOOKS", address(0)))
        });
        (uint160 sqrtPrice,,,) = pm.getSlot0(key.toId());
        if (sqrtPrice == 0) revert("The HYPE / stock swap pool does not exist: check PAYOUT_* settings");
        if (pm.getLiquidity(key.toId()) == 0) revert("The HYPE / stock swap pool has no liquidity");

        vm.startBroadcast();
        d = new StockdripDisperse();
        s = new StockdripSwap(pm, key);
        vm.stopBroadcast();
        console2.log("StockdripDisperse:", address(d));
        console2.log("StockdripSwap:    ", address(s));
        console2.log("Deployed at block (approx):", block.number);
        console2.log("Paste into web/src/config/launch.ts: dividends.disperse, dividends.swap and dividends.disperseDeployBlock");
    }
}
