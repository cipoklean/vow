// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "forge-std/Test.sol";
import "../src/CommitmentVault.sol";

/// @notice A recipient whose receive() always reverts. Used to prove a failed push
///         is queued (and never bricks the vault) rather than reverting the whole action.
contract RevertingRecipient {
    receive() external payable {
        revert();
    }
}

/// @notice A recipient that only accepts ETH once `accept` is flipped true. Lets us force a
///         queued payout and then exercise the pull-withdrawal path.
contract PullRecipient {
    bool public accept;
    CommitmentVault public vault;

    constructor(CommitmentVault v) {
        vault = v;
    }

    function setAccept(bool a) external {
        accept = a;
    }

    receive() external payable {
        if (!accept) revert();
    }

    function pull() external {
        vault.withdraw();
    }
}

contract CommitmentVaultTest is Test {
    CommitmentVault vault;
    address owner = address(0x1);
    address verifier = address(0x2);
    address recipient = address(0x3);
    uint256 deadline;

    function setUp() public {
        vault = new CommitmentVault();
        deadline = block.timestamp + 10 days;
        vm.deal(owner, 10 ether);
        vm.deal(verifier, 10 ether);
        vm.deal(recipient, 10 ether);
    }

    function test_CreateVault() public {
        vm.prank(owner);
        uint256 id = vault.createVault{value: 1 ether}(verifier, recipient, deadline, "gym streak");
        assertEq(id, 1);
        assertEq(vault.totalVaults(), 1);

        CommitmentVault.Vault memory v = vault.getVault(1);
        assertEq(v.owner, owner);
        assertEq(v.verifier, verifier);
        assertEq(v.recipient, recipient);
        assertEq(v.amount, 1 ether);
        assertEq(uint256(v.status), uint256(CommitmentVault.Status.Active));
        assertEq(v.goal, "gym streak");

        assertEq(vault.getUserVaults(owner).length, 1);
        assertEq(vault.getVerifiedVaults(verifier).length, 1);
    }

    function test_RevertIfVerifierIsOwner() public {
        vm.prank(owner);
        vm.expectRevert(CommitmentVault.InvalidVerifier.selector);
        vault.createVault{value: 1 ether}(owner, recipient, deadline, "x");
    }

    function test_RevertIfRecipientIsOwner() public {
        vm.prank(owner);
        vm.expectRevert(CommitmentVault.InvalidRecipient.selector);
        vault.createVault{value: 1 ether}(verifier, owner, deadline, "x");
    }

    function test_RevertIfVerifierIsRecipient() public {
        vm.prank(owner);
        vm.expectRevert(CommitmentVault.VerifierRecipientSame.selector);
        // verifier and recipient are the same non-owner address
        vault.createVault{value: 1 ether}(verifier, verifier, deadline, "x");
    }

    function test_RevertIfGoalTooLong() public {
        vm.prank(owner);
        string memory longGoal = string(new bytes(281)); // 281 > MAX_GOAL_LENGTH (280)
        vm.expectRevert(CommitmentVault.GoalTooLong.selector);
        vault.createVault{value: 1 ether}(verifier, recipient, deadline, longGoal);
    }

    function test_GoalAtMaxLengthOk() public {
        vm.prank(owner);
        string memory maxGoal = string(new bytes(280)); // exactly the cap: should succeed
        uint256 id = vault.createVault{value: 1 ether}(verifier, recipient, deadline, maxGoal);
        assertEq(id, 1);
        assertEq(bytes(vault.getVault(1).goal).length, 280);
    }

    function test_VerifierConfirmsSuccess() public {
        vm.prank(owner);
        uint256 id = vault.createVault{value: 1 ether}(verifier, recipient, deadline, "gym");

        vm.warp(deadline + 1);
        vm.prank(verifier);
        vault.confirmSuccess(id);

        CommitmentVault.Vault memory v = vault.getVault(id);
        assertEq(uint256(v.status), uint256(CommitmentVault.Status.Released));
        assertEq(owner.balance, 10 ether); // 10 - 1 staked + 1 refunded
        assertEq(recipient.balance, 10 ether); // untouched
        assertEq(vault.pendingWithdrawals(owner), 0); // direct push succeeded
    }

    function test_VerifierConfirmsFailure() public {
        vm.prank(owner);
        uint256 id = vault.createVault{value: 1 ether}(verifier, recipient, deadline, "gym");

        vm.warp(deadline + 1);
        uint256 balBefore = recipient.balance;
        vm.prank(verifier);
        vault.confirmFailure(id);

        CommitmentVault.Vault memory v = vault.getVault(id);
        assertEq(uint256(v.status), uint256(CommitmentVault.Status.Forfeited));
        assertEq(recipient.balance, balBefore + 1 ether);
        assertEq(vault.pendingWithdrawals(recipient), 0);
    }

    function test_OwnerCannotConfirmSuccess() public {
        vm.prank(owner);
        uint256 id = vault.createVault{value: 1 ether}(verifier, recipient, deadline, "gym");

        vm.warp(deadline + 1);
        vm.prank(owner);
        vm.expectRevert(CommitmentVault.NotVerifier.selector);
        vault.confirmSuccess(id);
    }

    function test_OwnerForfeitEarly() public {
        vm.prank(owner);
        uint256 id = vault.createVault{value: 1 ether}(verifier, recipient, deadline, "gym");

        uint256 balBefore = recipient.balance;
        vm.prank(owner);
        vault.forfeit(id);

        CommitmentVault.Vault memory v = vault.getVault(id);
        assertEq(uint256(v.status), uint256(CommitmentVault.Status.Forfeited));
        assertEq(recipient.balance, balBefore + 1 ether);
    }

    function test_TooEarlyReverts() public {
        vm.prank(owner);
        uint256 id = vault.createVault{value: 1 ether}(verifier, recipient, deadline, "gym");

        vm.prank(verifier);
        vm.expectRevert(CommitmentVault.TooEarly.selector);
        vault.confirmSuccess(id);
    }

    function test_ResolveTimeoutForfeits() public {
        vm.prank(owner);
        uint256 id = vault.createVault{value: 1 ether}(verifier, recipient, deadline, "gym");

        vm.warp(deadline + vault.GRACE_PERIOD() + 1);
        vm.prank(address(0x9));
        vault.resolveTimeout(id);

        CommitmentVault.Vault memory v = vault.getVault(id);
        assertEq(uint256(v.status), uint256(CommitmentVault.Status.Forfeited));
        assertEq(recipient.balance, 11 ether);
    }

    /// @notice If the recipient cannot receive ETH, the payout is queued and the action
    ///         still succeeds. The vault is resolved and funds are not lost.
    function test_FailedPushIsQueuedNotBricked() public {
        RevertingRecipient bad = new RevertingRecipient();
        vm.prank(owner);
        uint256 id = vault.createVault{value: 1 ether}(verifier, address(bad), deadline, "gym");

        vm.warp(deadline + 1);
        vm.prank(verifier);
        vault.confirmFailure(id); // direct push reverts inside bad.receive()

        CommitmentVault.Vault memory v = vault.getVault(id);
        assertEq(uint256(v.status), uint256(CommitmentVault.Status.Forfeited)); // action succeeded
        assertEq(address(bad).balance, 0); // nothing pushed
        assertEq(vault.pendingWithdrawals(address(bad)), 1 ether); // queued for pull
    }

    /// @notice Full pull-withdrawal path: queue then the recipient claims the funds.
    function test_WithdrawPullsQueuedFunds() public {
        PullRecipient puller = new PullRecipient(vault);
        vm.prank(owner);
        uint256 id = vault.createVault{value: 1 ether}(verifier, address(puller), deadline, "gym");

        vm.warp(deadline + 1);
        vm.prank(verifier);
        vault.confirmFailure(id); // accept=false -> queued
        assertEq(vault.pendingWithdrawals(address(puller)), 1 ether);

        puller.setAccept(true);
        vm.prank(address(puller));
        puller.pull(); // withdraw()

        assertEq(vault.pendingWithdrawals(address(puller)), 0);
        assertEq(address(puller).balance, 1 ether);
    }

    function test_WithdrawNothingPendingReverts() public {
        vm.prank(owner);
        vm.expectRevert(CommitmentVault.NothingPending.selector);
        vault.withdraw();
    }

    /// @notice The recipient index is populated on create so the UI can surface
    ///         "vows where you're the named recipient" without scanning the chain.
    function test_RecipientIndexPopulated() public {
        address r = address(0x4);
        vm.prank(owner);
        uint256 id = vault.createVault{value: 1 ether}(verifier, r, deadline, "gym");

        uint256[] memory asVerifier = vault.getRecipientVaults(verifier);
        uint256[] memory asRecipient = vault.getRecipientVaults(r);
        assertEq(asVerifier.length, 0); // verifier is NOT the recipient here
        assertEq(asRecipient.length, 1);
        assertEq(asRecipient[0], id);
    }
}
