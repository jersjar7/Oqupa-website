import { useRef, type KeyboardEvent } from 'react'
import { FOCUS_RING } from '@/app/components/ui/states'
import type { Block, OwnerListing, Series } from '../types'
import { fmt, moreDataText, pronoun, shortDay } from '../words'
import { opensPer100, per100Text, priceChangeRows } from '../propertyTab'
import { VersusSimilar, ZonePrice } from './Zone'
import Demand from './Demand'
import { MoreData } from './Section'
import { useChartPalette } from '../palette'

const CARD = 'min-w-0 rounded-[20px] border border-border bg-white p-5 shadow-light sm:p-7'
const TITLE = 'font-serif text-[22px] font-normal leading-tight text-ink'

export type ListingView = 'resumen' | 'parecidas' | 'precio' | 'buscan' | 'tiene'
const ALL_VIEWS: Array<{ value: ListingView; label: string }> = [
  { value: 'resumen', label: 'Resumen' },
  { value: 'parecidas', label: 'Frente a parecidas' },
  { value: 'precio', label: 'Precio y búsquedas' },
  { value: 'buscan', label: 'Qué buscan' }, // NEG-38 (w-an-demand), behind listingSearchDemand
  { value: 'tiene', label: 'Lo que tiene' }, // NEG-08 (w-an-health)
]

/** NEG-07/NEG-08/NEG-38 (boards w-an-listing, w-an-similar, w-an-price, w-an-demand, w-an-health) — the views of one home, as underlined tabs. */
export function ListingViews({ value, onChange, withDemand = false }: {
  value: ListingView
  onChange: (v: ListingView) => void
  /** NEG-38: «Qué buscan», only while the server switch `listingSearchDemand` is on. */
  withDemand?: boolean
}) {
  const VIEWS = withDemand ? ALL_VIEWS : ALL_VIEWS.filter((v) => v.value !== 'buscan')
  const refs = useRef<(HTMLButtonElement | null)[]>([])
  const onKey = (e: KeyboardEvent<HTMLButtonElement>, i: number) => {
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
    if (!step) return
    e.preventDefault()
    const n = (i + step + VIEWS.length) % VIEWS.length
    onChange(VIEWS[n]!.value)
    refs.current[n]?.focus()
  }
  return (
    <div role="tablist" aria-label="Vista de la propiedad" className="flex flex-wrap gap-x-4 border-b border-border sm:gap-x-6 print:hidden">
      {VIEWS.map((v, i) => {
        const on = v.value === value
        return (
          <button
            key={v.value}
            ref={(el) => { refs.current[i] = el }}
            type="button"
            role="tab"
            id={`listing-view-${v.value}`}
            aria-selected={on}
            tabIndex={on ? 0 : -1}
            onClick={() => onChange(v.value)}
            onKeyDown={(e) => onKey(e, i)}
            className={`shrink-0 whitespace-nowrap pb-2.5 pt-1 text-[15px] ${on ? 'font-medium text-ink shadow-[inset_0_-3px_0_var(--color-secondary)]' : 'text-ink-secondary hover:text-ink'} ${FOCUS_RING}`}
          >
            {v.label}
          </button>
        )
      })}
    </div>
  )
}

/**
 * Frente a casas parecidas: opens per 100 showings (the same number as on
 * Comparar), the middle half of similar homes, price per m² against the zone
 * and the other comparisons.
 */
