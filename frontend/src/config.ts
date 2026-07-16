import { defineChain } from 'viem'

export const monadTestnet = defineChain({
  id: 10143,
  name: 'Monad Testnet',
  nativeCurrency: { name: 'MON', symbol: 'MON', decimals: 18 },
  rpcUrls: { default: { http: ['https://testnet-rpc.monad.xyz/'] } },
  blockExplorers: {
    default: { name: 'MonadVision', url: 'https://testnet.monadexplorer.com' },
  },
  testnet: true,
})

export const RPC_URL = 'https://testnet-rpc.monad.xyz/'
export const EXPLORER_URL = 'https://testnet.monadexplorer.com'

// TODO: replace with the address printed by `forge script ... --broadcast`
export const CONTRACT_ADDRESS = '0x0a5cd59a19EDa28078B18860eBEC23ed489A68db' as const
