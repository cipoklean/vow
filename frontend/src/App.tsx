import { useState } from 'react'
import { type Address } from 'viem'
import { useWallet } from './hooks/useWallet'
import { CreateVault } from './components/CreateVault'
import { MyVows } from './components/MyVows'
import { VerifyVows } from './components/VerifyVows'
import { Wall } from './components/Wall'
import { Explore } from './components/Explore'
import { PendingWithdrawals } from './components/PendingWithdrawals'
import { ErrorBoundary } from './components/ErrorBoundary'
import { CONTRACT_ADDRESS } from './config'

const TABS = ['Create', 'My Vows', 'Verifying', 'Wall', 'Explore'] as const
type Tab = (typeof TABS)[number]

function short(a?: string) {
  return a ? `${a.slice(0, 6)}…${a.slice(-4)}` : ''
}

export default function App() {
  const { address, connecting, error, connect, disconnect, isCorrectNetwork } = useWallet()
  const [tab, setTab] = useState<Tab>('Create')

  const notDeployed = CONTRACT_ADDRESS.toLowerCase() === '0x0000000000000000000000000000000000000000'

  return (
    <div className="mx-auto max-w-3xl px-4 py-6 md:py-8">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            <span className="bg-gradient-to-r from-violet-400 to-fuchsia-400 bg-clip-text text-transparent">
              VOW
            </span>
          </h1>
          <p className="text-xs text-indigo-300/70">stake your willpower · on Monad</p>
        </div>
        <div>
          {address ? (
            <div className="flex items-center gap-2">
              <span className="badge bg-white/10 text-indigo-100">{short(address)}</span>
              <button className="btn-ghost" onClick={disconnect}>
                Disconnect wallet
              </button>
            </div>
          ) : (
            <button className="btn-primary" onClick={connect} disabled={connecting}>
              {connecting ? 'Connecting…' : 'Connect wallet'}
            </button>
          )}
        </div>
      </header>

      {notDeployed && (
        <div className="mt-4 rounded-xl bg-amber-400/10 px-4 py-3 text-xs text-amber-200">
          Contract not deployed yet — set <code>CONTRACT_ADDRESS</code> in <code>src/config.ts</code> after
          running the deploy script.
        </div>
      )}
      {address && !isCorrectNetwork && (
        <div className="mt-4 rounded-xl bg-rose-400/10 px-4 py-3 text-xs text-rose-200">
          Wrong network. Switch to Monad Testnet (chainId 10143) in your wallet.
        </div>
      )}
      {error && (
        <div className="mt-4 rounded-xl bg-rose-400/10 px-4 py-3 text-xs text-rose-200">{error}</div>
      )}
      {address && <PendingWithdrawals myAddress={address as Address | undefined} />}

      <nav className="mt-6 flex flex-wrap gap-2">
        {TABS.map((t) => (
          <button key={t} onClick={() => setTab(t)} className={t === tab ? 'btn-primary' : 'btn-ghost'}>
            {t}
          </button>
        ))}
      </nav>

      <main key={tab} className="mt-6 animate-fade-up">
        <ErrorBoundary>
          {tab === 'Create' && (
            <CreateVault myAddress={address as Address | undefined} onCreated={() => setTab('My Vows')} />
          )}
          {tab === 'My Vows' && <MyVows myAddress={address as Address | undefined} />}
          {tab === 'Verifying' && <VerifyVows myAddress={address as Address | undefined} />}
          {tab === 'Wall' && <Wall myAddress={address as Address | undefined} />}
        {tab === 'Explore' && <Explore />}
        </ErrorBoundary>
      </main>

      <footer className="mt-10 text-center text-[11px] text-indigo-300/40">
        VOW · a verifier-enforced commitment vault · Monad Testnet
      </footer>
    </div>
  )
}
