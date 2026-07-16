// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "forge-std/Script.sol";
import "../src/CommitmentVault.sol";

contract Deploy is Script {
    /// @notice Deploy to Monad testnet:
    ///   export MONAD_PRIVATE_KEY=0x...   # funded via https://faucet.monad.xyz
    ///   forge script script/Deploy.s.sol:Deploy \
    ///     --rpc-url monad_testnet --broadcast
    function run() external returns (address deployed) {
        uint256 pk = vm.envUint("MONAD_PRIVATE_KEY");
        vm.startBroadcast(pk);
        CommitmentVault v = new CommitmentVault();
        vm.stopBroadcast();
        return address(v);
    }
}
