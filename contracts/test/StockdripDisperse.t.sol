// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test, Vm} from "forge-std/Test.sol";
import {StockdripDisperse} from "../src/StockdripDisperse.sol";
import {MockToken} from "./BuybackAndBurnVault.t.sol";

contract RejectsHype {
    receive() external payable {
        revert("no");
    }
}

contract StockdripDisperseTest is Test {
    StockdripDisperse disperse;
    MockToken stock;
    address dev = makeAddr("dev");

    function setUp() public {
        disperse = new StockdripDisperse();
        stock = new MockToken("Tokenized NVDA", "NVDA");
        stock.mint(dev, 200 ether);
        vm.prank(dev);
        stock.approve(address(disperse), type(uint256).max);
    }

    function _holders(uint256 n) internal returns (address[] memory to, uint256[] memory amounts) {
        to = new address[](n);
        amounts = new uint256[](n);
        for (uint256 i; i < n; ++i) {
            to[i] = makeAddr(string(abi.encodePacked("holder", vm.toString(i))));
            amounts[i] = (i + 1) * 0.01 ether;
        }
    }

    function test_paysEveryHolderFromTheSender() public {
        (address[] memory to, uint256[] memory amounts) = _holders(150);
        vm.recordLogs();
        vm.prank(dev);
        disperse.disperse(stock, to, amounts, 7);
        // The batch ends with its summary: round 7, from dev, in the stock, 113.25 to 150 holders.
        Vm.Log[] memory logs = vm.getRecordedLogs();
        Vm.Log memory last = logs[logs.length - 1];
        assertEq(last.topics[0], StockdripDisperse.Round.selector);
        assertEq(uint256(last.topics[1]), 7);
        assertEq(address(uint160(uint256(last.topics[2]))), dev);
        (uint256 total, uint256 count) = abi.decode(last.data, (uint256, uint256));
        assertEq(total, 113.25 ether);
        assertEq(count, 150);
        for (uint256 i; i < to.length; ++i) assertEq(stock.balanceOf(to[i]), amounts[i]);
        assertEq(stock.balanceOf(address(disperse)), 0, "holds nothing");
    }

    function test_logsEachPayment() public {
        (address[] memory to, uint256[] memory amounts) = _holders(2);
        vm.expectEmit(true, true, true, true, address(disperse));
        emit StockdripDisperse.Paid(1, dev, to[0], address(stock), amounts[0]);
        vm.prank(dev);
        disperse.disperse(stock, to, amounts, 1);
    }

    function test_revertsOnLengthMismatch() public {
        (address[] memory to,) = _holders(3);
        vm.prank(dev);
        vm.expectRevert(StockdripDisperse.LengthMismatch.selector);
        disperse.disperse(stock, to, new uint256[](2), 1);
    }

    function test_cannotSpendSomeoneElsesTokens() public {
        (address[] memory to, uint256[] memory amounts) = _holders(1);
        vm.expectRevert();
        disperse.disperse(stock, to, amounts, 1); // the test contract has no allowance or balance
    }

    function test_native_paysAndRefundsRefusers() public {
        address[] memory to = new address[](3);
        uint256[] memory amounts = new uint256[](3);
        to[0] = makeAddr("a");
        to[1] = address(new RejectsHype());
        to[2] = makeAddr("c");
        amounts[0] = 1 ether;
        amounts[1] = 2 ether;
        amounts[2] = 3 ether;
        vm.deal(dev, 6 ether);
        vm.prank(dev);
        disperse.disperseNative{value: 6 ether}(to, amounts, 3);
        assertEq(to[0].balance, 1 ether);
        assertEq(to[2].balance, 3 ether);
        assertEq(dev.balance, 2 ether, "the refused share comes back");
        assertEq(address(disperse).balance, 0);
    }

    function test_native_requiresExactValue() public {
        address[] memory to = new address[](1);
        uint256[] memory amounts = new uint256[](1);
        to[0] = makeAddr("a");
        amounts[0] = 1 ether;
        vm.deal(dev, 2 ether);
        vm.prank(dev);
        vm.expectRevert(abi.encodeWithSelector(StockdripDisperse.WrongValue.selector, 2 ether, 1 ether));
        disperse.disperseNative{value: 2 ether}(to, amounts, 1);
    }
}
