import { useMemo, useState } from 'react'
import { ChevronRight, Search } from 'lucide-react'
import { imageUrl } from '@/lib/imageUrl'
import { FOCUS_RING } from '@/app/components/ui/states'
import type { Block, OwnerAnalytics, OwnerListing, PeriodKey } from '../types'
import { sparkFor } from '../selectors'
import { fmt, noteText, pronoun, shortDay } from '../words'
import { matchesQuery, newestFirst, priceText } from '../propertyTab'

const CARD = 'min-w-0 rounded-[20px] border border-border bg-white shadow-light'

function Spark({ values }: { values: number[] }) {
  const max = Math.max(1, ...values)
  const w = 100
  const h = 28
  const d = values
    .map((v, i) => `${i ? 'L' : 'M'}${values.length > 1 ? ((i / (values.length - 1)) * w).toFixed(1) : 0} ${(h - 2 - (v / max) * (h - 4)).toFixed(1)}`)
    .join(' ')
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="h-7 w-[100px]" aria-hidden="true">
      <path d={d} fill="none" style={{ stroke: 'var(--color-secondary)' }} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  )
}

function Thumb({ photoKey, size = 'h-10 w-[52px]' }: { photoKey?: string | null; size?: string }) {
  if (!photoKey) return <span aria-hidden="true" className={`${size} shrink-0 rounded-lg bg-surface-strong`} />
  return <img src={imageUrl.thumbnail(photoKey)} alt="" className={`${size} shrink-0 rounded-lg object-cover`} loading="lazy" />
}

interface Row {
  listing: OwnerListing
  name: string
  price: string | null
  /** Published after the last counted day: its numbers start tomorrow (never shown as 0). */
  notYet: boolean
  shown: number
  seen: number
  saved: number | null
  whatsapp: number | null
  spark: number[]
  warn: string | null
}

const cell = (v: number | null, notYet: boolean) => (notYet || v === null ? '—' : fmt(v))

/**
 * NEG-07 (board w-an-props) — Analítica → Propiedad: every home with its four
 * numbers for the period, newest first; a row opens that home's numbers (PUB-10).
 */
