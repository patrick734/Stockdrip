// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/**
 * @title StockdripDisperse
 * @notice Pays a dividend round to many holders in one transaction: the sender's tokenized stock (or native HYPE)
 *         goes straight from the sender to each holder, and every payment is logged so the site can show each
 *         holder's lifetime dividends. It holds no funds and has no owner; anyone can pay out their own tokens.
 *         The site only counts rounds sent by the project's dev wallet.
 */
contract StockdripDisperse is ReentrancyGuard {
    using SafeERC20 for IERC20;

    /// @notice One batch of a round (a round with many holders spans several batches).
    event Round(uint256 indexed round, address indexed operator, address indexed asset, uint256 total, uint256 recipients);
    /// @notice One holder's payment, tagged with who paid it and in what, so the site counts only the dev wallet's rounds.
    event Paid(uint256 indexed round, address indexed operator, address indexed to, address asset, uint256 amount);
    event Skipped(uint256 indexed round, address indexed operator, address indexed to, uint256 amount);

    error LengthMismatch();
    error WrongValue(uint256 sent, uint256 needed);
    error RefundFailed();

    /// @notice Pays `amounts[i]` of `asset` from the sender to `to[i]`. The sender approves this contract first.
    function disperse(IERC20 asset, address[] calldata to, uint256[] calldata amounts, uint256 round) external nonReentrant {
        if (to.length != amounts.length) revert LengthMismatch();
        uint256 total;
        for (uint256 i; i < to.length; ++i) {
            asset.safeTransferFrom(msg.sender, to[i], amounts[i]);
            total += amounts[i];
            emit Paid(round, msg.sender, to[i], address(asset), amounts[i]);
        }
        emit Round(round, msg.sender, address(asset), total, to.length);
    }

    /**
     * @notice Pays native HYPE. `msg.value` must equal the sum. A recipient that refuses HYPE is skipped (logged) and
     *         its share is returned to the sender, so one bad address can't block the batch.
     */
    function disperseNative(address[] calldata to, uint256[] calldata amounts, uint256 round) external payable nonReentrant {
        if (to.length != amounts.length) revert LengthMismatch();
        uint256 needed;
        for (uint256 i; i < amounts.length; ++i) needed += amounts[i];
        if (msg.value != needed) revert WrongValue(msg.value, needed);
        uint256 paid;
        uint256 count;
        for (uint256 i; i < to.length; ++i) {
            (bool ok,) = to[i].call{value: amounts[i], gas: 50_000}("");
            if (ok) {
                paid += amounts[i];
                ++count;
                emit Paid(round, msg.sender, to[i], address(0), amounts[i]);
            } else {
                emit Skipped(round, msg.sender, to[i], amounts[i]);
            }
        }
        if (needed > paid) {
            (bool ok,) = msg.sender.call{value: needed - paid}("");
            if (!ok) revert RefundFailed();
        }
        emit Round(round, msg.sender, address(0), paid, count);
    }
}
