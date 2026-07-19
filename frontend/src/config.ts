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

// Deployed on Monad Testnet (hardened CommitmentVault: verifier!=recipient, goal cap, pull-payment)
export const CONTRACT_ADDRESS = '0x088e7FA7271858f5Fb3E029818AC3e5A174aEEcd' as const
