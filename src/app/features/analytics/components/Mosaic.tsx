// WEB-AN (ADR-102, boards w-s-an, w-s-an-2, m-w-s-an, -2, -3) — Analítica → General
// as a mosaic: the main number inside its chart, widgets of different sizes, one
// plain sentence and at most one action each. Only what Oqupa really counts.
import { useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Share2, TrendingDown, TrendingUp } from 'lucide-react'
import ProgressivePhoto from '@/app/components/shell/ProgressivePhoto'
import { FOCUS_RING } from '@/app/components/ui/states'
import { thumbnail } from '@/lib/imageUrl'
import { copyText } from '@/app/features/share/shareKit'
import { listingShareLink } from '@/app/features/listings/detail/listingPageWords'
import type { Block, OwnerListing, PeriodKey } from '../types'
import { areaOf, beforeCaption, chartGeometry, compareChip, compareLine, noCompareLine, openedOfHundred, perDayLine, specsLine } from '../mosaic'
import { fmt, pronoun, shortDay } from '../words'

/** A widget: white, 28 px corners; the finish gives it the soft green shadow (no beige outline). */
export const WIDGET = 'min-w-0 rounded-[28px] border border-border bg-white p-5 sm:p-[26px]'
const LABEL = 'font-sans text-[13px] font-medium uppercase leading-snug tracking-[1px] text-ink-secondary'
const BIG = 'font-serif font-normal leading-none text-ink [font-variant-numeric:lining-nums]'
const ACTION = `inline-flex min-h-11 items-center gap-2 rounded-full font-sans text-sm font-bold uppercase tracking-[1px] text-secondary hover:text-secondary-hover ${FOCUS_RING}`
const times = (n: number) => (n === 1 ? 'vez' : 'veces')

/** A widget with too little to show: a small icon tile, its title and one sentence. No dashed frame, no big gap. */
export function CompactEmpty({ title, icon, line, testId, className = '' }: {
  title: string; icon: ReactNode; line: string; testId?: string; className?: string
}) {
  return (
    <section data-testid={testId} data-compact-empty="" className={`${WIDGET} flex items-start gap-4 ${className}`}>
      <span aria-hidden="true" className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-green-soft text-secondary">{icon}</span>
      <div className="min-w-0">
        <h2 className={LABEL}>{title}</h2>
        <p className="mt-1.5 text-[17px] leading-snug text-ink">{line}</p>
      </div>
    </section>
  )
}

/**
 * The line of one count, no scale and no grid: a soft fill under a smooth green
 * line, the busiest day marked, and a label at the end of the line with the last
 * counted day. Positions are percents of the plot so it stretches to any width.
 */
