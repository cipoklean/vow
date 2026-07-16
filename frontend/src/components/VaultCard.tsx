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

function short(a?: string) {
  return a ? `${a.slice(0, 6)}…${a.slice(-4)}` : ''
}

function fmtDate(tsSec: bigint) {
  return new Date(Number(tsSec) * 1000).toLocaleString()
}

function countdown(tsSec: bigint) {
  const ms = Number(tsSec) * 1000 - Date.now()
  if (ms <= 0) return 'passed'
  const d = Math.floor(ms / 86400000)
  const h = Math.floor((ms % 86400000) / 3600000)
  const m = Math.floor((ms % 3600000) / 60000)
  return d > 0 ? `${d}d ${h}h left` : h > 0 ? `${h}h ${m}m left` : `${m}m left`
}

export function VaultCard({
  vault,
  myAddress,
  refresh,
  index = 0,
}: {
  vault: VaultView
  myAddress?: Address
  refresh: () => void
  index?: number
}) {
  const isOwner = !!myAddress && vault.owner.toLowerCase() === myAddress.toLowerCase()
  const isVerifier = !!myAddress && vault.verifier.toLowerCase() === myAddress.toLowerCase()
  const now = Date.now()
  const deadlineMs = Number(vault.deadline) * 1000
  const graceMs = deadlineMs + 7 * 24 * 3600 * 1000
  const afterDeadline = now >= deadlineMs
  const afterGrace = now >= graceMs

  async function run(
    fn: (w: { account: Address; walletClient: ReturnType<typeof getWalletClient> }) => Promise<unknown>,
  ) {
    if (!myAddress) throw new Error('Connect your wallet first')
    const walletClient = getWalletClient()
    await fn({ account: myAddress, walletClient })
    refresh()
  }

  return (
    <div className="card animate-fade-up" style={{ animationDelay: `${index * 60}ms` }}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="text-sm font-semibold text-white truncate">
            {vault.goal || '(no description)'}
          </div>
          <div className="mt-1 text-xs text-indigo-300/70">{formatEther(vault.amount)} MON</div>
        </div>
        <span className={`badge ${STATUS_CLASS[vault.status]}`}>{STATUS[vault.status]}</span>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2 text-xs text-indigo-200/80">
        <div>Deadline: {fmtDate(vault.deadline)}</div>
        <div className="text-right">{afterDeadline ? 'vow period over' : countdown(vault.deadline)}</div>
        <div>Verifier: {short(vault.verifier)}</div>
        <div className="text-right">Recipient: {short(vault.recipient)}</div>
      </div>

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
      {vault.status === 0 && isVerifier && !afterDeadline && (
        <div className="mt-2 text-[11px] text-indigo-300/60">
          Verifier actions unlock after the deadline.
        </div>
      )}
    </div>
  )
}
