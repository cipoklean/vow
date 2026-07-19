import {
  createPublicClient,
  createWalletClient,
  custom,
  http,
  parseEther,
  formatEther,
  type PublicClient,
  type WalletClient,
  type Address,
  type Hash,
} from 'viem'
import { monadTestnet, RPC_URL, EXPLORER_URL, CONTRACT_ADDRESS } from '../config'
import abiJson from '../abi.json'
// Typed loosely so viem accepts the JSON ABI
const abi: any = abiJson

export const publicClient = createPublicClient({
  chain: monadTestnet,
  transport: http(RPC_URL),
})

export function getWalletClient(): WalletClient {
  if (typeof window === 'undefined' || !window.ethereum) {
    throw new Error('No injected wallet found. Install MetaMask.')
  }
  return createWalletClient({ chain: monadTestnet, transport: custom(window.ethereum) })
}

/**
 * Broadcast a tx (writeContract returns the hash as soon as the wallet signs) and then
 * WAIT for it to be mined. If it reverts on-chain we throw, so the UI never shows a
 * false "success" for a transaction that actually failed.
 */
async function broadcastAndConfirm(
  walletClient: WalletClient,
  account: Address,
  request: any,
): Promise<Hash> {
  const hash = await walletClient.writeContract(request as any)
  const receipt = await publicClient.waitForTransactionReceipt({ hash, timeout: 120_000 })
  if (receipt.status !== 'success') {
    throw new Error('Transaction reverted on-chain')
  }
  return hash
}

export async function ensureMonadNetwork() {
  if (typeof window === 'undefined' || !window.ethereum) return
  const hex = '0x279f'
  try {
    await window.ethereum.request({ method: 'wallet_switchEthereumChain', params: [{ chainId: hex }] })
  } catch {
    try {
      await window.ethereum.request({
        method: 'wallet_addEthereumChain',
        params: [
          {
            chainId: hex,
            chainName: 'Monad Testnet',
            nativeCurrency: { name: 'MON', symbol: 'MON', decimals: 18 },
            rpcUrls: [RPC_URL],
            blockExplorerUrls: [EXPLORER_URL],
          },
        ],
      })
    } catch {
      // best-effort; viem surfaces a clear error if the chain is still wrong
    }
  }
}

export type VaultView = {
  id: bigint
  owner: Address
  verifier: Address
  recipient: Address
  amount: bigint
  deadline: bigint
  goal: string
  status: number
  createdAt: bigint
}

export async function fetchVault(id: bigint): Promise<VaultView> {
  const v = (await publicClient.readContract({
    address: CONTRACT_ADDRESS,
    abi,
    functionName: 'getVault',
    args: [id],
  })) as any
  return { id, ...v }
}

/**
 * Fetch many vaults with a bounded number of in-flight RPC calls. An unbounded
 * Promise.all over hundreds of ids hammers the public RPC and can get rate-limited
 * (cards then silently fail to load). This keeps at most `concurrency` calls live.
 */
export async function fetchVaultsBatched(
  ids: bigint[],
  concurrency = 8,
): Promise<(VaultView | null)[]> {
  const out: (VaultView | null)[] = new Array(ids.length)
  if (ids.length === 0) return out
  let cursor = 0
  async function worker() {
    while (cursor < ids.length) {
      const i = cursor++
      try {
        out[i] = await fetchVault(ids[i])
      } catch {
        out[i] = null
      }
    }
  }
  await Promise.all(
    Array.from({ length: Math.min(concurrency, ids.length) }, () => worker()),
  )
  return out
}

export async function fetchUserVaultIds(owner: Address): Promise<bigint[]> {
  return (await publicClient.readContract({
    address: CONTRACT_ADDRESS,
    abi,
    functionName: 'getUserVaults',
    args: [owner],
  })) as bigint[]
}

export async function fetchVerifierVaultIds(verifier: Address): Promise<bigint[]> {
  return (await publicClient.readContract({
    address: CONTRACT_ADDRESS,
    abi,
    functionName: 'getVerifiedVaults',
    args: [verifier],
  })) as bigint[]
}