function LineChart({ days, values, label, peakMark = true, pill = true, small = false, className = '' }: {
  days: string[]
  values: number[]
  label: string
  peakMark?: boolean
  pill?: boolean
  /** The small line inside a widget (Se mostraron). */
  small?: boolean
  className?: string
}) {
  const g = chartGeometry(values)
  const lastPoint = g.points[values.length - 1] ?? g.points[g.points.length - 1]!
  const peak = g.points[g.peak]
  const peakValue = values[g.peak] ?? 0
  const gid = `fill-${label.length}-${values.length}`
  const showPeak = peakMark && peakValue > 0 && g.peak !== values.length - 1 && values.length > 2
  return (
    <div className={className}>
      <div className={`relative ${small ? 'h-[72px]' : 'h-[120px] sm:h-[170px]'}`} role="img" aria-label={label}>
        <div className={`absolute inset-y-0 left-0 ${pill ? 'right-0 sm:right-[92px]' : 'right-1.5'}`}>
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full overflow-visible" aria-hidden="true">
            <defs>
              <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--color-secondary)" stopOpacity="0.2" />
                <stop offset="100%" stopColor="var(--color-secondary)" stopOpacity="0" />
              </linearGradient>
            </defs>
            <path d={g.area} fill={`url(#${gid})`} />
            <path d={g.line} fill="none" stroke="var(--color-secondary)" strokeWidth="2.4" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
          </svg>
          {showPeak && peak && (
            <>
              <span className="absolute -translate-x-1/2 -translate-y-[170%] font-sans text-[12px] font-medium text-ink-secondary" style={{ left: `${peak.x}%`, top: `${peak.y}%` }}>{fmt(peakValue)}</span>
              <span aria-hidden="true" className="absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-secondary bg-white" style={{ left: `${peak.x}%`, top: `${peak.y}%` }} />
            </>
          )}
          <span aria-hidden="true" data-end-dot="" className="absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-secondary ring-4 ring-secondary/15" style={{ left: `${lastPoint.x}%`, top: `${lastPoint.y}%` }} />
        </div>
        {pill && days.length > 0 && (
          <span
            data-end-label=""
            className="absolute right-0 whitespace-nowrap rounded-full bg-ink px-3 py-1 font-sans text-[12px] font-bold text-white max-sm:translate-y-3 sm:-translate-y-1/2"
            style={{ top: `${lastPoint.y}%` }}
          >
            {shortDay(days[days.length - 1]!)} · {fmt(values[values.length - 1] ?? 0)}
          </span>
        )}
      </div>
      <div aria-hidden="true" className={`mt-2 flex justify-between font-sans text-[12px] text-ink-tertiary ${pill ? 'sm:pr-[92px]' : ''}`}>
        <span>{shortDay(days[0] ?? '')}</span>
        <span>{shortDay(days[days.length - 1] ?? '')}</span>
      </div>
      {/* The same numbers for screen readers. */}
      <table className="sr-only">
        <caption>{label}</caption>
        <thead><tr><th scope="col">Día</th><th scope="col">Veces</th></tr></thead>
        <tbody>{days.map((d, i) => <tr key={d}><th scope="row">{shortDay(d)}</th><td>{values[i]}</td></tr>)}</tbody>
      </table>
    </div>
  )
}

/** «Las abrieron · estos 30 días» — the main number inside its chart. */
export function OpensHero({ block, points, period, countingSince, className = '' }: {
  block: Pick<Block, 'totals' | 'previous' | 'from' | 'to'>
  points: Array<{ day: string; seen: number }>
  period: PeriodKey
  countingSince: string | null | undefined
  className?: string
}) {
  const opens = block.totals.seen
  const prev = block.previous
  const sentence = prev ? compareLine(points, opens, prev.seen, period) : perDayLine(points, opens)
  const chip = prev ? compareChip(opens, prev.seen) : null
  const compare = prev ? null : noCompareLine(period, countingSince)
  const before = prev ? beforeCaption(block.from, block.to, prev.seen) : null
  return (
    <section data-testid="analytics-trend" className={`${WIDGET} ${className}`}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-6">
        <div className="min-w-0">
          <h2 className={LABEL}>Las abrieron · estos {period} días</h2>
          <p className="mt-3 flex items-baseline gap-3">
            <span data-value="" data-testid="opens-number" className={`${BIG} text-[60px] sm:text-[72px]`}>{fmt(opens)}</span>
            <span className="font-sans text-[17px] text-ink-secondary">{times(opens)}</span>
            {chip && (
              <span
                data-testid="compare-chip"
                data-direction={chip.up ? 'up' : 'down'}
                className={`inline-flex h-7 items-center gap-1.5 self-center rounded-full px-3 font-sans text-[13px] font-medium ${chip.up ? 'bg-green-soft text-green-d' : 'bg-[#EEF0EF] text-ink'}`}
              >
                {chip.up ? <TrendingUp aria-hidden="true" className="size-3.5" /> : <TrendingDown aria-hidden="true" className="size-3.5" />}
                {chip.text}
              </span>
            )}
          </p>
        </div>
        {sentence && <p className="max-w-[300px] text-[17px] leading-snug text-ink sm:text-right">{sentence}</p>}
      </div>
      {points.length > 0
        ? (
          <LineChart
            className="mt-5"
            days={points.map((p) => p.day)}
            values={points.map((p) => p.seen)}
            label={`Veces que las abrieron por día, del ${shortDay(points[0]!.day)} al ${shortDay(points[points.length - 1]!.day)}`}
          />
        )
        : <p className="mt-5 rounded-2xl bg-surface-muted px-4 py-3 text-[15px] text-ink-secondary">Aparece desde el primer día contado.</p>}
      {(compare ?? before) && <p className="mt-3 font-serif text-[14px] font-light italic leading-snug text-ink-tertiary" data-testid={before ? 'compare-caption' : 'no-compare'}>{compare ?? before}</p>}
    </section>
  )
}

