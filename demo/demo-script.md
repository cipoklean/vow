# VOW — demo script (≤ 3 minutes)

Goal: show a real, onchain commitment vault where the owner CANNOT refund themselves.

Prep (before recording):
- Deploy contract, set CONTRACT_ADDRESS in frontend/src/config.ts, `npm run build`, serve dist/.
- MetaMask with TWO funded Monad Testnet accounts:
  - Account A = the "vow maker" (owner)
  - Account B = the "verifier" (accountability partner)
- For a fast demo, set vault deadlines only ~2 minutes in the future so verifier actions unlock quickly.

0:00–0:20  Hook
  "I keep breaking commitments because failure is free. VOW makes failure cost real MON —
  and you literally cannot cheat your way out."

0:20–0:55  Create a vow (as Account A)
  - Connect wallet → app auto-adds/switches to Monad Testnet (chainId 10143).
  - "Make a vow": goal = "30 gym sessions this month", stake = 0.1 MON,
    verifier = Account B, recipient = a friend's address, deadline = +2 min.
  - Click "Stake & create vow" → sign in MetaMask → tx confirmed.
  - Show the explorer link / success tick.

0:55–1:35  My Vows (as Account A)
  - Open "My Vows": vault shows Active, live countdown, verifier + recipient addresses.
  - Note: there is NO "I did it, give me my money back" button. Only the verifier can release it.

1:35–2:15  Verifier confirms success (switch to Account B)
  - Open "Verifying" tab → the vault appears.
  - Wait for the deadline (or use a pre-set short one). Click "Confirm success".
  - Sign → tx confirmed. Switch back to Account A → status = Released, balance refunded.

2:15–2:50  Verifier confirms failure (second vault)
  - Create a second vault as Account A; as Account B click "Confirm failure".
  - Show status = Forfeited and the recipient's balance increasing.

2:50–3:00  Outro
  "It's live on Monad Testnet, every action is a real transaction, and the lock has teeth. VOW."

Tip: if a vault is left untouched past deadline + grace, anyone can hit "Resolve timeout" → forfeit.
That's the silence = you lose the stake rule.
