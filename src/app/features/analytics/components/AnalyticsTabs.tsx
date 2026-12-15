import { useRef, type KeyboardEvent } from 'react'
import { FOCUS_RING } from '@/app/components/ui/states'

export type AnalyticsTab = 'general' | 'mapa' | 'propiedad' | 'comparar' | 'mercado'
export const TABS: Array<{ value: AnalyticsTab; label: string }> = [
  { value: 'general', label: 'General' },
  { value: 'mapa', label: 'Mapa' },
  { value: 'propiedad', label: 'Propiedad' },
  // NEG-07
  { value: 'comparar', label: 'Comparar' },
  { value: 'mercado', label: 'Mercado' },
]

/** NEG-06/07 — Analítica's tabs (board w-an-general's header). ← → move between them. On a phone the row scrolls. */
export default function AnalyticsTabs<T extends string = AnalyticsTab>({ value, onChange, tabs = TABS as unknown as Array<{ value: T; label: string }> }: {
  value: T
  onChange: (t: T) => void
  /** NEG-24: an inmobiliaria's Analítica has its own tabs (General, Equipo). */
  tabs?: Array<{ value: T; label: string }>
}) {
  const refs = useRef<(HTMLButtonElement | null)[]>([])
  const onKey = (e: KeyboardEvent<HTMLButtonElement>, i: number) => {
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
    if (!step) return
    e.preventDefault()
    const n = (i + step + tabs.length) % tabs.length
    onChange(tabs[n]!.value)
    refs.current[n]?.focus()
  }
  return (
    <div role="tablist" aria-label="Analítica" className="inline-flex max-w-full overflow-x-auto rounded-full bg-surface-strong p-1 [scrollbar-width:none]">
      {tabs.map((t, i) => {
        const on = t.value === value
        return (
          <button
            key={t.value}
            ref={(el) => { refs.current[i] = el }}
            type="button"
            role="tab"
            id={`analytics-tab-${t.value}`}
            aria-selected={on}
            aria-controls="analytics-tabpanel"
            tabIndex={on ? 0 : -1}
            onClick={() => onChange(t.value)}
            onKeyDown={(e) => onKey(e, i)}
            className={`h-10 shrink-0 rounded-full px-3 font-sans text-[15px] font-medium sm:px-5 ${on ? 'bg-white text-ink shadow-light' : 'text-ink-secondary hover:text-ink'} ${FOCUS_RING}`}
          >
            {t.label}
          </button>
        )
      })}
    </div>
  )
}
