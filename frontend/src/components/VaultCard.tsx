import { useEffect, useState } from 'react'
import { type Address } from 'viem'
import { CONTRACT_ADDRESS, EXPLORER_URL } from '../config'
import {
  type VaultView,
  getWalletClient,
  writeConfirmSuccess,
  writeConfirmFailure,
  writeForfeit,
  writeResolveTimeout,
  formatEther,
} from '../lib/contract'
import { TxButton } from './TxButton'

const STATUS = ['Active', 'Released', 'Forfeited']
const STATUS_CLASS = [
  'bg-amber-400/15 text-amber-300',
  'bg-emerald-400/15 text-emerald-300',
  'bg-rose-400/15 text-rose-300',
]

const GRACE_SECONDS = 7 * 24 * 3600
const PHASE = ['In progress', 'Awaiting verdict', 'Overdue'] as const

function short(a?: string) {
  return a ? `${a.slice(0, 6)}…${a.slice(-4)}` : ''
}

function fmtDate(tsSec: bigint) {
  return new Date(Number(tsSec) * 1000).toLocaleString()
}

/** Human countdown from now to a target timestamp (ms). Returns null once passed. */
function fmtRemaining(targetMs: number, nowMs: number): string | null {
  const ms = targetMs - nowMs
  if (ms <= 0) return null
  const d = Math.floor(ms / 86_400_000)
  const h = Math.floor((ms % 86_400_000) / 3_600_000)
  const m = Math.floor((ms % 3_600_000) / 60_000)
  const s = Math.floor((ms % 60_000) / 1000)
  if (d > 0) return `${d}d ${h}h`
  if (h > 0) return `${h}h ${m}m`
  if (m > 0) return `${m}m ${s}s`
  return `${s}s`
}

