import { useEffect, useState, useCallback } from 'react'
import { fetchTotalVaults, fetchVault, type VaultView } from '../lib/contract'
import { VaultCard } from './VaultCard'
import { EmptyState } from './EmptyState'

export function Wall() {
  const [vaults, setVaults] = useState<VaultView[]>([])
  const [loading, setLoading] = useState(false)

  const refresh = useCallback(async () => {
    setLoading(true)
    try {
      const total = await fetchTotalVaults()
      const n = Number(total)
      const ids: bigint[] = []
      const cap = Math.min(n, 200)
      for (let i = 1; i <= cap; i++) ids.push(BigInt(i))
      const vs = (
        await Promise.all(
          ids.map(async (id) => {
            try {
              return await fetchVault(id)
            } catch {
              return null
            }
          }),
        )
      ).filter((v): v is VaultView => v !== null)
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
    return <EmptyState title="The wall is empty" subtitle="Once vows are made on Monad Testnet they'll appear here for everyone to see." />
  return (
    <div className="grid gap-3 md:grid-cols-2">
      {vaults.map((v, i) => (
        <VaultCard key={v.id.toString()} vault={v} refresh={refresh} index={i} />
      ))}
    </div>
  )
}
