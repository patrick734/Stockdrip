// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {PoolManager} from "@uniswap/v4-core/src/PoolManager.sol";
import {PoolKey} from "@uniswap/v4-core/src/types/PoolKey.sol";
import {Currency} from "@uniswap/v4-core/src/types/Currency.sol";
import {IHooks} from "@uniswap/v4-core/src/interfaces/IHooks.sol";
import {Deploy} from "../script/Deploy.s.sol";
import {BuybackAndBurnVault} from "../src/BuybackAndBurnVault.sol";
import {MockToken} from "./BuybackAndBurnVault.t.sol";

/// Runs the real deploy script against a local PoolManager with an initialized pool.
contract DeployScriptTest is Test {
    PoolManager manager;
    MockToken coin;
    MockToken stock;
    address owner = makeAddr("owner");

    function setUp() public {
        manager = new PoolManager(address(this));
        coin = new MockToken("Coin", "COIN");
        stock = new MockToken("Stock", "NVDA");
        (address a, address b) = address(coin) < address(stock) ? (address(coin), address(stock)) : (address(stock), address(coin));
        manager.initialize(
            PoolKey({currency0: Currency.wrap(a), currency1: Currency.wrap(b), fee: 20_000, tickSpacing: 200, hooks: IHooks(address(0))}),
            79228162514264337593543950336
        );
        // Setting env vars is how the real deploy script is fed in a test.
        // forge-lint: disable-start(unsafe-cheatcode)
        vm.setEnv("ALLOW_OTHER_CHAIN", "true");
        vm.setEnv("POOL_MANAGER", vm.toString(address(manager)));
        vm.setEnv("TOKEN", vm.toString(address(coin)));
        vm.setEnv("QUOTE", vm.toString(address(stock)));
        vm.setEnv("POOL_FEE", "20000");
        vm.setEnv("TICK_SPACING", "200");
        vm.setEnv("HOOKS", vm.toString(address(0)));
        vm.setEnv("OWNER", vm.toString(owner));
        vm.setEnv("THRESHOLD", "500000000000000000");
        vm.setEnv("BOUNTY_BPS", "50");
        vm.setEnv("MAX_IMPACT_BPS", "300");
        // forge-lint: disable-end(unsafe-cheatcode)
    }

    function test_deploysAVaultForTheKey() public {
        BuybackAndBurnVault vault = new Deploy().run();
        assertEq(vault.token(), address(coin));
        assertEq(vault.quote(), address(stock));
        assertEq(vault.owner(), owner);
        assertEq(vault.threshold(), 0.5 ether);
        assertEq(vault.bountyBps(), 50);
        assertEq(vault.maxImpactBps(), 300);
        assertEq(vault.poolKey().fee, 20_000);
    }

    function test_refusesAKeyThatIsNotAPool() public {
        // forge-lint: disable-next-line(unsafe-cheatcode)
        vm.setEnv("POOL_FEE", "10000");
        Deploy d = new Deploy();
        vm.expectRevert(bytes("No initialized pool for this key: check POOL_FEE, TICK_SPACING and HOOKS (script/find-pool.sh)"));
        d.run();
    }
}