export function SimilarHomes({ block, listing }: { block: Block; listing: OwnerListing }) {
  const mine = opensPer100(block.totals.shown, block.totals.seen)
  const r = block.openRate
  const word = pronoun(listing.propertyType)
  const scaleMax = r && r.status === 'ok' ? Math.max(1, r.high, mine ?? 0) * 1.15 : 1
  const at = (v: number) => `${Math.min(100, (v / scaleMax) * 100)}%`
  return (
    <div className="space-y-5" data-testid="listing-similar">
      <section className={CARD} data-testid="listing-per100">
        <h2 className={TITLE}>Se abrió, de cada 100 veces que se mostró</h2>
        <p className="mt-3 flex items-baseline gap-2">
          <span className="font-serif text-[40px] leading-none text-ink" data-per100="">{per100Text(mine)}</span>
          <span className="text-[15px] text-ink-secondary">
            {mine === null ? `No se mostró en estos días.` : `${fmt(block.totals.seen)} de ${fmt(block.totals.shown)} veces`}
          </span>
        </p>
        {r && r.status === 'ok' ? (
          <>
            <div className="relative mt-6 h-10" role="img" aria-label={`La tuya: ${per100Text(mine)}. La mitad de las parecidas, entre ${r.low} y ${r.high}.`}>
              <div className="absolute inset-x-0 top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-surface-strong" />
              <div className="absolute top-1/2 h-3 -translate-y-1/2 rounded-full bg-map-2" style={{ left: at(r.low), width: `calc(${at(r.high)} - ${at(r.low)})` }} />
              {mine !== null && <div className="absolute top-1/2 h-6 w-6 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-white bg-secondary shadow-light" style={{ left: at(mine) }} />}
            </div>
            <p className="mt-2 text-[15px] text-ink">
              {mine === null ? '' : `La tuya: ${per100Text(mine)}. `}La mitad de las {fmt(r.n)} parecidas, entre {r.low} y {r.high}.
            </p>
          </>
        ) : (
          <div className="mt-4"><MoreData text={r ? moreDataText('compare', r, listing.district) : 'Necesitamos más datos: comparamos con las parecidas desde la próxima actualización.'} /></div>
        )}
        <p className="mt-4 font-serif text-xs font-light italic leading-snug text-ink-tertiary">
          Parecidas: del mismo tipo, en {listing.operationType === 'alquiler' ? 'alquiler' : 'venta'}, en {listing.district ?? 'el mismo distrito'}, de otros dueños.
          Cuántas veces {word} abrieron de cada 100 que salió en el mapa o en una lista.
        </p>
      </section>
      <div className="grid gap-5 lg:grid-cols-2">
        <ZonePrice zone={block.zone} listing={listing} />
        <VersusSimilar compare={block.compare} daysToClose={block.daysToClose} contactRate={block.contactRate} listing={listing} />
      </div>
    </div>
  )
}

const rangeText = (from: number, to: number | null) => (to === null ? `Desde S/. ${fmt(from)}` : from === 0 ? `Hasta S/. ${fmt(to)}` : `S/. ${fmt(from)} a ${fmt(to)}`)
const CHANGE_WORDS = { start: '', 'price-down': 'Bajaste el precio', 'price-up': 'Subiste el precio' } as const

