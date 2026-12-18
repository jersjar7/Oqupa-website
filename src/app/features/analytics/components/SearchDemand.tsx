import { Area, AreaChart, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Search } from 'lucide-react'
import type { Block, MapSearches, MapSearchesOk, Marks, OwnerListing, SearchSeries } from '../types'
import { fmt, pronoun, shortDay } from '../words'
import { token } from '../tokens'
import { almostRows, filteredGroups, guardLongerPeriod, priceDrop, priceDropLine, weeklySearches, type Row } from '../searchDemand'
import DashedCard from './DashedCard'
import { MoreData } from './Section'

// NEG-38 (board w-an-demand) — «Qué buscan»: map searches that included this
// home, the ones one filter alone left it out of, and what people filtered
// for. Read exactly as PUB-38's nightly record gives them (spec 04 §4.9): the
// two totals always; anything about what people asked for only when the server
// let it through (3 people with an account, 3 a line, 30 and 90 days). No saved
// searches and no alerts (ADR-085).

const CARD = 'min-w-0 rounded-[20px] border border-border bg-white p-5 shadow-light sm:p-6'
const TITLE = 'font-serif text-[22px] font-normal leading-tight text-ink'
const LABEL = 'font-sans text-xs font-medium uppercase tracking-[0.06em] text-ink-secondary'
const NOTE = 'font-serif text-xs font-light italic leading-snug text-ink-tertiary'
const NOT_RECORDED = 'Necesitamos más datos. Todavía no registramos las búsquedas del mapa.'

/** Label and number, a thin green bar under them, as drawn. */
function Bars({ rows, max }: { rows: Row[]; max: number }) {
  return (
    <ul className="space-y-3">
      {rows.map((r) => (
        <li key={r.label} data-testid="demand-row">
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span className="min-w-0 text-ink">{r.label}</span>
            <span className="tabular-nums text-ink">{fmt(r.n)}</span>
          </div>
          <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-surface-strong" aria-hidden="true">
            <div className="h-full rounded-full bg-secondary" style={{ width: `${Math.min(100, (r.n / Math.max(1, max)) * 100)}%` }} />
          </div>
        </li>
      ))}
    </ul>
  )
}

function Weekly({ series, marks, listing, w, since }: { series: SearchSeries | undefined; marks: Marks['list']; listing: OwnerListing; w: 'la' | 'lo'; since: string | null }) {
  const title = `Búsquedas del mapa que ${w} incluyeron`
  const recorded = since !== null
  const weeks = recorded ? weeklySearches(series, listing.publishedDay, since) : []
  if (weeks.length < 2) {
    return (
      <DashedCard
        title={title}
        icon={<Search className="h-6 w-6" strokeWidth={1.8} />}
        line={recorded ? 'La línea aparece con dos semanas de búsquedas.' : 'Todavía no registramos las búsquedas del mapa.'}
        testId="demand-weekly"
        className="h-full justify-center"
      />
    )
  }
  const drop = priceDrop(series, marks)
  const dropWeek = drop ? weeks.find((x) => x.from <= drop.day && drop.day <= shiftDay(x.from, 6)) : undefined
  const axis = token('ink-tertiary')
  return (
    <section className={CARD} data-testid="demand-weekly">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h2 className={TITLE}>{title}</h2>
        <p className="text-sm text-ink-secondary">por semana, desde que se publicó</p>
      </div>
      <div
        className="mt-4 h-[200px] w-full sm:h-[230px]"
        role="img"
        aria-label={`${title}, por semana: ${weeks.map((x) => `semana del ${shortDay(x.from)}, ${fmt(x.searches)}`).join('; ')}.`}
      >
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={weeks} margin={{ top: 22, right: 4, bottom: 4, left: -18 }}>
            <CartesianGrid stroke={token('border')} vertical={false} />
            <XAxis dataKey="from" tickFormatter={shortDay} tick={{ fill: axis, fontSize: 12 }} tickLine={false} axisLine={false} minTickGap={28} tickMargin={8} padding={{ left: 12, right: 12 }} />
            <YAxis allowDecimals={false} tick={{ fill: axis, fontSize: 12 }} tickLine={false} axisLine={false} width={44} />
            <Tooltip
              labelFormatter={(d) => `Semana del ${shortDay(String(d))}`}
              formatter={(v) => [`${fmt(Number(v))} ${Number(v) === 1 ? 'búsqueda' : 'búsquedas'}`, '']}
              separator=""
              contentStyle={{ borderRadius: 10, borderColor: token('border'), fontSize: 13, color: token('ink') }}
            />
            {dropWeek && drop && (
              <ReferenceLine
                x={dropWeek.from}
                stroke={token('ink-secondary')}
                strokeDasharray="3 3"
                label={{ value: `Bajó de precio (${shortDay(drop.day)}) esa semana`, position: 'top', fill: token('ink'), fontSize: 12 }}
              />
            )}
            <Area type="linear" dataKey="searches" stroke={token('secondary')} strokeWidth={2} fill={token('map-2')} fillOpacity={0.6} dot={false} isAnimationActive={false} />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </section>
  )
}

