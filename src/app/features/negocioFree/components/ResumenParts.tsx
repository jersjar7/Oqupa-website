// PRO-14 / PRO-15 — the cards both Resumen pages draw the same way: the
// card shells, the icon bubble, «N dueños piden ayuda» (with how many he used
// this month) and the failed-read card.
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { AlertCircle, Inbox } from 'lucide-react'
import { useAvailableLeads, useClaimStatus } from '@/hooks/useRealtorLeads'
import Button from '@/app/components/ui/Button'
import { FOCUS_RING } from '@/app/components/ui/states'
import { LOAD_FAILED } from '@/app/features/negocio/services/negocioService'
import { W, leadsTitle, usedLine } from '../negocioFreeWords'

const CARD = 'min-w-0 rounded-[20px] border border-border bg-white shadow-light'
export const LINK_CARD = `${CARD} flex min-h-[88px] items-center gap-3.5 px-5 py-4 transition-colors hover:bg-surface-muted ${FOCUS_RING}`
export function IconBubble({ children, white = false }: { children: ReactNode; white?: boolean }) {
  return (
    <span aria-hidden="true" className={`flex size-11 shrink-0 items-center justify-center rounded-[12px] ${white ? 'bg-white text-ink' : 'bg-green-soft text-green-d'}`}>
      {children}
    </span>
  )
}

/** «2 dueños piden ayuda en Castilla · Usaste 0 de 1 este mes», VER — only while someone is asking. */
/** `green`: the Gratis inmobiliaria's Resumen draws it in the plan's green (F57); the independent asesor's is orange-soft (F45). */
export function LeadsCard({ tone = 'orange' }: { tone?: 'orange' | 'green' }) {
  const leads = useAvailableLeads(true)
  const claim = useClaimStatus()
  const list = leads.data ?? []
  if (list.length === 0) return null
  const districts = list.map((l) => l.property?.location?.distrito ?? '')
  return (
    <Link to="/app/leads" className={`flex min-h-[88px] min-w-0 items-center gap-3.5 rounded-[20px] ${tone === 'green' ? 'bg-green-soft' : 'bg-orange-soft'} px-5 py-4 transition-colors hover:brightness-[0.98] ${FOCUS_RING}`}>
      <IconBubble white><Inbox className="h-5 w-5" /></IconBubble>
      <span className="min-w-0 flex-1">
        <span className="block font-sans text-base font-medium text-ink">{leadsTitle(list.length, districts)}</span>
        <span className="block text-[15px] text-ink">{usedLine(claim.limit - claim.remaining, claim.limit)}</span>
      </span>
      <span className={`inline-flex h-10 shrink-0 items-center rounded-full ${tone === 'green' ? 'bg-secondary' : 'bg-primary'} px-5 font-sans text-sm font-bold uppercase tracking-[1px] text-white`}>{W.see}</span>
    </Link>
  )
}

/** COV-07 (w-resumen-indep-error, F85): the table's title, and in its place one card — the (!), the words, REINTENTAR. */
export function LoadFailed({ onRetry }: { onRetry: () => void }) {
  return (
    <section aria-label={W.ownTitle} className="flex flex-col gap-2.5">
      <h2 className="font-serif text-[22px] font-normal leading-tight text-ink">{W.ownTitle}</h2>
      <div data-load-failed="" role="alert" className="flex flex-col gap-3 rounded-[20px] border border-border bg-white px-5 py-4 shadow-light sm:flex-row sm:items-center sm:gap-4">
        <span className="flex min-w-0 flex-1 items-center gap-3.5">
          <span aria-hidden="true" className="flex size-11 shrink-0 items-center justify-center rounded-[12px] bg-red-soft text-error">
            <AlertCircle className="h-5 w-5" />
          </span>
          <span className="min-w-0 font-sans text-base text-ink">{LOAD_FAILED}</span>
        </span>
        <Button variant="outline" size="sm" onClick={onRetry} className="w-full sm:w-auto">Reintentar</Button>
      </div>
    </section>
  )
}