/** Precio y búsquedas: the price ranges searched in the district, the price changes and what followed, Qué buscan. */
export function PriceAndSearches({ block, listing, series }: { block: Block; listing: OwnerListing; series: Series | undefined }) {
  const palette = useChartPalette()
  const demand = block.demand
  const side = listing.operationType === 'alquiler' ? 'alquiler' : 'venta'
  const word = pronoun(listing.propertyType)
  const ranges = demand && demand.status === 'ok' ? demand.ranges : undefined
  const mineAt = listing.pricePen ?? null
  const inRange = (from: number, to: number | null) => mineAt !== null && mineAt >= from && (to === null || mineAt < to)
  const noPrice = demand && demand.status === 'ok' ? demand.noPrice ?? null : null
  const max = Math.max(1, ...(ranges ?? []).map((x) => x.count ?? 0), noPrice ?? 0)
  const countText = (c: number | null) => (c === null ? 'menos de 5' : fmt(c))
  const hidden = (ranges ?? []).some((x) => x.count === null) || noPrice === null
  const changes = priceChangeRows(block.marks?.list ?? [], series, block, listing.publishedDay)
  const pricesRecorded = !!block.marks?.pricesSince

  return (
    <div className="space-y-5" data-testid="listing-price">
      <div className="grid gap-5 lg:grid-cols-2 lg:items-start">
        <section className={CARD} data-testid="listing-price-ranges">
          <h2 className={TITLE}>Precio que buscan en {listing.district ?? 'tu distrito'}</h2>
          <p className="mt-1 text-sm text-ink-secondary">Búsquedas en el mapa de {side === 'venta' ? 'venta' : 'alquiler'}, de todas las personas, por el precio que filtraron{side === 'alquiler' ? ' (al mes)' : ''}.</p>
          {!demand || demand.status !== 'ok' ? (
            <div className="mt-4"><MoreData text={moreDataText('demand', demand ?? { status: 'not-recorded' })} /></div>
          ) : !ranges ? (
            <div className="mt-4"><MoreData text="Necesitamos más datos: los rangos de precio aparecen con la próxima actualización." /></div>
          ) : (
            <>
              <ul className="mt-4 space-y-3">
                {ranges.map((x) => (
                  <li key={x.from}>
                    <div className="flex items-baseline justify-between gap-3 text-[15px]">
                      <span className={inRange(x.from, x.to) ? 'font-medium text-ink' : 'text-ink'}>
                        {rangeText(x.from, x.to)}{inRange(x.from, x.to) ? ` · ${word === 'lo' ? 'el tuyo' : 'la tuya'}` : ''}
                      </span>
                      <span className={x.count === null ? 'text-sm text-ink-secondary' : 'tabular-nums text-ink'}>{countText(x.count)}</span>
                    </div>
                    <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-surface-strong" aria-hidden="true">
                      <div className={`h-full rounded-full ${inRange(x.from, x.to) ? palette.mine : palette.others}`} style={{ width: `${((x.count ?? 0) / max) * 100}%` }} />
                    </div>
                  </li>
                ))}
                <li>
                  <div className="flex items-baseline justify-between gap-3 text-[15px]">
                    <span className="text-ink">Sin filtro de precio</span>
                    <span className={noPrice === null ? 'text-sm text-ink-secondary' : 'tabular-nums text-ink'}>{countText(noPrice)}</span>
                  </div>
                  <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-surface-strong" aria-hidden="true">
                    <div className="h-full rounded-full bg-ink-tertiary" style={{ width: `${((noPrice ?? 0) / max) * 100}%` }} />
                  </div>
                </li>
              </ul>
              <p className="mt-4 font-serif text-xs font-light italic leading-snug text-ink-tertiary">
                {hidden ? `${fmt(demand.n)} búsquedas en ${listing.district}; un rango con menos de 5 no muestra su número.` : `Suman las ${fmt(demand.n)} búsquedas en ${listing.district}.`} Cada búsqueda cuenta en el rango del medio de su filtro, en soles{mineAt !== null && listing.price?.currency === 'USD' ? '; tu precio en dólares, pasado a soles' : ''}.
              </p>
            </>
          )}
        </section>

        <section className={CARD} data-testid="listing-price-changes">
          <h2 className={TITLE}>Cambios de precio</h2>
          {!pricesRecorded ? (
            <div className="mt-4"><MoreData text="Necesitamos más datos. Todavía no registramos los cambios de precio." /></div>
          ) : changes.length === 0 ? (
            <p className="mt-3 text-[15px] text-ink-secondary">Sin cambios de precio del {shortDay(block.from)} al {shortDay(block.to)}.</p>
          ) : (
            <ul className="mt-3 divide-y divide-border">
              {changes.map((c) => (
                <li key={`${c.day}-${c.kind}`} className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 py-3">
                  <span className="w-14 shrink-0 text-sm text-ink-secondary">{shortDay(c.day)}</span>
                  <span className="min-w-0 flex-1 font-medium text-ink">{c.kind === 'start' ? (c.day === listing.publishedDay ? (word === 'lo' ? 'Publicado' : 'Publicada') : 'Al empezar estos días') : CHANGE_WORDS[c.kind]}</span>
                  <span className="basis-full pl-[68px] text-sm text-ink sm:basis-auto sm:pl-0">
                    {word === 'lo' ? 'Lo' : 'La'} abrieron {String(c.perDay)} {c.perDay === 1 ? 'vez' : 'veces'} al día{c.until !== block.to ? `, hasta el ${shortDay(c.until)}` : ''}
                  </span>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-3 font-serif text-xs font-light italic leading-snug text-ink-tertiary">Promedio de veces que {word} abrieron por día entre un cambio y el siguiente.</p>
        </section>
      </div>
      <Demand demand={demand} side={side} />
    </div>
  )
}