/**
 * Vaults where `recipient` was named as the payee-if-failed. Throws if the
 * deployed contract predates the recipient index (the read reverts because the
 * selector doesn't exist) — callers use that to fall back to a bounded scan.
 */
export async function fetchRecipientVaultIds(recipient: Address): Promise<bigint[]> {
  return (await publicClient.readContract({
    address: CONTRACT_ADDRESS,
    abi,
    functionName: 'getRecipientVaults',
    args: [recipient],
  })) as bigint[]
}

export async function fetchTotalVaults(): Promise<bigint> {
  return (await publicClient.readContract({
    address: CONTRACT_ADDRESS,
    abi,
    functionName: 'totalVaults',
  })) as bigint
}

/** Connected wallet's native MON balance. */
export async function fetchBalance(owner: Address): Promise<bigint> {
  if (!owner) return 0n
  return publicClient.getBalance({ address: owner })
}

/**
 * Funds that were queued for `to` (a direct push failed on-chain, e.g. a contract wallet
 * that reverts on receive). The deployed contract may be an older build that lacks this
 * view, so we tolerate a failure and report 0 — the withdraw UI simply stays hidden.
 */
export async function fetchPending(to: Address): Promise<bigint> {
  try {
    return (await publicClient.readContract({
      address: CONTRACT_ADDRESS,
      abi,
      functionName: 'pendingWithdrawals',
      args: [to],
    })) as bigint
  } catch {
    return 0n
  }
}

export type WriteCtx = { account: Address; walletClient: WalletClient }

export async function writeCreateVault(a: {
  verifier: Address
  recipient: Address
  deadline: bigint
  goal: string
  valueWei: bigint
} & WriteCtx): Promise<Hash> {
  await ensureMonadNetwork()
  return broadcastAndConfirm(a.walletClient, a.account, {
    address: CONTRACT_ADDRESS,
    abi,
    functionName: 'createVault',
    args: [a.verifier, a.recipient, a.deadline, a.goal],
    value: a.valueWei,
    account: a.account,
    chain: monadTestnet,
  })
}

export async function writeConfirmSuccess(id: bigint, w: WriteCtx): Promise<Hash> {
  await ensureMonadNetwork()
  return broadcastAndConfirm(w.walletClient, w.account, {
    address: CONTRACT_ADDRESS,
    abi,
    functionName: 'confirmSuccess',
    args: [id],
    account: w.account,
    chain: monadTestnet,
  })
}

export async function writeConfirmFailure(id: bigint, w: WriteCtx): Promise<Hash> {
  await ensureMonadNetwork()
  return broadcastAndConfirm(w.walletClient, w.account, {
    address: CONTRACT_ADDRESS,
    abi,
    functionName: 'confirmFailure',
    args: [id],
    account: w.account,
    chain: monadTestnet,
  })
}

export async function writeForfeit(id: bigint, w: WriteCtx): Promise<Hash> {
  await ensureMonadNetwork()
  return broadcastAndConfirm(w.walletClient, w.account, {
    address: CONTRACT_ADDRESS,
    abi,
    functionName: 'forfeit',
    args: [id],
    account: w.account,
    chain: monadTestnet,
  })
}

export async function writeResolveTimeout(id: bigint, w: WriteCtx): Promise<Hash> {
  await ensureMonadNetwork()
  return broadcastAndConfirm(w.walletClient, w.account, {
    address: CONTRACT_ADDRESS,
    abi,
    functionName: 'resolveTimeout',
    args: [id],
    account: w.account,
    chain: monadTestnet,
  })
}

export async function writeWithdraw(w: WriteCtx): Promise<Hash> {
  await ensureMonadNetwork()
  return broadcastAndConfirm(w.walletClient, w.account, {
    address: CONTRACT_ADDRESS,
    abi,
    functionName: 'withdraw',
    args: [],
    account: w.account,
    chain: monadTestnet,
  })
}

export { parseEther, formatEther }
