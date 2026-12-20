// VAR-60 (m-w-stats) — the small pieces of Analítica on a phone: the period as
// one choice at the right of the title, and what waits for the computer.
import { Monitor } from 'lucide-react'
import { ChevronDown } from 'lucide-react'
import type { PeriodKey } from '../types'

const OPTIONS: Array<{ key: PeriodKey; label: string }> = [
  { key: '7', label: '7 días' },
  { key: '30', label: '30 días' },
  { key: '90', label: '90 días' },
]

/** «30 días ▾», a native choice (the phone's own list opens). */
export function PeriodSelect({ value, onChange }: { value: PeriodKey; onChange: (p: PeriodKey) => void }) {
  return (
    <span className="relative inline-flex">
      <select
        aria-label="Periodo"
        value={value}
        onChange={(e) => onChange(e.target.value as PeriodKey)}
        className="h-12 cursor-pointer appearance-none rounded-full border border-border bg-white pl-5 pr-11 font-sans text-[17px] font-medium text-ink outline-none focus-visible:ring-2 focus-visible:ring-secondary"
      >
        {OPTIONS.map((o) => <option key={o.key} value={o.key}>{o.label}</option>)}
      </select>
      <ChevronDown aria-hidden="true" className="pointer-events-none absolute right-4 top-1/2 h-5 w-5 -translate-y-1/2 text-ink" />
    </span>
  )
}

/** The part of Analítica the phone does not draw. */
export function OnComputerNote() {
  return (
    <div className="flex items-start gap-3.5 rounded-[20px] bg-green-soft px-4 py-4" data-testid="on-computer-note">
      <Monitor aria-hidden="true" className="mt-0.5 h-8 w-8 shrink-0 text-secondary" strokeWidth={1.6} />
      <div className="min-w-0">
        <p className="font-sans text-[18px] font-medium leading-snug text-secondary">Mapa de calor, Comparar y descargas</p>
        <p className="text-[18px] leading-snug text-ink-secondary">En la computadora.</p>
      </div>
    </div>
  )
}
