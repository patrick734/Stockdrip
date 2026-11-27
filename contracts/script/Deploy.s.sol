// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Script, console2} from "forge-std/Script.sol";
import {IPoolManager} from "@uniswap/v4-core/src/interfaces/IPoolManager.sol";
import {IHooks} from "@uniswap/v4-core/src/interfaces/IHooks.sol";
import {PoolKey} from "@uniswap/v4-core/src/types/PoolKey.sol";
import {PoolId, PoolIdLibrary} from "@uniswap/v4-core/src/types/PoolId.sol";
import {Currency} from "@uniswap/v4-core/src/types/Currency.sol";
import {StateLibrary} from "@uniswap/v4-core/src/libraries/StateLibrary.sol";
import {SafeCast} from "@openzeppelin/contracts/utils/math/SafeCast.sol";
import {BuybackAndBurnVault} from "../src/BuybackAndBurnVault.sol";

/**
 * Deploys the BuybackAndBurnVault for one launched Montra token on Elysium mainnet (chain 99901).
 *
 * Reads deploy.env (see deploy.env.example). The pool key must be the exact key of the token's Montra pool:
 * `script/find-pool.sh` prints it from the launch transaction. Before sending anything the script checks that the
 * chain is Elysium, that the PoolManager has code, and that the key matches an initialized pool.
 *
 *   forge script script/Deploy.s.sol --rpc-url elysium --broadcast --account deployer
 */
contract Deploy is Script {
    using PoolIdLibrary for PoolKey;
    using StateLibrary for IPoolManager;

    uint256 constant ELYSIUM = 99901;
    /// Uniswap v4 PoolManager on Elysium mainnet (override with POOL_MANAGER).
    address constant ELYSIUM_POOL_MANAGER = 0xE2e105d3F7209A9DA11f83cCf3E7398a753823F1;

    function run() external returns (BuybackAndBurnVault vault) {
        if (block.chainid != ELYSIUM && !vm.envOr("ALLOW_OTHER_CHAIN", false)) revert("Not Elysium mainnet (chain 99901)");

        IPoolManager manager = IPoolManager(vm.envOr("POOL_MANAGER", ELYSIUM_POOL_MANAGER));
        require(address(manager).code.length > 0, "No PoolManager at POOL_MANAGER");

        address token = vm.envAddress("TOKEN");
        address quote = vm.envOr("QUOTE", address(0)); // 0x0 = native HYPE
        (address c0, address c1) = token < quote ? (token, quote) : (quote, token);
        PoolKey memory key = PoolKey({
            currency0: Currency.wrap(c0),
            currency1: Currency.wrap(c1),
            fee: SafeCast.toUint24(vm.envUint("POOL_FEE")),
            tickSpacing: SafeCast.toInt24(vm.envInt("TICK_SPACING")),
            hooks: IHooks(vm.envOr("HOOKS", address(0)))
        });
        (uint160 sqrtPrice,,,) = manager.getSlot0(key.toId());
        require(sqrtPrice != 0, "No initialized pool for this key: check POOL_FEE, TICK_SPACING and HOOKS (script/find-pool.sh)");

        BuybackAndBurnVault.Settings memory s = BuybackAndBurnVault.Settings({
            threshold: vm.envUint("THRESHOLD"),
            maxBatch: vm.envOr("MAX_BATCH", uint256(0)),
            cooldown: SafeCast.toUint32(vm.envOr("COOLDOWN", uint256(0))),
            bountyBps: SafeCast.toUint16(vm.envOr("BOUNTY_BPS", uint256(50))),
            bountyCap: vm.envOr("BOUNTY_CAP", uint256(0)),
            maxImpactBps: SafeCast.toUint16(vm.envOr("MAX_IMPACT_BPS", uint256(300)))
        });
        address owner = vm.envAddress("OWNER");

        vm.startBroadcast();
        vault = new BuybackAndBurnVault(manager, key, token, owner, s);
        vm.stopBroadcast();

        console2.log("BuybackAndBurnVault:", address(vault));
        console2.log("Pool id:");
        console2.logBytes32(PoolId.unwrap(key.toId()));
        console2.log("Deployed at block (approx):", block.number);
        console2.log("");
        console2.log("Paste into web/src/config/launch.ts:");
        console2.log("  buybackVault:", address(vault));
        console2.log("  vaultDeployBlock:", block.number);
        console2.log("Then set the vault as the 30% Buyback & Burn slot in the Montra Fee Splitter.");
    }
}
