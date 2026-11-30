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
import {StockdripSwap} from "../../src/StockdripSwap.sol";
import {MockToken} from "../../test/BuybackAndBurnVault.t.sol";

/**
 * A whole Stockdrip setup on a local chain (anvil --chain-id 99901), for trying `npm run distribute` end to end:
 * PoolManager, the token paired with native HYPE in a 2% pool, a HYPE / wNVDAx 0.3% pool, the vault, the swap and
 * disperse contracts, holders, and a dev wallet holding claimed HYPE fees. Prints a JSON config for
 * STOCKDRIP_LOCAL_CONFIG.
 *
 *   anvil --chain-id 99901 --port 8611
 *   DEV=0x… HOLDERS=0x…,0x… forge script script/local/LocalScenario.s.sol --rpc-url http://127.0.0.1:8611 --broadcast --private-key <anvil key 0>
 */
contract LocalScenario is Script {
    // 1 HYPE = 0.425 wNVDAx: sqrt(0.425) * 2^96.
    uint160 constant STOCK_PRICE = 51650442762277840130286813184;
    uint160 constant ONE = 79228162514264337593543950336;

    PoolManager manager;
    PoolModifyLiquidityTest lp;
    MockToken coin;
    MockToken stock;
    BuybackAndBurnVault vault;
    StockdripDisperse disperse;
    StockdripSwap swapper;

    function run() external {
        address dev = vm.envAddress("DEV");
        address[] memory holders = vm.envAddress("HOLDERS", ",");
        vm.startBroadcast();
        address me = msg.sender;
        manager = new PoolManager(me);
        lp = new PoolModifyLiquidityTest(manager);
        coin = new MockToken("Stockdrip", "SDRIP");
        stock = new MockToken("Wrapped NVIDIA xStock", "wNVDAx");
        coin.mint(me, 1e30);
        stock.mint(me, 1e30);
        coin.approve(address(lp), type(uint256).max);
        stock.approve(address(lp), type(uint256).max);

        // The token's Montra-style pool: native HYPE / SDRIP at 2%, 1 SDRIP = 1 HYPE.
        PoolKey memory key = PoolKey({currency0: Currency.wrap(address(0)), currency1: Currency.wrap(address(coin)), fee: 20_000, tickSpacing: 200, hooks: IHooks(address(0))});
        manager.initialize(key, ONE);
        lp.modifyLiquidity{value: 50 ether}(key, ModifyLiquidityParams({tickLower: -887_200, tickUpper: 887_200, liquidityDelta: 40 ether, salt: 0}), "");

        // The payout pool: native HYPE / wNVDAx at 0.3%.
        PoolKey memory pay = PoolKey({currency0: Currency.wrap(address(0)), currency1: Currency.wrap(address(stock)), fee: 3000, tickSpacing: 60, hooks: IHooks(address(0))});
        manager.initialize(pay, STOCK_PRICE);
        lp.modifyLiquidity{value: 50 ether}(pay, ModifyLiquidityParams({tickLower: -887_220, tickUpper: 887_220, liquidityDelta: 30 ether, salt: 0}), "");

        vault = new BuybackAndBurnVault(
            IPoolManager(address(manager)),
            key,
            address(coin),
            me,
            BuybackAndBurnVault.Settings({threshold: 0.1 ether, maxBatch: 0, cooldown: 0, bountyBps: 0, bountyCap: 0, maxImpactBps: 500})
        );
        disperse = new StockdripDisperse();
        swapper = new StockdripSwap(IPoolManager(address(manager)), pay);

        // Holders: 1,000 / 2,000 / 3,000 … tokens; the last one holds dust below the minimum.
        for (uint256 i; i < holders.length; ++i) require(coin.transfer(holders[i], i + 1 == holders.length ? 10 ether : (i + 1) * 1000 ether));
        // The dev wallet has claimed 10 HYPE of creator fees (plus a little for gas).
        payable(dev).transfer(10.5 ether);
        vm.stopBroadcast();

        console2.log(_json(dev, me));
    }

    /// `deployer` keeps the leftover supply, so it's excluded from payouts like a team or LP wallet would be.
    function _json(address dev, address deployer) internal view returns (string memory j) {
        j = string.concat('{"addresses":{"token":"', vm.toString(address(coin)), '","buybackVault":"', vm.toString(address(vault)));
        j = string.concat(j, '","poolManager":"', vm.toString(address(manager)), '"},"dividends":{"disperse":"', vm.toString(address(disperse)));
        j = string.concat(j, '","swap":"', vm.toString(address(swapper)), '","devWallet":"', vm.toString(dev));
        j = string.concat(j, '","exclude":["', vm.toString(deployer), '"],"tokenDeployBlock":0,"minHolderTokens":100,"minPayout":0.000001,"batchSize":2},');
        j = string.concat(j, '"payout":{"address":"', vm.toString(address(stock)), '"}}');
    }
}