/** «Tocaron WhatsApp» / «Las guardaron» — a number and one sentence. */
export function CountWidget({ label, value, line, shortLine, note, action, compactOnPhone = false, testId, className = '' }: {
  label: string
  value: number
  line: string
  /** The two-up phone card says it shorter. */
  shortLine?: string
  /** A small italic line, e.g. when counting began. */
  note?: string
  action?: { label: string; onClick: () => void }
  /** The phone draws this one as a short row: the label and the number. */
  compactOnPhone?: boolean
  testId: string
  className?: string
}) {
  return (
    <section data-testid={testId} className={`${WIDGET} ${compactOnPhone ? 'max-sm:flex max-sm:items-center max-sm:justify-between max-sm:py-4' : ''} ${className}`}>
      <h2 className={LABEL}>{label}</h2>
      <p className={`flex items-baseline gap-2.5 ${compactOnPhone ? 'sm:mt-4' : 'mt-4'}`}>
        <span data-value="" className={`${BIG} text-[40px] sm:text-[44px]`}>{fmt(value)}</span>
        <span className={`font-sans text-[15px] text-ink-secondary ${compactOnPhone ? '' : 'max-sm:hidden'}`}>{times(value)}</span>
      </p>
      <p className={`mt-3 text-[17px] leading-snug text-ink ${compactOnPhone ? 'max-sm:hidden' : ''}`}>
        {shortLine ? <><span className="sm:hidden">{shortLine}</span><span className="max-sm:hidden">{line}</span></> : line}
      </p>
      {note && <p className="mt-1 font-serif text-[13px] font-light italic text-ink-tertiary max-sm:hidden">{note}</p>}
      {action && (
        <button type="button" onClick={action.onClick} className={`${ACTION} mt-1 ${compactOnPhone ? 'max-sm:hidden' : ''}`}>
          {action.label}<ArrowRight aria-hidden="true" className="size-4" />
        </button>
      )}
    </section>
  )
}

/** «Se mostraron» — the number, what it means, and its own small line. */
export function ShownWidget({ block, points, className = '' }: {
  block: Pick<Block, 'totals'>
  points: Array<{ day: string; shown: number }>
  className?: string
}) {
  const shown = block.totals.shown
  const per100 = openedOfHundred(shown, block.totals.seen)
  const line = per100 !== null
    ? `En el mapa y en las listas. De cada 100 veces que se mostraron, las abrieron ${fmt(per100)}.`
    : block.totals.seen > shown ? 'En el mapa y en las listas. Muchas se abren desde un enlace.' : 'En el mapa y en las listas.'
  const short = per100 === null ? '' : `De cada 100 veces, las abrieron ${fmt(per100)}.`
  return (
    <section data-testid="analytics-shown" className={`${WIDGET} ${className}`}>
      <h2 className={LABEL}>Se mostraron</h2>
      <p className="mt-4 flex items-baseline gap-2.5">
        <span data-value="" className={`${BIG} text-[40px] sm:text-[44px]`}>{fmt(shown)}</span>
        <span className="font-sans text-[15px] text-ink-secondary max-sm:hidden">{times(shown)}</span>
      </p>
      <p className="mt-3 text-[17px] leading-snug text-ink">
        {short ? <><span className="sm:hidden">{short}</span><span className="max-sm:hidden">{line}</span></> : line}
      </p>
      {points.length > 1 && (
        <LineChart
          className="mt-3 max-sm:hidden"
          days={points.map((p) => p.day)}
          values={points.map((p) => p.shown)}
          label={`Veces que se mostraron por día, del ${shortDay(points[0]!.day)} al ${shortDay(points[points.length - 1]!.day)}`}
          peakMark={false}
          pill={false}
          small
        />
      )}
    </section>
  )
}

