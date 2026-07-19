// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/// @title CommitmentVault
/// @notice Stake MON on a personal commitment. The owner can NEVER release their
///         own funds. Only a nominated verifier (accountability partner) can confirm
///         success (refund owner) or failure (pay recipient) after the deadline.
///         This removes the "I'll just lie and take my money back" loophole.
///
///         Disbursement uses a push-with-fallback-to-pull pattern: we first try to
///         push the ETH directly to the recipient. If that fails (e.g. a smart-contract
///         wallet whose receive() reverts, or a recipient that runs out of gas), the
///         funds are NOT lost — they are queued for the recipient to pull via withdraw().
///         This guarantees an action (success/failure/forfeit/timeout) can never brick the
///         vault or strand the staked funds.
contract CommitmentVault {
    enum Status {
        Active,
        Released,
        Forfeited
    }

    struct Vault {
        address owner;
        address verifier;
        address recipient;
        uint256 amount;
        uint256 deadline;
        string goal;
        Status status;
        uint256 createdAt;
    }

    /// @notice After the deadline, the verifier has this long to act. If they stay
    ///         silent past it, anyone may resolveTimeout() and the stake is forfeited.
    uint256 public constant GRACE_PERIOD = 7 days;

    /// @notice Maximum length (bytes) of the human-readable `goal` string. Caps on-chain
    ///         storage cost and prevents a giant return value from the read views.
    uint256 public constant MAX_GOAL_LENGTH = 280;

    /// @notice Gas forwarded when pushing ETH to a recipient/owner. Bounded so a malicious
    ///         recipient cannot grief the caller with an unbounded gas burn. If the push
    ///         fails within this budget, the funds are queued for pull-withdrawal instead.
    uint256 private constant DISBURSE_GAS = 60_000;

    uint256 public totalVaults;

    /// @notice Funds that could not be pushed directly to their intended recipient. The
    ///         recipient pulls them via withdraw(). Never lost.
    mapping(address => uint256) public pendingWithdrawals;

    mapping(uint256 => Vault) private _vaults;
    mapping(address => uint256[]) private _ownerVaults;
    mapping(address => uint256[]) private _verifierVaults;
    /// @notice Recipient-indexed vaults. Lets the UI show "vows you're the
    ///         named recipient of" without scanning every vault on-chain.
    mapping(address => uint256[]) private _recipientVaults;

    event VaultCreated(
        uint256 indexed id,
        address indexed owner,
        address indexed verifier,
        address recipient,
        uint256 amount,
        uint256 deadline,
        string goal
    );
    event VaultReleased(uint256 indexed id, address indexed to);
    event VaultForfeited(uint256 indexed id, address indexed to);
    /// @notice A push failed; the funds were queued for the recipient to pull via withdraw().
    event FundsQueued(uint256 indexed id, address indexed to, uint256 amount);
    event Withdrawn(address indexed to, uint256 amount);

    error InvalidVerifier();
    error InvalidRecipient();
    error VerifierRecipientSame();
    error ZeroAmount();
    error DeadlineTooSoon();
    error GoalTooLong();
    error NotActive();
    error NotVerifier();
    error NotOwner();
    error TooEarly();
    error TimeoutNotReached();
    error NothingPending();
    error TransferFailed();

    /// @param verifier  Accountability partner who holds the only release key. Cannot be owner,
    ///                  cannot be the recipient.
    /// @param recipient Address that receives the stake if the vow is broken. Cannot be owner,
    ///                  cannot be the verifier.
    /// @param deadline  Unix timestamp after which the verifier may act.
    /// @param goal      Human-readable description of the commitment (max 280 chars).
    function createVault(
        address verifier,
        address recipient,
        uint256 deadline,
        string calldata goal
    ) external payable returns (uint256 id) {
        if (verifier == address(0) || verifier == msg.sender) revert InvalidVerifier();
        if (recipient == address(0) || recipient == msg.sender) revert InvalidRecipient();
        // A verifier who is also the recipient has a direct financial incentive to mark the
        // vow failed — that breaks the accountability model, so it is rejected up front.
        if (verifier == recipient) revert VerifierRecipientSame();
        if (msg.value == 0) revert ZeroAmount();
        if (deadline <= block.timestamp) revert DeadlineTooSoon();
        if (bytes(goal).length > MAX_GOAL_LENGTH) revert GoalTooLong();

        id = ++totalVaults;
        _vaults[id] = Vault({
            owner: msg.sender,
            verifier: verifier,
            recipient: recipient,
            amount: msg.value,
            deadline: deadline,
            goal: goal,
            status: Status.Active,
            createdAt: block.timestamp
        });

        _ownerVaults[msg.sender].push(id);
        _verifierVaults[verifier].push(id);
        _recipientVaults[recipient].push(id);

        emit VaultCreated(id, msg.sender, verifier, recipient, msg.value, deadline, goal);
    }

    /// @notice Verifier confirms the vow was kept. Refunds the owner. Only after deadline.
    function confirmSuccess(uint256 id) external {
        Vault storage v = _vaults[id];
        if (v.status != Status.Active) revert NotActive();
        if (msg.sender != v.verifier) revert NotVerifier();
        if (block.timestamp < v.deadline) revert TooEarly();

        v.status = Status.Released;
        _disburse(id, v.owner, v.amount);
        emit VaultReleased(id, v.owner);
    }

    /// @notice Verifier confirms the vow was broken. Pays the recipient. Only after deadline.
    function confirmFailure(uint256 id) external {
        Vault storage v = _vaults[id];
        if (v.status != Status.Active) revert NotActive();
        if (msg.sender != v.verifier) revert NotVerifier();
        if (block.timestamp < v.deadline) revert TooEarly();

        v.status = Status.Forfeited;
        _disburse(id, v.recipient, v.amount);
        emit VaultForfeited(id, v.recipient);
    }

    /// @notice Owner voluntarily admits failure early. Pays the recipient immediately.
    function forfeit(uint256 id) external {
        Vault storage v = _vaults[id];
        if (v.status != Status.Active) revert NotActive();
        if (msg.sender != v.owner) revert NotOwner();

        v.status = Status.Forfeited;
        _disburse(id, v.recipient, v.amount);
        emit VaultForfeited(id, v.recipient);
    }

    /// @notice If the verifier stays silent past the grace period, anyone may trigger
    ///         forfeiture to the recipient (silence = you lose the stake).
    function resolveTimeout(uint256 id) external {
        Vault storage v = _vaults[id];
        if (v.status != Status.Active) revert NotActive();
        if (block.timestamp < v.deadline + GRACE_PERIOD) revert TimeoutNotReached();

        v.status = Status.Forfeited;
        _disburse(id, v.recipient, v.amount);
        emit VaultForfeited(id, v.recipient);
    }

    /// @notice Pull queued funds (from a failed direct push) to the caller.
    function withdraw() external {
        uint256 amount = pendingWithdrawals[msg.sender];
        if (amount == 0) revert NothingPending();

        // Checks-Effects-Interactions: zero the balance before sending.
        pendingWithdrawals[msg.sender] = 0;
        (bool ok, ) = msg.sender.call{value: amount}("");
        if (!ok) {
            // Restore so the recipient can try again (e.g. if their receive() reverted).
            pendingWithdrawals[msg.sender] = amount;
            revert TransferFailed();
        }
        emit Withdrawn(msg.sender, amount);
    }

    // ---------- Views ----------

    function getVault(uint256 id) external view returns (Vault memory) {
        return _vaults[id];
    }

    function getUserVaults(address owner) external view returns (uint256[] memory) {
        return _ownerVaults[owner];
    }

    function getVerifiedVaults(address verifier) external view returns (uint256[] memory) {
        return _verifierVaults[verifier];
    }

    /// @notice Vaults where `recipient` was named as the payee-if-failed. Indexed
    ///         so the UI never has to scan the whole chain to surface them.
    function getRecipientVaults(address recipient) external view returns (uint256[] memory) {
        return _recipientVaults[recipient];
    }

    // ---------- Internal ----------

    /// @dev Push `amount` to `to`. Status has already been updated by the caller, so a
    ///      failed push can never brick the vault: the funds are queued for pull-withdrawal.
    function _disburse(uint256 id, address to, uint256 amount) private {
        (bool ok, ) = to.call{value: amount, gas: DISBURSE_GAS}("");
        if (!ok) {
            pendingWithdrawals[to] += amount;
            emit FundsQueued(id, to, amount);
        }
    }
}
