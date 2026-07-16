import { useEffect, useState, useCallback } from 'react'
import { type Address } from 'viem'
import { fetchUserVaultIds, fetchVault, type VaultView } from '../lib/contract'
import { VaultCard } from './VaultCard'
import { EmptyState } from './EmptyState'

export function MyVows({ myAddress }: { myAddress?: Address }) {
  const [vaults, setVaults] = useState<VaultView[]>([])
  const [loading, setLoading] = useState(false)

  const refresh = useCallback(async () => {
    if (!myAddress) {
      setVaults([])
      return
    }
    setLoading(true)
    try {
      const ids = await fetchUserVaultIds(myAddress)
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
  }, [myAddress])

  useEffect(() => {
    refresh()
  }, [refresh])

  if (!myAddress) return <p className="text-sm text-indigo-300/70">Connect your wallet to see your vows.</p>
  if (loading) return <p className="text-sm text-indigo-300/70">Loading…</p>
  if (vaults.length === 0)
    return <EmptyState title="No vows yet" subtitle="Make your first vow above — stake MON and pick a verifier who'll keep you honest." />
  return (
    <div className="grid gap-3 md:grid-cols-2">
      {vaults.map((v, i) => (
        <VaultCard key={v.id.toString()} vault={v} myAddress={myAddress} refresh={refresh} index={i} />
      ))}
    </div>
  )
}
