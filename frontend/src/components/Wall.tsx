import { useEffect, useState, useCallback } from 'react'
import { type Address } from 'viem'
import {
  fetchTotalVaults,
  fetchUserVaultIds,
  fetchVerifierVaultIds,
  fetchRecipientVaultIds,
  fetchVaultsBatched,
  type VaultView,
} from '../lib/contract'
import { VaultCard } from './VaultCard'
import { EmptyState } from './EmptyState'

/**
 * The Wall is a *linked-only* view: it only shows vaults the connected wallet is
 * part of — as the maker (owner), the verifier, or the named recipient. A random
 * address sees nothing it isn't linked to. (On a public chain the data is still
 * readable via the explorer/contract directly; this is UI-level filtering so the
 * app never surfaces other people's vows to you.)
 *
 * All three roles have on-chain indexes (owner / verifier / recipient), so we read
 * exactly the vaults we care about — no chain-wide scan. Only if the deployed
 * contract predates the recipient index do we fall back to a bounded (<=200) scan
 * to find recipient-linked vaults.
 */
const SCAN_CAP = 200
const CONCURRENCY = 8

export function Wall({ myAddress }: { myAddress?: Address }) {
  const [vaults, setVaults] = useState<VaultView[]>([])
  const [loading, setLoading] = useState(false)

  const refresh = useCallback(async () => {
    if (!myAddress) {
      setVaults([])
      return
    }
    const me = myAddress.toLowerCase()
    setLoading(true)
    try {
      // Owner & verifier indexes always exist on the deployed contract.
      const [ownerIds, verifierIds, total] = await Promise.all([
        fetchUserVaultIds(myAddress).catch(() => [] as bigint[]),
        fetchVerifierVaultIds(myAddress).catch(() => [] as bigint[]),
        fetchTotalVaults().catch(() => 0n),
      ])

      const idSet = new Set<bigint>([...ownerIds, ...verifierIds])

      // Recipient index: present on the current contract. If the read reverts
      // (an older deployment lacks the function), fall back to a bounded scan.
      try {
        const recipientIds = await fetchRecipientVaultIds(myAddress)
        for (const id of recipientIds) idSet.add(id)
      } catch {
        const n = Number(total)
        const cap = Math.min(n, SCAN_CAP)
        const scanIds: bigint[] = []
        for (let i = 1; i <= cap; i++) scanIds.push(BigInt(i))
        const scanned = await fetchVaultsBatched(scanIds, CONCURRENCY)
        for (const v of scanned) {
          if (v && v.recipient.toLowerCase() === me) idSet.add(v.id)
        }
      }

      const vs = (await fetchVaultsBatched([...idSet], CONCURRENCY)).filter(
        (v): v is VaultView => v !== null,
      )
      setVaults(vs)
    } finally {
      setLoading(false)
    }
  }, [myAddress])

  useEffect(() => {
    refresh()
  }, [refresh])

  if (!myAddress)
    return (
      <EmptyState
        title="Connect your wallet"
        subtitle="The wall only shows vows you're part of — as the maker, the verifier, or the recipient. Connect to see yours."
      />
    )
  if (loading) return <p className="text-sm text-indigo-300/70">Loading…</p>
  if (vaults.length === 0)
    return (
      <EmptyState
        title="No linked vows"
        subtitle="When you make a vow, verify one, or are named as a recipient, it shows up here. Until then the wall is empty for you."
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