function shiftDay(day: string, n: number): string {
  const d = new Date(`${day}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

function Filtered({ m, w }: { m: MapSearchesOk | null; w: 'la' | 'lo' }) {
  const used = m?.used
  const groups = used && used.status === 'ok' ? filteredGroups(used) : []
  const max = Math.max(1, ...groups.flatMap((g) => g.rows.map((r) => r.n)))
  return (
    <section className={CARD} data-testid="demand-filtered">
      <h2 className={TITLE}>Qué filtraron</h2>
      <div className="mt-4">
        {!m ? (
          <MoreData text={NOT_RECORDED} />
        ) : used?.status === 'longer-period' ? (
          <MoreData text="Lo que filtraron se ve en 30 y 90 días." />
        ) : used?.status !== 'ok' ? (
          <MoreData text={`Necesitamos más datos: lo mostramos cuando ${w} hayan encontrado al menos 3 personas con cuenta.`} />
        ) : groups.length === 0 ? (
          <MoreData text="Necesitamos más datos: ningún filtro llega a 3 personas." />
        ) : (
          <>
            <div className="space-y-5">
              {groups.map((g) => (
                <div key={g.label}>
                  <h3 className={`${LABEL} mb-2`}>{g.label}</h3>
                  <Bars rows={g.rows} max={max} />
                </div>
              ))}
            </div>
            <p className={`mt-4 ${NOTE}`}>Personas con cuenta cuyas búsquedas {w} incluyeron, sin repetir. Una opción con menos de 3 no se muestra.</p>
          </>
        )}
      </div>
    </section>
  )
}

function Almost({ m, w, dropLine }: { m: MapSearchesOk | null; w: 'la' | 'lo'; dropLine: string | null }) {
  const by = m?.almostBy
  const rows = m && by && by.status === 'ok' ? almostRows(by, m.lacks) : []
  const count = m ? (m.almost === 0 ? 'Ninguna en estos días.' : `${fmt(m.almost)} ${m.almost === 1 ? 'búsqueda' : 'búsquedas'} en estos días.`) : null
  return (
    <section className={CARD} data-testid="demand-almost">
      <h2 className={TITLE}>Casi {w} incluyen</h2>
      <p className="mt-1 text-sm text-ink-secondary">Búsquedas que {w} dejaron fuera por una sola cosa.</p>
      <div className="mt-4">
        {!m ? (
          <MoreData text={NOT_RECORDED} />
        ) : rows.length > 0 ? (
          <>
            <Bars rows={rows} max={Math.max(...rows.map((r) => r.n))} />
            <p className={`mt-4 ${NOTE}`}>Personas con cuenta, sin repetir. Una razón con menos de 3 no se muestra.</p>
          </>
        ) : (
          <>
            <p className="text-[15px] text-ink">{count}</p>
            {m.almost > 0 && (
              <div className="mt-3">
                <MoreData
                  text={by?.status === 'longer-period'
                    ? `Qué ${w} dejó fuera se ve en 30 y 90 días.`
                    : by?.status === 'ok'
                      ? 'Necesitamos más datos: ninguna razón llega a 3 personas.'
                      : `Necesitamos más datos: decimos qué ${w} dejó fuera cuando lo hagan al menos 3 personas con cuenta.`}
                />
              </div>
            )}
          </>
        )}
      </div>
      {dropLine && (
        <>
          <div className="my-4 h-px bg-border" aria-hidden="true" />
          <p className="text-sm text-ink">{dropLine}</p>
        </>
      )}
    </section>
  )
}

/** NEG-38 «Qué buscan» — one home's map searches. */
export default function SearchDemand({ block, listing, searchSeries, marks, thirty }: {
  block: Block
  /** On the 90 days: the 30 days' record, so no line can be subtracted down to 1 or 2 people. */
  thirty?: MapSearches
  listing: OwnerListing
  searchSeries: SearchSeries | undefined
  /** The longest period's change marks: the line runs from the day it was published. */
  marks: Marks['list'] | undefined
}) {
  const w = pronoun(listing.propertyType) === 'lo' ? 'lo' : 'la'
  const raw = block.mapSearches && block.mapSearches.status === 'ok' ? block.mapSearches : null
  const m = raw && thirty ? guardLongerPeriod(raw, thirty) : raw
  const cards: Array<{ key: string; value: string; label: string }> = [
    { key: 'included', value: m ? fmt(m.included) : '—', label: m?.included === 1 ? 'vez en búsquedas del mapa' : 'veces en búsquedas del mapa' },
    { key: 'almost', value: m ? fmt(m.almost) : '—', label: m?.almost === 1 ? `búsqueda casi ${w} incluye` : `búsquedas casi ${w} incluyen` },
    { key: 'seen', value: fmt(block.totals.seen), label: `${w} abrieron` },
    { key: 'saved', value: fmt(block.totals.saved), label: `${w} guardaron` },
  ]
  const dropLine = m ? priceDropLine(searchSeries, marks) : null
  return (
    <div className="space-y-5" data-testid="listing-demand">
      <div>
        <ul className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4" data-testid="demand-totals">
          {cards.map((c) => (
            <li key={c.key} className="min-w-0 rounded-[20px] border border-border bg-white px-3.5 py-4 shadow-light sm:p-5">
              <p>
                <span className="font-serif text-[30px] font-normal leading-none text-ink sm:text-[34px]">{c.value}</span>
                {' '}
                <span className="mt-2 block text-sm text-ink-secondary sm:text-[15px]">{c.label}</span>
              </p>
            </li>
          ))}
        </ul>
        <p className={`mt-3 ${NOTE}`}>
          Búsquedas del mapa en {listing.district ?? 'su distrito'} cuyos filtros {w} incluyen, aunque no estuviera en pantalla.
        </p>
      </div>
      <div className="grid gap-5 lg:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_300px_300px] lg:items-start">
        <div className="min-w-0 lg:col-span-2 xl:col-span-1">
          <Weekly series={searchSeries} marks={marks ?? []} listing={listing} w={w} since={m ? m.since : null} />
        </div>
        <Filtered m={m} w={w} />
        <Almost m={m} w={w} dropLine={dropLine} />
      </div>
    </div>
  )
}
