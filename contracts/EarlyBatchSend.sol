// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

/// @title EARLY Batch Send
/// @notice Sends a token (or HYPE) from the caller to many wallets in one transaction.
/// No owner, no fees, no storage, and it never holds anything: tokens move straight from the caller to each
/// recipient with transferFrom, so the caller approves this contract for exactly the batch total first.
/// The whole batch reverts if any single transfer fails, naming the failing row.
contract EarlyBatchSend {
    error LengthMismatch();
    error NotAToken();
    error WrongValue();
    error TransferFailed(uint256 index);

    /// @notice transferFrom(caller → to[i], amounts[i]) for every row.
    function sendToken(address token, address[] calldata to, uint256[] calldata amounts) external {
        uint256 n = to.length;
        if (n != amounts.length) revert LengthMismatch();
        if (token.code.length == 0) revert NotAToken();
        for (uint256 i; i < n; ++i) {
            (bool ok, bytes memory r) = token.call(abi.encodeWithSelector(0x23b872dd, msg.sender, to[i], amounts[i]));
            // Accepts tokens that return true and tokens that return nothing; anything else fails the batch.
            if (!ok || (r.length != 0 && (r.length < 32 || abi.decode(r, (uint256)) != 1))) revert TransferFailed(i);
        }
    }

    /// @notice Sends amounts[i] of the native coin to to[i]; msg.value must equal the total exactly.
    function sendNative(address[] calldata to, uint256[] calldata amounts) external payable {
        uint256 n = to.length;
        if (n != amounts.length) revert LengthMismatch();
        uint256 total;
        for (uint256 i; i < n; ++i) total += amounts[i];
        if (total != msg.value) revert WrongValue();
        for (uint256 i; i < n; ++i) {
            address dst = to[i];
            uint256 amt = amounts[i];
            bool ok;
            // No return data is copied, so a recipient can't grief the batch with a huge reply.
            assembly { ok := call(gas(), dst, amt, 0, 0, 0, 0) }
            if (!ok) revert TransferFailed(i);
        }
    }
}
