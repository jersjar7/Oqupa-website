import { useEffect, useState, type ReactNode } from 'react'
import { Check, Clock } from 'lucide-react'
import { plazo } from '../libroFormat'

/**
 * PUB-05 — small pieces shared by the bandeja and one Hoja: the plazo bar,
 * the due-date pill and the white card of the internal pages (Números style).
 */

/** The 15-business-day bar: green, red with 3 days or fewer left. */
export function PlazoBar({ daysLeft, className = '' }: { daysLeft: number; className?: string }) {
  const p = plazo(daysLeft)
  return (
    <div data-plazo="" data-urgent={p.urgent ? 'true' : 'false'} className={`flex w-[150px] flex-col gap-1.5 ${className}`}>
      <span className={`text-[13px] leading-4 ${p.urgent ? 'font-medium text-error-strong' : 'text-ink'}`}>{p.text}</span>
      <span
        role="meter"
        aria-label="Plazo usado"
        aria-valuemin={0}
        aria-valuemax={15}
        aria-valuenow={Math.round(p.filled * 15)}
        className="block h-[5px] w-full overflow-hidden rounded-full bg-surface-strong"
      >
        <span
          className={`block h-full rounded-full ${p.urgent ? 'bg-error' : 'bg-secondary'}`}
          style={{ width: `${Math.max(4, Math.round(p.filled * 100))}%` }}
        />
      </span>
    </div>
  )
}

type PillTone = 'neutral' | 'urgent' | 'late' | 'done'

const PILL: Record<PillTone, string> = {
  neutral: 'bg-surface-muted text-ink',
  urgent: 'bg-red-soft text-error-strong',
  late: 'bg-red-soft text-error-strong',
  done: 'bg-green-soft text-green-d',
}

/** A deadline or outcome pill: «Vence 31 dic · quedan 8 días hábiles», «Respondida el 18 dic, a tiempo». */
export function DuePill({ tone, children }: { tone: PillTone; children: ReactNode }) {
  const Icon = tone === 'done' ? Check : Clock
  return (
    <span className={`inline-flex min-h-8 items-center gap-1.5 rounded-full px-3 py-1 font-sans text-sm font-medium ${PILL[tone]}`}>
      <Icon aria-hidden="true" className="h-3.5 w-3.5 shrink-0" strokeWidth={2.4} />
      <span>{children}</span>
    </span>
  )
}

/** The white card of the internal pages. */
export function Panel({ children, className = '', ...rest }: { children: ReactNode; className?: string } & React.HTMLAttributes<HTMLElement>) {
  return (
    <section className={`rounded-card bg-white p-5 shadow-card inset-ring-1 inset-ring-border/70 sm:p-6 ${className}`} {...rest}>
      {children}
    </section>
  )
}

/** A section label: Gotham Medium, upper case (Brand Deck «Subhead»). */
export function Label({ children, as: Tag = 'h3', className = '', id }: { children: ReactNode; as?: 'h2' | 'h3' | 'h4' | 'p' | 'span'; className?: string; id?: string }) {
  return <Tag id={id} className={`font-sans text-sm font-medium uppercase tracking-[0.6px] text-ink-secondary ${className}`}>{children}</Tag>
}

/**
 * The page title: the book's legal name where it fits, «Reclamos» (the
 * sidebar's word) on narrower screens, where the long name was cut.
 */
export function useLibroTitle(): string {
  const query = '(min-width: 1024px)'
  const supported = typeof window !== 'undefined' && typeof window.matchMedia === 'function'
  const [wide, setWide] = useState(() => (supported ? window.matchMedia(query).matches : true))
  useEffect(() => {
    if (!supported) return
    const mql = window.matchMedia(query)
    const on = (e: MediaQueryListEvent) => setWide(e.matches)
    mql.addEventListener('change', on)
    setWide(mql.matches)
    return () => mql.removeEventListener('change', on)
  }, [supported])
  return wide ? 'Libro de Reclamaciones' : 'Reclamos'
}
