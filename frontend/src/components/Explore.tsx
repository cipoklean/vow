import { useEffect, useState, useCallback } from 'react'
import { fetchTotalVaults, fetchVaultsBatched, type VaultView } from '../lib/contract'
import { VaultCard } from './VaultCard'
import { EmptyState } from './EmptyState'

/**
 * Opt-in PUBLIC feed. Unlike the (private, linked-only) Wall tab, Explore shows
 * everyone's vows on Monad Testnet — clearly labeled and read-only so there's no
 * confusion about it being public, and no role-based action buttons are shown.
 */
const EXPLORE_CAP = 50

export function Explore() {
  const [vaults, setVaults] = useState<VaultView[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(false)

  const refresh = useCallback(async () => {
    setLoading(true)
    try {
      const n = Number(await fetchTotalVaults())
      setTotal(n)
      if (n === 0) {
        setVaults([])
        return
      }
      // Newest first: walk backwards from the latest vault id.
      const count = Math.min(n, EXPLORE_CAP)
      const ids: bigint[] = []
      for (let i = 0; i < count; i++) ids.push(BigInt(n - i))
      const vs = (await fetchVaultsBatched(ids, 8)).filter(
        (v): v is VaultView => v !== null,
      )
      setVaults(vs)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    refresh()
  }, [refresh])

  if (loading) return <p className="text-sm text-indigo-300/70">Loading…</p>
  if (vaults.length === 0)
    return (
      <EmptyState
        title="No vows on-chain yet"
        subtitle="When anyone makes a vow on Monad Testnet it shows up here, public for everyone to see."
      />
    )
  return (
    <div>
      <p className="mb-3 text-[11px] text-indigo-300/60">
        Public feed · {total} {total === 1 ? 'vow' : 'vows'} on Monad Testnet, newest first
        (showing {vaults.length}).
      </p>
      <div className="grid gap-3 md:grid-cols-2">
        {vaults.map((v, i) => (
          <VaultCard key={v.id.toString()} vault={v} readOnly index={i} />
        ))}
      </div>
    </div>
  )
}