/** COMPARTIR SU ENLACE — the phone's own share sheet where there is one, else the link is copied. */
function ShareLinkButton({ listing }: { listing: OwnerListing }) {
  const [note, setNote] = useState<string | null>(null)
  // Loaded when the button is pressed: the logger pulls in Firebase, which the page does not need to draw.
  const log = async (method: 'native' | 'clipboard') => {
    const { AnalyticsLogger } = await import('@/lib/analytics')
    AnalyticsLogger.shareListing(listing.id, listing.operationType ?? '', method)
  }
  const share = async () => {
    const url = listingShareLink(window.location.origin, listing.id, 'copy')
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({ title: `${listing.name} · Oqupa`, url })
        void log('native')
      } catch (err) {
        if (!(err instanceof Error && err.name === 'AbortError')) setNote('No pudimos compartirlo. Inténtalo de nuevo.')
      }
      return
    }
    const ok = await copyText(url)
    setNote(ok ? 'Enlace copiado.' : 'No pudimos copiarlo. Inténtalo de nuevo.')
    if (ok) void log('clipboard')
  }
  return (
    <>
      <button
        type="button"
        onClick={() => void share()}
        className={`inline-flex h-12 items-center justify-center gap-2 whitespace-nowrap rounded-full bg-secondary px-5 font-sans text-[13px] font-bold uppercase tracking-[1px] text-white hover:bg-secondary-hover max-sm:w-full ${FOCUS_RING}`}
      >
        <Share2 aria-hidden="true" className="size-[18px]" />Compartir su enlace
      </button>
      {note && <p role="status" className="mt-2 font-sans text-sm text-ink-secondary">{note}</p>}
    </>
  )
}

/** «Tu propiedad más vista esta semana» — its real photo, its week, and the way to share it. */
export function MostViewed({ listing, name, count, openedCount = 0, week, className = '' }: {
  listing: OwnerListing
  name: string
  /** How many properties the owner has. */
  count: number
  /** How many of them someone opened this week; 1 of several is said as «la única». */
  openedCount?: number
  week: Pick<Block, 'from' | 'to'>
  className?: string
}) {
  const t = listing.totals['7']
  const parts = [
    `Se mostró ${fmt(Number(t?.shown) || 0)} ${times(Number(t?.shown) || 0)}`,
    typeof t?.saved === 'number' ? `${fmt(t.saved)} ${pronoun(listing.propertyType) === 'lo' ? 'lo' : 'la'} guardaron` : null,
    typeof t?.whatsapp === 'number' ? `${fmt(t.whatsapp)} tocaron WhatsApp` : null,
  ].filter(Boolean)
  const seen = Number(t?.seen) || 0
  const range = `${shortDay(week.from)} al ${shortDay(week.to)}`
  const rank = count > 1 && openedCount === 1
    ? `Fue la única de tus ${fmt(count)} propiedades que alguien abrió del ${range}.`
    : count > 1
    ? `Fue ${pronoun(listing.propertyType) === 'lo' ? 'el más abierto' : 'la más abierta'} de tus ${fmt(count)} propiedades del ${range}.`
    : `Del ${range}.`
  const specs = specsLine(listing.sub)
  return (
    <section data-testid="analytics-most-viewed" className={`${WIDGET} flex flex-col ${className}`}>
      <h2 className={LABEL}>Tu propiedad más vista esta semana</h2>
      <Link to={`/property/${listing.id}`} className={`mt-4 block rounded-[16px] no-underline ${FOCUS_RING}`}>
        <div className="h-[168px] overflow-hidden rounded-[16px] bg-surface-muted sm:h-[164px] md:h-[240px] lg:h-[164px]">
          {listing.photoKey
            ? <ProgressivePhoto photoRef={listing.photoKey} alt={name} className="h-full w-full" width={600} />
            : <span className="flex h-full items-center justify-center font-sans text-sm text-ink-secondary">Sin foto</span>}
        </div>
      </Link>
      {/* Phone (m-w-s-an-2): the name and the week on the left, the number on the right. */}
      <div className="mt-4 flex items-end justify-between gap-4 sm:hidden">
        <div className="min-w-0">
          <h3 className="font-sans text-[19px] font-medium leading-snug text-ink">{name}</h3>
          <p className="font-sans text-[15px] text-ink-secondary">{pronoun(listing.propertyType) === 'lo' ? 'Lo' : 'La'} abrieron esta semana</p>
        </div>
        <span data-value="" className={`${BIG} text-[40px]`}>{fmt(seen)}</span>
      </div>
      {/* Computer (w-s-an): name, specs, then the week's number and what else it did. */}
      <div className="max-sm:hidden">
        <div className="mt-4 min-w-0">
          <h3 className="font-sans text-[19px] font-medium leading-snug text-ink">{name}</h3>
          {specs && <p className="font-sans text-[15px] text-ink-secondary">{specs}</p>}
        </div>
        <p className={`${LABEL} mt-4`}>{pronoun(listing.propertyType) === 'lo' ? 'Lo' : 'La'} abrieron esta semana</p>
        <p className="mt-1 flex items-baseline gap-2.5">
          <span data-value="" className={`${BIG} text-[40px]`}>{fmt(seen)}</span>
          <span className="font-sans text-[15px] text-ink-secondary">{times(seen)}</span>
        </p>
        <p className="mt-2 font-sans text-[15px] leading-snug text-ink-secondary">{parts.join(' · ')}</p>
      </div>
      <p className="mt-3 text-[17px] leading-snug text-ink">{rank}</p>
      <div className="mt-auto pt-5"><ShareLinkButton listing={listing} /></div>
    </section>
  )
}

