// F-06 — the way to Papelera, at the end of Mis propiedades (concept: "la
// Papelera al final de Mis propiedades"). Only while the `papelera` switch is
// on (missing = off; production never shows it).
import { Link } from 'react-router-dom'
import { ChevronRight, Trash2 } from 'lucide-react'
import { useCapabilitySwitch } from '@/lib/capabilitySwitches'
import { PAPELERA_SWITCH } from '../papeleraSwitch'
import { TRASH_LINE } from '../lib/trashDisplay'

export default function PapeleraLink({ className = '' }: { className?: string }) {
  const on = useCapabilitySwitch(PAPELERA_SWITCH)
  if (!on) return null
  return (
    <Link
      to="/app/papelera"
      className={`flex min-h-14 items-center gap-3 rounded-2xl border border-border bg-white px-4 py-3 transition-colors hover:bg-background-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary focus-visible:ring-offset-2 ${className}`}
    >
      <Trash2 aria-hidden="true" className="h-5 w-5 shrink-0 text-text-secondary" strokeWidth={2} />
      <span className="min-w-0 flex-1">
        <span className="block font-sans text-base font-medium text-ink">Papelera</span>
        <span className="block text-sm text-text-secondary">{TRASH_LINE}</span>
      </span>
      <ChevronRight aria-hidden="true" className="h-5 w-5 shrink-0 text-text-secondary" strokeWidth={2} />
    </Link>
  )
}
