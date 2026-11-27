// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Script, console2} from "forge-std/Script.sol";
import {DiviBurnDisperse} from "../src/DiviBurnDisperse.sol";

/**
 * Deploys DiviBurnDisperse (the dividend payout contract the distribute script uses) on Elysium mainnet.
 *
 *   forge script script/DeployDisperse.s.sol --rpc-url elysium --broadcast --account deployer
 */
contract DeployDisperse is Script {
    function run() external returns (DiviBurnDisperse d) {
        if (block.chainid != 99901 && !vm.envOr("ALLOW_OTHER_CHAIN", false)) revert("Not Elysium mainnet (chain 99901)");
        vm.startBroadcast();
        d = new DiviBurnDisperse();
        vm.stopBroadcast();
        console2.log("DiviBurnDisperse:", address(d));
        console2.log("Deployed at block (approx):", block.number);
        console2.log("Paste into web/src/config/launch.ts: dividends.disperse and dividends.disperseDeployBlock");
    }
}
