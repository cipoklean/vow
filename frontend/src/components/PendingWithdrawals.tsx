import { useEffect, useState, useCallback } from 'react'
import { type Address } from 'viem'
import { fetchPending, writeWithdraw, getWalletClient, formatEther } from '../lib/contract'
import { TxButton } from './TxButton'

/**
 * Surfaces ETH that was queued for the connected address because a direct on-chain
 * push failed (e.g. a contract wallet that reverts on receive). The user pulls it via
 * withdraw(). fetchPending() tolerates an older contract build that lacks the view, so
 * this stays hidden and harmless against a pre-upgrade deployment.
 */
export function PendingWithdrawals({ myAddress }: { myAddress?: Address }) {
  const [pending, setPending] = useState<bigint>(0n)

  const refresh = useCallback(async () => {
    if (!myAddress) {
      setPending(0n)
      return
    }
    try {
      setPending(await fetchPending(myAddress))
    } catch {
      setPending(0n)
    }
  }, [myAddress])

  useEffect(() => {
    refresh()
  }, [refresh])

  if (!myAddress || pending <= 0n) return null

  return (
    <div className="card-grad mt-4 flex flex-wrap items-center justify-between gap-3 animate-fade-up">
      <div className="text-sm text-indigo-100">
        You have{' '}
        <span className="font-semibold text-white">{formatEther(pending)} MON</span> queued from a
        vault payout that couldn&apos;t be sent automatically — claim it.
      </div>
      <TxButton
        label="Claim funds"
        successLabel="Claimed"
        onClick={async () => {
          const walletClient = getWalletClient()
          await writeWithdraw({ account: myAddress, walletClient })
          await refresh()
        }}
      />
    </div>
  )
}
