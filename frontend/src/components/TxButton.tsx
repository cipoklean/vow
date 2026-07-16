import { useState, type ReactNode } from 'react'

export function TxButton({
  label,
  onClick,
  disabled,
  variant = 'primary',
  successLabel = 'Done',
}: {
  label: ReactNode
  onClick: () => Promise<void>
  disabled?: boolean
  variant?: 'primary' | 'ghost'
  successLabel?: string
}) {
  const [pending, setPending] = useState(false)
  const [done, setDone] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  async function handle() {
    setPending(true)
    setErr(null)
    try {
      await onClick()
      setDone(true)
      setTimeout(() => setDone(false), 2500)
    } catch (e: any) {
      setErr(e?.shortMessage || e?.message || 'Transaction failed')
    } finally {
      setPending(false)
    }
  }

  return (
    <div className="flex flex-col items-start gap-1">
      <button
        className={variant === 'primary' ? 'btn-primary' : 'btn-ghost'}
        disabled={disabled || pending}
        onClick={handle}
      >
        {pending ? (
          <span className="inline-flex items-center gap-2">
            <span className="spinner" /> working…
          </span>
        ) : done ? (
          <span className="inline-flex items-center gap-1">
            <span className="tick-pop">✓</span> {successLabel}
          </span>
        ) : (
          label
        )}
      </button>
      {err && <span className="text-xs text-rose-300">{err}</span>}
    </div>
  )
}
