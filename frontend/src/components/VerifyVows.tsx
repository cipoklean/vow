import { useEffect, useState, useCallback } from 'react'
import { type Address } from 'viem'
import { fetchVerifierVaultIds, fetchVault, type VaultView } from '../lib/contract'
import { VaultCard } from './VaultCard'
import { EmptyState } from './EmptyState'

export function VerifyVows({ myAddress }: { myAddress?: Address }) {
  const [vaults, setVaults] = useState<VaultView[]>([])
  const [loading, setLoading] = useState(false)

  const refresh = useCallback(async () => {
    if (!myAddress) {
      setVaults([])
      return
    }
    setLoading(true)
    try {
      const ids = await fetchVerifierVaultIds(myAddress)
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

  if (!myAddress)
    return <p className="text-sm text-indigo-300/70">Connect your wallet to see vows you're verifying.</p>
  if (loading) return <p className="text-sm text-indigo-300/70">Loading…</p>
  if (vaults.length === 0)
    return (
      <EmptyState
        title="Nothing to verify"
        subtitle="When someone puts you down as their verifier, their vow shows up here after they create it."
      />
    )
  return (
    <div className="grid gap-3 md:grid-cols-2">
      {vaults.map((v, i) => (
        <VaultCard key={v.id.toString()} vault={v} myAddress={myAddress} refresh={refresh} index={i} />
      ))}
    </div>
  )
}