export function VaultCard({
  vault,
  myAddress,
  refresh,
  index = 0,
  readOnly = false,
}: {
  vault: VaultView
  myAddress?: Address
  refresh?: () => void
  index?: number
  readOnly?: boolean
}) {
  const isOwner = !!myAddress && vault.owner.toLowerCase() === myAddress.toLowerCase()
  const isVerifier = !!myAddress && vault.verifier.toLowerCase() === myAddress.toLowerCase()

  // Live clock so the countdown ticks while the vault is still active.
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (vault.status !== 0) return
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [vault.status])

  const createdMs = Number(vault.createdAt) * 1000
  const deadlineMs = Number(vault.deadline) * 1000
  const graceMs = deadlineMs + GRACE_SECONDS * 1000
  const afterDeadline = now >= deadlineMs
  const afterGrace = now >= graceMs
  const phase = now < deadlineMs ? 0 : now < graceMs ? 1 : 2

  // Countdown text + progress fill for the phase strip.
  let countdownText = ''
  let progress = 0
  if (vault.status === 0) {
    if (phase === 0) {
      countdownText = fmtRemaining(deadlineMs, now) ?? 'deadline reached'
      const span = Math.max(1, deadlineMs - createdMs)
      progress = Math.min(100, Math.max(0, ((now - createdMs) / span) * 100))
    } else if (phase === 1) {
      countdownText = `${fmtRemaining(graceMs, now) ?? '0s'} left in grace`
      const span = GRACE_SECONDS * 1000
      progress = Math.min(100, Math.max(0, ((now - deadlineMs) / span) * 100))
    } else {
      countdownText = 'ready to resolve'
      progress = 100
    }
  }

  // One plain-English line, tailored to who is looking.
  function helper(): string {
    if (vault.status !== 0) {
      if (vault.status === 1)
        return isOwner ? 'Kept! Your verifier refunded your stake.' : 'This vow was confirmed successful.'
      return isOwner ? 'Forfeited — your stake was sent to the recipient.' : 'This vow was forfeited.'
    }
    if (phase === 0) {
      if (isOwner) return 'Keep your vow. Your verifier can only act once this timer ends.'
      if (isVerifier) return 'Vow still in progress — you can confirm the outcome after the deadline.'
      return 'Counting down to the deadline; the verifier acts after.'
    }
    if (phase === 1) {
      if (isVerifier) return 'You decide: confirm success (refund) or failure (pay recipient).'
      if (isOwner)
        return 'Your verifier can now confirm success or failure. If they stay silent 7 days, the stake is forfeited.'
      return 'The verifier can confirm the outcome now.'
    }
    if (isOwner) return 'Your verifier went silent. Anyone can now resolve this (stake → recipient).'
    return 'Verifier stayed silent — anyone can resolve this now (stake → recipient).'
  }

  async function run(
    fn: (w: { account: Address; walletClient: ReturnType<typeof getWalletClient> }) => Promise<unknown>,
  ) {
    if (!myAddress) throw new Error('Connect your wallet first')
    const walletClient = getWalletClient()
    await fn({ account: myAddress, walletClient })
    refresh?.()
  }

  return (
    <div className="card animate-fade-up" style={{ animationDelay: `${index * 60}ms` }}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="text-sm font-semibold text-white truncate">
            {vault.goal || '(no description)'}
          </div>
          <div className="mt-1 text-xs text-indigo-300/70">{formatEther(vault.amount)} MON staked</div>
        </div>
        <span className={`badge ${STATUS_CLASS[vault.status]}`}>{STATUS[vault.status]}</span>
      </div>

      {/* Phase + live countdown strip */}
      <div className="mt-3 rounded-xl bg-white/5 px-3 py-2.5 ring-1 ring-white/10">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-medium uppercase tracking-wider text-indigo-300/70">
            {vault.status === 0 ? PHASE[phase] : STATUS[vault.status]}
          </span>
          {vault.status === 0 && (
            <span className="text-sm font-semibold tabular-nums text-white">
              {phase === 0 ? '⏳ ' : ''}
              {countdownText}
            </span>
          )}
        </div>
        {vault.status === 0 && (
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
            <div
              className="h-full rounded-full bg-gradient-to-r from-violet-400 to-fuchsia-400 transition-all duration-1000"
              style={{ width: `${progress}%` }}
            />
          </div>
        )}
        <p className="mt-2 text-[11px] leading-snug text-indigo-200/70">{helper()}</p>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2 text-xs text-indigo-200/80">
        <div>Deadline: {fmtDate(vault.deadline)}</div>
        <div className="text-right">Verifier: {short(vault.verifier)}</div>
        <div>Recipient: {short(vault.recipient)}</div>
        <div className="text-right text-indigo-300/50">
          Made {fmtDate(vault.createdAt).split(',')[0]}
        </div>
      </div>

      {!readOnly && (
        <div className="mt-3 flex flex-wrap gap-2">
          {vault.status === 0 && isOwner && (
            <TxButton
              label="Admit failure"
              variant="ghost"
              successLabel="Forfeited"
              onClick={() => run((w) => writeForfeit(vault.id, w))}
            />
          )}
          {vault.status === 0 && isVerifier && (
            <>
              <TxButton
                label="Confirm success"
                disabled={!afterDeadline}
                successLabel="Released"
                onClick={() => run((w) => writeConfirmSuccess(vault.id, w))}
              />
              <TxButton
                label="Confirm failure"
                variant="ghost"
                disabled={!afterDeadline}
                successLabel="Forfeited"
                onClick={() => run((w) => writeConfirmFailure(vault.id, w))}
              />
            </>
          )}
          {vault.status === 0 && !isOwner && !isVerifier && afterGrace && (
            <TxButton
              label="Resolve timeout"
              variant="ghost"
              successLabel="Forfeited"
              onClick={() => run((w) => writeResolveTimeout(vault.id, w))}
            />
          )}
        </div>
      )}

      <div className="mt-3 text-[11px]">
        <a
          className="text-indigo-300/70 hover:text-indigo-200"
          href={`${EXPLORER_URL}/address/${CONTRACT_ADDRESS}`}
          target="_blank"
          rel="noreferrer"
        >
          view contract on MonadVision ↗
        </a>
      </div>
    </div>
  )
}
