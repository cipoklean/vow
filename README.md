# VOW — stake your willpower

A **verifier-enforced commitment vault** on Monad Testnet. Built for the BuildAnything *Spark* hackathon.

## The problem
Personal commitments — gym streaks, no-smoking, a savings target — are free to break, because
there's no real cost to failing. A note-to-self app does nothing. I wanted skin in the game.

## The solution
You stake MON on a vow. The money is escrowed in a smart contract. Crucially, **you can never
release your own funds.** Only a nominated **verifier** (an accountability partner) can confirm you
kept the vow (refund you) or broke it (pay the recipient you chose). If the verifier stays silent
past a grace period, anyone can trigger forfeiture. Lying to get your money back is impossible by design.

## How it works — `contracts/src/CommitmentVault.sol`
- `createVault(verifier, recipient, deadline, goal)` payable — locks your MON.
  Enforced: `verifier != owner`, `recipient != owner`, **`verifier != recipient`**, `goal` ≤ 280 chars.
- `confirmSuccess(id)` — **only the verifier**, after the deadline, refunds you.
- `confirmFailure(id)` — **only the verifier**, after the deadline, pays the recipient.
- `forfeit(id)` — you may voluntarily admit failure early and pay the recipient.
- `resolveTimeout(id)` — after `deadline + 7 days` grace, **anyone** may forfeit to the recipient
  (silence = you lose the stake).

### Why funds can't get bricked (important)
When a payout is due, the contract first tries to push the MON directly to the recipient. If that
push fails — e.g. the recipient is a smart-contract wallet whose `receive()` reverts, or it runs out
of gas — the funds are **not lost and the vault is not stuck**: they are queued for that address to
pull via `withdraw()`. This removes the classic "recipient can't receive → whole vault reverts →
stake stranded forever" failure mode. The frontend surfaces queued funds with a "Claim funds" button.

### Other hardening
- `verifier != recipient` is enforced on-chain. A verifier who is also the recipient would have a
  direct financial incentive to mark your vow failed, which defeats the accountability model.
- `goal` is capped at 280 bytes to bound on-chain storage cost and avoid a giant return value freezing the UI.
- All state-changing paths use Checks-Effects-Interactions (status is set before any external call),
  so disbursement is reentrancy-safe.

## Deploy (Monad Testnet)
```bash
cd contracts
export PATH="$HOME/.foundry/bin:$PATH"
export MONAD_PRIVATE_KEY=0x...        # fund this address at https://faucet.monad.xyz
forge script script/Deploy.s.sol:Deploy --rpc-url monad_testnet --broadcast
```
Copy the printed contract address into `frontend/src/config.ts` → `CONTRACT_ADDRESS`.

> **Note:** the contract source was hardened after the original deployment. To activate the new
> guarantees (`verifier != recipient`, goal cap, pull-payment `withdraw()`), redeploy with the
> command above and update `CONTRACT_ADDRESS`. The frontend is backward-compatible: on an older
> deployment the new `withdraw()` UI simply stays hidden.

## Frontend
```bash
cd frontend
npm install --legacy-peer-deps
npm run dev      # local dev server
npm run build    # production build -> dist/
```
Deploy `dist/` to Vercel / Netlify. Connect MetaMask, switch to Monad Testnet
(chainId 10143 — the app adds it for you), make a vow, then act as the verifier from a second account.

## Contract address
`CONTRACT_ADDRESS` = **`0x0a5cd59a19EDa28078B18860eBEC23ed489A68db`**
Monad Testnet explorer: https://testnet.monadexplorer.com/address/0x0a5cd59a19EDa28078B18860eBEC23ed489A68db

## Tests
```bash
cd contracts && forge test     # 15 tests, all passing
```
Coverage includes: create/confirm/forfeit/timeout flows, verifier/owner access control, the
`verifier == recipient` and over-long-`goal` reverts, and the pull-payment fallback (failed push is
queued, then pulled via `withdraw()`).

## Why this isn't slop
The onchain piece is the whole product, not a bolted-on gimmick. Every judge-clickable action
(create / confirm / forfeit / timeout / withdraw) executes a real Monad transaction that moves real
testnet MON. There is no database fallback and no way to self-refund — the mechanism is the point.
And because the UI waits for on-chain confirmation before showing success, a reverted transaction is
never shown as "done".
