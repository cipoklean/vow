export function EmptyState({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <div className="flex animate-fade-up flex-col items-center justify-center rounded-2xl border border-dashed border-white/10 px-6 py-12 text-center">
      <svg className="animate-floaty" width="92" height="92" viewBox="0 0 96 96" fill="none" aria-hidden="true">
        <rect x="16" y="24" width="64" height="52" rx="12" stroke="#a78bfa" strokeOpacity="0.45" strokeWidth="2.5" />
        <circle cx="48" cy="50" r="13" stroke="#c4b5fc" strokeOpacity="0.8" strokeWidth="2.5" />
        <path
          d="M44 50 v-3.5 a4 4 0 0 1 8 0 v3.5"
          stroke="#c4b5fc"
          strokeOpacity="0.8"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
        <circle cx="48" cy="51" r="2.4" fill="#c4b5fc" />
        <line x1="24" y1="74" x2="72" y2="74" stroke="#a78bfa" strokeOpacity="0.25" strokeWidth="2" strokeDasharray="3 5" />
      </svg>
      <p className="mt-4 text-sm font-semibold text-white">{title}</p>
      <p className="mt-1 max-w-xs text-xs leading-relaxed text-indigo-300/70">{subtitle}</p>
    </div>
  )
}