/** «Por propiedad · las 5 más abiertas» — a bar each, the sum and the way to all of them. */
export function ByProperty({ rows, total, listingsCount, opens, phoneCount, onSeeAll, className = '' }: {
  rows: OwnerListing[]
  /** The period's opens for each ranked row. */
  total: (l: OwnerListing) => number
  listingsCount: number
  opens: number
  /** How many rows the phone draws (4); the computer draws all of `rows` (5). */
  phoneCount: number
  onSeeAll: () => void
  className?: string
}) {
  const top = Math.max(1, ...rows.map(total))
  const shownSum = (n: number) => rows.slice(0, n).reduce((s, l) => s + total(l), 0)
  const sumLine = (n: number) => n === 1 ? `Esta suma ${fmt(shownSum(1))} de las ${fmt(opens)} veces que las abrieron.` : `Estas ${n} suman ${fmt(shownSum(n))} de las ${fmt(opens)} veces que las abrieron.`
  return (
    <section data-testid="analytics-by-property" className={`${WIDGET} ${className}`}>
      <div className="flex items-baseline justify-between gap-4">
        <h2 className={LABEL}>Por propiedad · las <span className="sm:hidden">{phoneCount}</span><span className="max-sm:hidden">{rows.length}</span> más abiertas</h2>
        <span className={`${LABEL} max-sm:hidden`}>Las abrieron</span>
      </div>
      <ul className="mt-4 space-y-4">
        {rows.map((l, i) => {
          const area = areaOf(l.sub)
          return (
            <li key={l.id} className={`flex items-center gap-3.5 ${i >= phoneCount ? 'max-sm:hidden' : ''}`}>
              {l.photoKey
                ? <img src={thumbnail(l.photoKey)} alt="" className="size-[52px] shrink-0 rounded-[12px] object-cover" loading="lazy" />
                : <span aria-hidden="true" className="size-[52px] shrink-0 rounded-[12px] bg-surface-strong" />}
              <div className="min-w-0 flex-1">
                <p className="flex min-w-0 font-sans text-[16px] font-medium leading-tight text-ink">
                  <span className="truncate">{l.name}</span>
                  {area && <span className="shrink-0 whitespace-nowrap pl-1 font-normal text-ink-secondary">· {area}</span>}
                </p>
                <div className="mt-2 h-2 overflow-hidden rounded-full bg-green-soft" aria-hidden="true">
                  <div className="h-full rounded-full bg-secondary" style={{ width: `${Math.max(2, (total(l) / top) * 100)}%` }} />
                </div>
              </div>
              <span data-value="" className={`${BIG} w-12 text-right text-[26px]`}>{fmt(total(l))}</span>
            </li>
          )
        })}
      </ul>
      <p className="mt-4 text-[17px] leading-snug text-ink"><span className="sm:hidden">{sumLine(Math.min(phoneCount, rows.length))}</span><span className="max-sm:hidden">{sumLine(rows.length)}</span></p>
      {listingsCount > rows.length && (
        <button type="button" onClick={onSeeAll} className={`${ACTION} mt-1`}>Ver las {fmt(listingsCount)}<ArrowRight aria-hidden="true" className="size-4" /></button>
      )}
    </section>
  )
}
