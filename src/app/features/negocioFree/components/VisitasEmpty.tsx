// PRO-14 — Visitas with none yet (concept F50 w-visitas-empty): what will
// appear here, and his visiting hours at hand — the one thing worth doing
// before the first visit. Shown by the agenda (AgendaSection) in place of an
// empty week, while `webNegocioFree` is on.
import { Link } from 'react-router-dom'
import { CalendarDays, ChevronRight, Clock } from 'lucide-react'
import { FOCUS_RING } from '@/app/components/ui/states'
import type { VisitHours } from '@/app/features/visitas/visitasService'
import { W, hoursSummary } from '../negocioFreeWords'

export default function VisitasEmpty({ hours }: { hours: VisitHours | null }) {
  return (
    <section
      aria-label={W.noVisitsTitle}
      className="mb-10 flex flex-col items-center gap-2 rounded-[20px] border border-border bg-white px-5 py-12 text-center shadow-light sm:px-10 sm:py-14"
      data-testid="visitas-empty"
    >
      <span aria-hidden="true" className="mb-1.5 flex size-[60px] items-center justify-center rounded-full bg-green-soft text-secondary">
        <CalendarDays className="h-[26px] w-[26px]" strokeWidth={2} />
      </span>
      <h2 className="font-serif text-[22px] font-normal leading-tight text-ink [text-wrap:balance]">{W.noVisitsTitle}</h2>
      <p className="max-w-[520px] text-[15px] leading-5 text-ink-secondary">{W.noVisitsLine}</p>
      <Link
        to="/app/visitas/horario"
        className={`mt-3.5 flex w-full max-w-[420px] items-center gap-3 rounded-[16px] bg-white px-4 py-3 text-left inset-ring-1 inset-ring-border transition-colors hover:bg-surface-muted ${FOCUS_RING}`}
      >
        <span aria-hidden="true" className="flex size-10 shrink-0 items-center justify-center rounded-[12px] bg-green-soft text-green-d">
          <Clock className="h-5 w-5" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-sans text-base font-medium text-ink">{W.hoursTitle}</span>
          <span className="block text-[15px] text-ink-secondary">{hoursSummary(hours)}</span>
        </span>
        <ChevronRight aria-hidden="true" className="h-5 w-5 shrink-0 text-ink-secondary" />
      </Link>
    </section>
  )
}
