// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Script, console2} from "forge-std/Script.sol";
import {PoolManager} from "@uniswap/v4-core/src/PoolManager.sol";
import {IPoolManager} from "@uniswap/v4-core/src/interfaces/IPoolManager.sol";
import {IHooks} from "@uniswap/v4-core/src/interfaces/IHooks.sol";
import {PoolKey} from "@uniswap/v4-core/src/types/PoolKey.sol";
import {Currency} from "@uniswap/v4-core/src/types/Currency.sol";
import {ModifyLiquidityParams} from "@uniswap/v4-core/src/types/PoolOperation.sol";
import {PoolModifyLiquidityTest} from "@uniswap/v4-core/src/test/PoolModifyLiquidityTest.sol";
import {BuybackAndBurnVault} from "../../src/BuybackAndBurnVault.sol";
import {StockdripDisperse} from "../../src/StockdripDisperse.sol";
import {MockToken} from "../../test/BuybackAndBurnVault.t.sol";

/**
 * A whole Stockdrip setup on a local chain (anvil --chain-id 99901), for trying `npm run distribute` end to end:
 * PoolManager, the token and a stock, a 2% pool with liquidity, the vault, the disperse contract, holders, and a
 * dev wallet holding claimed fees. Prints a JSON config for STOCKDRIP_LOCAL_CONFIG.
 *
 *   anvil --chain-id 99901 --port 8611
 *   forge script script/local/LocalScenario.s.sol --rpc-url http://127.0.0.1:8611 --broadcast --private-key <anvil key 0>
 */
contract LocalScenario is Script {
    function run() external {
        address dev = vm.envAddress("DEV");
        address[] memory holders = vm.envAddress("HOLDERS", ",");
        vm.startBroadcast();
        address me = msg.sender;
        PoolManager manager = new PoolManager(me);
        PoolModifyLiquidityTest lp = new PoolModifyLiquidityTest(manager);
        MockToken coin = new MockToken("Stockdrip", "SDRIP");
        MockToken stock = new MockToken("Tokenized NVDA", "NVDA");
        (address a, address b) = address(coin) < address(stock) ? (address(coin), address(stock)) : (address(stock), address(coin));
        PoolKey memory key = PoolKey({currency0: Currency.wrap(a), currency1: Currency.wrap(b), fee: 20_000, tickSpacing: 200, hooks: IHooks(address(0))});
        manager.initialize(key, 79228162514264337593543950336);
        coin.mint(me, 1e30);
        stock.mint(me, 1e30);
        coin.approve(address(lp), type(uint256).max);
        stock.approve(address(lp), type(uint256).max);
        lp.modifyLiquidity(key, ModifyLiquidityParams({tickLower: -887_200, tickUpper: 887_200, liquidityDelta: 1e22, salt: 0}), "");

        BuybackAndBurnVault vault = new BuybackAndBurnVault(
            IPoolManager(address(manager)),
            key,
            address(coin),
            me,
            BuybackAndBurnVault.Settings({threshold: 0.1 ether, maxBatch: 0, cooldown: 0, bountyBps: 0, bountyCap: 0, maxImpactBps: 500})
        );
        StockdripDisperse disperse = new StockdripDisperse();

        // Holders: 1,000 / 2,000 / 3,000 … tokens; the last one holds dust below the minimum.
        for (uint256 i; i < holders.length; ++i) require(coin.transfer(holders[i], i + 1 == holders.length ? 10 ether : (i + 1) * 1000 ether));
        // The dev wallet has claimed 10 NVDA of creator fees, and has HYPE for gas.
        stock.mint(dev, 10 ether);
        payable(dev).transfer(1 ether);
        vm.stopBroadcast();

        string memory j = string.concat('{"addresses":{"token":"', vm.toString(address(coin)), '","buybackVault":"', vm.toString(address(vault)));
        j = string.concat(j, '","poolManager":"', vm.toString(address(manager)), '"},"dividends":{"disperse":"', vm.toString(address(disperse)));
        j = string.concat(j, '","devWallet":"', vm.toString(dev), '","tokenDeployBlock":0,"minHolderTokens":100,"minPayout":0.000001,"batchSize":2},');
        j = string.concat(j, '"stock":"', vm.toString(address(stock)), '"}');
        console2.log(j);
    }
}
