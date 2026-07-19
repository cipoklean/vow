import { useState, useEffect } from 'react'
import { isAddress, parseEther, type Address } from 'viem'
import { getWalletClient, writeCreateVault, fetchBalance, formatEther } from '../lib/contract'
import { TxButton } from './TxButton'

const QUICK = [
  { label: '1 hour', ms: 60 * 60 * 1000 },
  { label: '1 day', ms: 24 * 60 * 60 * 1000 },
  { label: '3 days', ms: 3 * 24 * 60 * 60 * 1000 },
  { label: '1 week', ms: 7 * 24 * 60 * 60 * 1000 },
  { label: '1 month', ms: 30 * 24 * 60 * 60 * 1000 },
]

function toLocalInputValue(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export function CreateVault({
  myAddress,
  onCreated,
}: {
  myAddress?: Address
  onCreated: () => void
}) {
  const [goal, setGoal] = useState('')
  const [amount, setAmount] = useState('')
  const [deadline, setDeadline] = useState(() =>
    toLocalInputValue(new Date(Date.now() + 24 * 60 * 60 * 1000)),
  )
  const [mode, setMode] = useState<'quick' | 'custom'>('quick')
  const [chosenLabel, setChosenLabel] = useState<string | null>('1 day')
  const [verifier, setVerifier] = useState('')
  const [recipient, setRecipient] = useState('')
  const [formErr, setFormErr] = useState<string | null>(null)
  const [balance, setBalance] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    if (!myAddress) {
      setBalance(null)
      return
    }
    fetchBalance(myAddress)
      .then((b) => {
        if (cancelled) return
        const s = formatEther(b)
        const dot = s.indexOf('.')
        setBalance(dot >= 0 ? s.slice(0, dot + 5) : s)
      })
      .catch(() => {
        if (!cancelled) setBalance(null)
      })
    return () => {
      cancelled = true
    }
  }, [myAddress])

  function pickQuick(ms: number, label: string) {
    setDeadline(toLocalInputValue(new Date(Date.now() + ms)))
    setChosenLabel(label)
    setMode('quick')
  }
  function openCustom() {
    setMode('custom')
    setChosenLabel(null)
    if (!deadline) setDeadline(toLocalInputValue(new Date(Date.now() + 24 * 60 * 60 * 1000)))
  }
  const deadlineDate = deadline ? new Date(deadline) : null
  const deadlineText =
    deadlineDate && !isNaN(deadlineDate.getTime())
      ? deadlineDate.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
      : null

  async function handle() {
    setFormErr(null)
    if (!myAddress) {
      setFormErr('Connect your wallet first')
      throw new Error('Connect your wallet first')
    }
    if (!goal.trim()) {
      setFormErr('Describe your vow')
      throw new Error('Describe your vow')
    }
    if (!isAddress(verifier)) {
      setFormErr('Verifier must be a valid address')
      throw new Error('Verifier must be a valid address')
    }
    if (!isAddress(recipient)) {
      setFormErr('Recipient must be a valid address')
      throw new Error('Recipient must be a valid address')
    }
    if (verifier.toLowerCase() === recipient.toLowerCase()) {
      setFormErr('Verifier and recipient must be different addresses')
      throw new Error('Verifier and recipient must be different addresses')
    }
    if (verifier.toLowerCase() === myAddress.toLowerCase()) {
      setFormErr('Verifier cannot be you')
      throw new Error('Verifier cannot be you')
    }
    if (recipient.toLowerCase() === myAddress.toLowerCase()) {
      setFormErr('Recipient cannot be you')
      throw new Error('Recipient cannot be you')
    }
    let valueWei: bigint
    try {
      valueWei = parseEther(amount)
    } catch {
      setFormErr('Enter a valid MON amount')
      throw new Error('Enter a valid MON amount')
    }
    if (valueWei <= 0n) {
      setFormErr('Amount must be greater than 0')
      throw new Error('Amount must be greater than 0')
    }
    const ts = Math.floor(new Date(deadline).getTime() / 1000)
    if (!ts || ts <= Math.floor(Date.now() / 1000)) {
      setFormErr('Pick a future deadline')
      throw new Error('Pick a future deadline')
    }
    // Match the contract's on-chain check: it rejects when bytes(goal).length > 280,
    // not when the character count exceeds 280. Measuring bytes here prevents a goal
    // stuffed with multi-byte chars (emoji/CJK) from passing the UI only to revert on-chain.
    if (new TextEncoder().encode(goal.trim()).length > 280) {
      setFormErr('Goal is too long (max 280 bytes)')
      throw new Error('Goal is too long (max 280 bytes)')
    }

    const walletClient = getWalletClient()
    await writeCreateVault({
      verifier: verifier as Address,
      recipient: recipient as Address,
      deadline: BigInt(ts),
      goal: goal.trim(),
      valueWei,
      account: myAddress,
      walletClient,
    })
    onCreated()
    setGoal('')
    setAmount('')
    setDeadline(toLocalInputValue(new Date(Date.now() + 24 * 60 * 60 * 1000)))
    setChosenLabel('1 day')
    setMode('quick')
    setVerifier('')
    setRecipient('')
  }

  return (
    <div className="card-grad animate-fade-up max-w-xl">
      <h2 className="text-lg font-semibold text-white">Make a vow</h2>
      <p className="mt-1 text-sm text-indigo-300/70">
        Stake MON. Your verifier — not you — decides if you kept it.
      </p>
      <div className="mt-4 flex flex-col gap-3">
        <textarea
          className="input"
          rows={2}
          maxLength={280}
          placeholder="What do you vow? (e.g. 30 gym sessions this month)"
          value={goal}
          onChange={(e) => setGoal(e.target.value)}
        />
        <div>
          <input
            className="input"
            placeholder="Stake (MON)"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
          <div className="mt-1 h-4 text-[11px] text-indigo-300/60">
            {myAddress
              ? balance !== null
                ? `Balance: ${balance} MON`
                : 'Loading balance…'
              : 'Connect wallet to see balance'}
          </div>
        </div>

        <div className="mt-3">
          <div className="mb-1.5 text-[11px] text-indigo-300/70">
            Deadline — when must you have kept the vow?
          </div>
          <div className="flex flex-wrap gap-1.5">
            {QUICK.map((q) => (
              <button
                type="button"
                key={q.label}
                onClick={() => pickQuick(q.ms, q.label)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                  mode === 'quick' && chosenLabel === q.label
                    ? 'bg-purple-500/30 text-white ring-1 ring-purple-400/40'
                    : 'bg-white/5 text-indigo-200 hover:bg-white/10'
                }`}
              >
                {q.label}
              </button>
            ))}
            <button
              type="button"
              onClick={openCustom}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                mode === 'custom'
                  ? 'bg-purple-500/30 text-white ring-1 ring-purple-400/40'
                  : 'bg-white/5 text-indigo-200 hover:bg-white/10'
              }`}
            >
              Custom
            </button>
          </div>
          {mode === 'custom' && (
            <input
              className="input mt-2"
              type="datetime-local"
              min={toLocalInputValue(new Date())}
              value={deadline}
              onChange={(e) => {
                setDeadline(e.target.value)
                setChosenLabel(null)
              }}
            />
          )}
          <div className="mt-1 h-4 text-[11px] text-indigo-300/60">
            {deadlineText ? `Selected: ${deadlineText}` : 'Choose a deadline above'}
          </div>
        </div>
        <input
          className="input"
          placeholder="Verifier address (accountability partner)"
          value={verifier}
          onChange={(e) => setVerifier(e.target.value)}
        />
        <input
          className="input"
          placeholder="Recipient address (who gets it if you fail)"
          value={recipient}
          onChange={(e) => setRecipient(e.target.value)}
        />
        {formErr && <div className="text-xs text-rose-300">{formErr}</div>}
        <div>
          <TxButton label="Stake & create vow" successLabel="Vow created" onClick={handle} />
        </div>
        <p className="text-[11px] leading-relaxed text-indigo-300/50">
          You can never refund yourself — only your verifier can release the stake after the deadline.
        </p>
      </div>
    </div>
  )
}
