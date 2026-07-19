import { Component, type ReactNode } from 'react'

/**
 * Prevents a single unexpected error (bad RPC response, render throw) from
 * white-screening the whole app. Shows a recoverable message instead.
 */
export class ErrorBoundary extends Component<
  { children: ReactNode },
  { error: Error | null }
> {
  state: { error: Error | null } = { error: null }

  static getDerivedStateFromError(error: Error) {
    return { error }
  }

  componentDidCatch(error: Error) {
    console.error('VOW crashed:', error)
  }

  render() {
    if (this.state.error) {
      return (
        <div className="card-grad mx-auto mt-10 max-w-md text-center">
          <h2 className="text-lg font-semibold text-white">Something went wrong</h2>
          <p className="mt-2 text-sm text-indigo-300/70">
            The app hit an unexpected error. Refresh the page, and make sure your wallet is
            connected to Monad Testnet.
          </p>
          <pre className="mt-3 overflow-auto rounded-lg bg-black/30 p-3 text-left text-[11px] text-rose-300/80">
            {this.state.error.message}
          </pre>
          <button className="btn-primary mt-4" onClick={() => this.setState({ error: null })}>
            Try again
          </button>
        </div>
      )
    }
    return this.props.children
  }
}