export default function PropertyList({ data, period, block, names, onOpen }: {
  data: OwnerAnalytics
  period: PeriodKey
  block: Pick<Block, 'from' | 'to'>
  names: Record<string, string>
  onOpen: (id: string) => void
}) {
  const [query, setQuery] = useState('')
  const rows: Row[] = useMemo(() => newestFirst(data.listings).map((listing) => {
    const t = listing.totals?.[period]
    const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null)
    const note = noteText(listing.note, listing.propertyType)
    return {
      listing,
      name: names[listing.id] ?? listing.name,
      price: priceText(listing.price),
      notYet: !!listing.publishedDay && listing.publishedDay > block.to,
      shown: Number(t?.shown) || 0,
      seen: Number(t?.seen) || 0,
      saved: num(t?.saved),
      whatsapp: num(t?.whatsapp),
      spark: sparkFor(listing, data.series, block),
      warn: note.tone === 'warn' ? note.text : null,
    }
  }), [data, period, block, names])
  const shownRows = rows.filter((r) => matchesQuery(r.listing, r.name, query))
  const it = (l: OwnerListing) => (pronoun(l.propertyType) === 'lo' ? 'Lo' : 'La')

  const trendCell = (r: Row) => (r.notYet
    ? <span className="text-sm text-ink-secondary">Desde el {shortDay(r.listing.publishedDay as string)}</span>
    : <Spark values={r.spark} />)

  return (
    <div className="space-y-3" data-testid="analytics-props">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <label className="relative block w-full sm:w-[340px]">
          <span className="sr-only">Buscar una propiedad</span>
          <Search aria-hidden="true" className="pointer-events-none absolute left-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-ink-secondary" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar una propiedad"
            className={`h-11 w-full rounded-full border border-border bg-white pl-11 pr-4 text-[15px] text-ink placeholder:text-ink-tertiary ${FOCUS_RING}`}
          />
        </label>
        <p className="text-sm text-ink-secondary">
          Más recientes primero · {fmt(rows.length)} {rows.length === 1 ? 'propiedad' : 'propiedades'}
        </p>
      </div>

      {shownRows.length === 0 ? (
        <p className={`${CARD} px-5 py-8 text-center text-[15px] text-ink-secondary`}>Ninguna propiedad coincide con «{query.trim()}».</p>
      ) : (
        <>
          {/* Computer: a table. */}
          <div className={`${CARD} hidden px-5 py-1.5 xl:block`}>
            <table className="w-full text-[15px]">
              <thead>
                <tr className="border-b border-border text-left font-sans text-xs font-medium uppercase tracking-wide text-ink-secondary">
                  <th scope="col" className="py-3 pr-3 font-medium">Propiedad</th>
                  <th scope="col" className="px-3 py-3 text-right font-medium">Se mostró</th>
                  <th scope="col" className="px-3 py-3 text-right font-medium">La abrieron</th>
                  <th scope="col" className="px-3 py-3 text-right font-medium">La guardaron</th>
                  <th scope="col" className="px-3 py-3 text-right font-medium">WhatsApp</th>
                  <th scope="col" className="px-3 py-3 font-medium">{period} días</th>
                  <th scope="col" className="w-8 py-3"><span className="sr-only">Abrir</span></th>
                </tr>
              </thead>
              <tbody>
                {shownRows.map((r) => (
                  <tr key={r.listing.id} className="cursor-pointer border-b border-border last:border-0 hover:bg-surface-muted" onClick={() => onOpen(r.listing.id)}>
                    <td className="py-3 pr-3">
                      <button
                        type="button"
                        onClick={(e) => { e.stopPropagation(); onOpen(r.listing.id) }}
                        className={`flex items-center gap-3 rounded-lg text-left ${FOCUS_RING}`}
                      >
                        <Thumb photoKey={r.listing.photoKey} />
                        <span className="min-w-0 max-w-[16rem]">
                          <span className="block break-words font-medium text-ink">{r.name}</span>
                          <span className="block text-sm text-ink-secondary">{[r.price, r.warn].filter(Boolean).join(' · ') || r.listing.sub}</span>
                        </span>
                      </button>
                    </td>
                    <td className="px-3 py-3 text-right tabular-nums">{cell(r.shown, r.notYet)}</td>
                    <td className="px-3 py-3 text-right tabular-nums">{cell(r.seen, r.notYet)}</td>
                    <td className="px-3 py-3 text-right tabular-nums">{cell(r.saved, r.notYet)}</td>
                    <td className="px-3 py-3 text-right tabular-nums">{cell(r.whatsapp, r.notYet)}</td>
                    <td className="px-3 py-3">{trendCell(r)}</td>
                    <td className="py-3 text-ink-secondary"><ChevronRight aria-hidden="true" className="h-[18px] w-[18px]" /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Phone, tablet and small computers: one card per home (the table needs ~930 px). */}
          <ul className="space-y-3 xl:hidden">
            {shownRows.map((r) => (
              <li key={r.listing.id}>
                <button type="button" onClick={() => onOpen(r.listing.id)} className={`${CARD} block w-full p-4 text-left ${FOCUS_RING}`}>
                  <span className="flex items-center gap-3">
                    <Thumb photoKey={r.listing.photoKey} size="h-12 w-12" />
                    <span className="min-w-0 flex-1">
                      <span className="block break-words font-medium text-ink">{r.name}</span>
                      <span className="block text-sm text-ink-secondary">{[r.price, r.warn].filter(Boolean).join(' · ') || r.listing.sub}</span>
                    </span>
                    <ChevronRight aria-hidden="true" className="h-[18px] w-[18px] shrink-0 text-ink-secondary" />
                  </span>
                  <span className="mt-3 grid grid-cols-4 gap-1 text-center">
                    {([['Se mostró', r.shown], [`${it(r.listing)} abrieron`, r.seen], ['Guardaron', r.saved], ['WhatsApp', r.whatsapp]] as const).map(([k, v]) => (
                      <span key={k} className="min-w-0">
                        <span className="block font-serif text-[20px] leading-tight text-ink">{cell(v, r.notYet)}</span>
                        <span className="block text-[12px] leading-tight text-ink-secondary">{k}</span>
                      </span>
                    ))}
                  </span>
                  {r.notYet && <span className="mt-2 block text-sm text-ink-secondary">Sus números aparecen mañana.</span>}
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      {shownRows.some((r) => r.notYet || r.saved === null || r.whatsapp === null) && (
        <p className="font-serif text-xs font-light italic leading-snug text-ink-tertiary">
          «—»: todavía no lo contamos para esa propiedad. Un 0 es un 0 contado.
        </p>
      )}
    </div>
  )
}
