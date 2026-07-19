import { useEffect, useState, useCallback } from 'react'
import { ensureMonadNetwork } from '../lib/contract'

declare global {
  interface Window {
    ethereum?: any
  }
}

export function useWallet() {
  const [address, setAddress] = useState<string | undefined>(undefined)
  const [chainId, setChainId] = useState<number | undefined>(undefined)
  const [connecting, setConnecting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const ensureNetwork = useCallback(async () => {
    if (!window.ethereum) return false
    try {
      const cid = await window.ethereum.request({ method: 'eth_chainId' })
      const id = parseInt(cid as string, 16)
      setChainId(id)
      if (id !== 10143) {
        // Single source of truth for switching/adding Monad lives in lib/contract.
        await ensureMonadNetwork()
        const cid2 = await window.ethereum.request({ method: 'eth_chainId' })
        setChainId(parseInt(cid2 as string, 16))
      }
      return true
    } catch (e: any) {
      setError(e?.message || 'Network switch failed')
      return false
    }
  }, [])

  const connect = useCallback(async () => {
    if (!window.ethereum) {
      setError('No injected wallet — install MetaMask')
      return
    }
    setConnecting(true)
    setError(null)
    try {
      const accounts = await window.ethereum.request({ method: 'eth_requestAccounts' })
      setAddress(accounts[0] as string)
      await ensureNetwork()
    } catch (e: any) {
      setError(e?.message || 'Connect failed')
    } finally {
      setConnecting(false)
    }
  }, [ensureNetwork])

  const disconnect = useCallback(async () => {
    // Actually revoke the dapp's wallet permission so the next connect re-prompts,
    // instead of silently reconnecting to the already-authorized account.
    try {
      await window.ethereum?.request({
        method: 'wallet_revokePermissions',
        params: [{ eth_accounts: {} }],
      })
    } catch {
      // Wallet may not support revokePermissions; clearing local state is still correct.
    }
    setAddress(undefined)
    setChainId(undefined)
    setError(null)
  }, [])

  useEffect(() => {
    if (!window.ethereum) return
    const onAccounts = (a: string[]) => setAddress(a[0])
    const onChain = (c: string) => setChainId(parseInt(c, 16))
    window.ethereum.on?.('accountsChanged', onAccounts)
    window.ethereum.on?.('chainChanged', onChain)
    window.ethereum
      .request({ method: 'eth_accounts' })
      .then((a: string[]) => {
        if (a?.[0]) setAddress(a[0])
      })
      .catch(() => {})
    window.ethereum
      .request({ method: 'eth_chainId' })
      .then((c: string) => setChainId(parseInt(c, 16)))
      .catch(() => {})
    return () => {
      window.ethereum?.removeListener?.('accountsChanged', onAccounts)
      window.ethereum?.removeListener?.('chainChanged', onChain)
    }
  }, [])

  return {
    address,
    chainId,
    connecting,
    error,
    connect,
    disconnect,
    ensureNetwork,
    isCorrectNetwork: chainId === 10143,
  }
}
