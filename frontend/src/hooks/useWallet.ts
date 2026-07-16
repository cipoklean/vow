import { useEffect, useState, useCallback } from 'react'

declare global {
  interface Window {
    ethereum?: any
  }
}

const MONAD_CHAIN_ID_HEX = '0x279f'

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
        try {
          await window.ethereum.request({
            method: 'wallet_switchEthereumChain',
            params: [{ chainId: MONAD_CHAIN_ID_HEX }],
          })
        } catch {
          // Chain not added (or switch failed) -> add it. addEthereumChain also switches to it.
          await window.ethereum.request({
            method: 'wallet_addEthereumChain',
            params: [
              {
                chainId: MONAD_CHAIN_ID_HEX,
                chainName: 'Monad Testnet',
                rpcUrls: ['https://testnet-rpc.monad.xyz/'],
                nativeCurrency: { name: 'MON', symbol: 'MON', decimals: 18 },
                blockExplorerUrls: ['https://testnet.monadexplorer.com'],
              },
            ],
          })
        }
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

  const disconnect = useCallback(() => {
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
