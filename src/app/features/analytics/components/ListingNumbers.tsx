import { useEffect, useState, type ReactNode } from 'react'
import BarChart from '@/app/components/ui/BarChart'
import { imageUrl } from '@/lib/imageUrl'
import type { Block, OwnerListing, PeriodKey, Series } from '../types'
import { trendSeries } from '../selectors'
import { fmt, moreDataText, pronoun, shortDay } from '../words'
import { arrivalRows, busiestDayText, changeLine, comparison, liveFrom, longDay, numbersTitle, percentLine, previousFrom } from '../numbers'
import { MoreData } from './Section'

// PUB-10 — one listing's numbers in the concept's look (board w-numbers; at
// phone width m-w-numbers): header, four totals, "Veces que la abrieron, por
// día" and Cómo llegaron. White cards on cream; numbers in Roboto Serif.

const CARD = 'min-w-0 rounded-[20px] border border-border bg-white shadow-light'

/** Thumbnail, "Números de tu casa en Castilla", its facts and when it was published. */
export function NumbersHeader({ listing, today, aside }: { listing: OwnerListing; today: string; aside?: ReactNode }) {
  const published = pronoun(listing.propertyType) === 'lo' ? 'publicado' : 'publicada'
  const facts = [listing.sub, listing.publishedDay ? `${published} el ${longDay(listing.publishedDay, today)}` : ''].filter(Boolean).join(' · ')
  return (
    <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
      <div className="flex min-w-0 items-center gap-4">
        {listing.photoKey
          ? <img src={imageUrl.thumbnail(listing.photoKey)} alt="" className="h-16 w-16 shrink-0 rounded-[14px] object-cover sm:h-[72px] sm:w-[72px]" />
          : <span aria-hidden="true" className="h-16 w-16 shrink-0 rounded-[14px] bg-surface-strong sm:h-[72px] sm:w-[72px]" />}
        <div className="min-w-0">
          {/* The top bar holds the page's h1. */}
          <h2 className="font-serif text-[26px] font-normal leading-tight text-ink sm:text-[28px]">
            {numbersTitle(listing.propertyType, listing.district)}
          </h2>
          {facts && <p className="mt-1 text-[15px] text-ink-secondary">{facts}</p>}
        </div>
      </div>
      {aside}
    </div>
  )
}

/** The four totals: Se mostró, La abrieron, Tocaron WhatsApp, La guardaron (ADR-054 words, digits). */
export function TotalsCards({
  block, period, propertyType, countingSince, whatsappSince, publishedDay, isAll, hideUnrecorded = false, many = false, phone = false,
}: {
  /** VAR-60 (m-w-resumen, m-w-stats): the phone's cards — serif digits, the change as a percent, the drawn order. */
  phone?: false | 'resumen' | 'analitica'
  /** NEG-06 General: all the listings — "Se mostraron", "Las abrieron", "Las guardaron", in the concept's order. */
  many?: boolean
  /** NEG-20's Resumen passes the team numbers: only these parts are read. */
  block: Pick<Block, 'from' | 'to' | 'totals' | 'previous' | 'whatsappFrom'>
  period: PeriodKey
  propertyType?: string | null
  /** The first counted day, said when there is no period before to compare with. */
  countingSince: string | null | undefined
  whatsappSince: string | null | undefined
  publishedDay: string | null | undefined
  /** The period is "Todo": nothing before it to compare with. */
  isAll: boolean
  /** The owner report: a number not recorded yet is left out, never explained. */
  hideUnrecorded?: boolean
}) {
  const t = block.totals
  const cmp = comparison(block, period, { isAll, publishedDay, countingSince, propertyType })
  const p = cmp.compare ? block.previous : null
  // WhatsApp taps compare only when they were recorded for the whole period before (review 1 #1).
  const whatsappWhole = !!whatsappSince && whatsappSince <= previousFrom(block)
  const it = many ? 'Las' : pronoun(propertyType) === 'lo' ? 'Lo' : 'La'
  const cards: Array<{ key: string; label: string; value: number | null; line: ReturnType<typeof changeLine>; note?: string }> = [
    { key: 'shown', label: many ? 'Se mostraron' : 'Se mostró', value: t.shown, line: changeLine(t.shown, p?.shown, period, null) },
    { key: 'seen', label: `${it} abrieron`, value: t.seen, line: changeLine(t.seen, p?.seen, period, null) },
    {
      key: 'whatsapp',
      label: 'Tocaron WhatsApp',
      value: t.whatsapp,
      // Counted only from the day recording began; before that, no change to show.
      line: block.whatsappFrom
        ? { text: `Contamos desde el ${shortDay(block.whatsappFrom)}`, up: null }
        : p && whatsappWhole ? changeLine(t.whatsapp, p.whatsapp, period, null) : null,
      note: t.whatsapp === null ? moreDataText('whatsapp', { status: 'not-recorded' }) : undefined,
    },
    { key: 'saved', label: `${it} guardaron`, value: t.saved, line: changeLine(t.saved, p?.saved, period, null) },
  ]
  // The concept's General puts La(s) guardaron before Tocaron WhatsApp.
  if (many) cards.push(...cards.splice(2, 1))
  if (phone === 'resumen') cards.push(...cards.splice(2, 1))
  if (phone) {
    const was = (k: string) => (k === 'whatsapp' ? (p && whatsappWhole && !block.whatsappFrom ? p.whatsapp : undefined) : p?.[k as 'shown' | 'seen' | 'saved'])
    for (const c of cards) {
      const pl = percentLine(c.value, was(c.key))
      if (pl) c.line = { text: phone === 'resumen' ? `${pl.text} vs. mes anterior` : pl.text, up: pl.up }
    }
  }
  const shown = hideUnrecorded ? cards.filter((c) => c.value !== null) : cards
  // Three left (the owner report without WhatsApp): two and one full width on a phone, a row of three on a computer.
  const three = shown.length === 3
  const cols = three ? 'grid-cols-2 lg:grid-cols-3' : 'grid-cols-2 lg:grid-cols-4'
  return (
    <div>
    <ul className={`grid ${cols} gap-3 sm:gap-4`} data-testid="numbers-totals">
      {shown.map((c) => (
        <li key={c.key} className={`${CARD} flex flex-col px-3.5 py-4 sm:p-5 ${three ? 'last:col-span-2 lg:last:col-span-1' : ''}`}>
          <p className="flex min-w-0 flex-wrap items-baseline gap-x-2">
            <span data-value="" className={`font-serif font-normal leading-none text-ink sm:text-[40px] ${phone ? 'text-[40px] [font-variant-numeric:lining-nums]' : 'text-[30px]'}`}>
              {c.value === null ? '—' : fmt(c.value)}
            </span>
            {c.value !== null && !phone && <span className="text-[15px] text-ink-secondary">{c.value === 1 ? 'vez' : 'veces'}</span>}
          </p>
          <p data-label="" className={`mt-2 text-ink-secondary sm:text-[15px] ${phone ? 'text-[16px]' : 'text-sm'}`}>{c.label}</p>
          {c.note
            ? <p className="mt-1.5 font-serif text-xs font-light italic leading-snug text-ink-tertiary">{c.note}</p>
            : c.line && (
              <p className={`mt-1.5 font-medium leading-snug ${phone ? 'text-[14px] font-bold' : 'text-sm'} ${c.line.up === true ? 'text-secondary' : 'text-ink-secondary'}`}>
                {c.line.text}
              </p>
            )}
        </li>
      ))}
    </ul>
    {/* No period before to compare with: said once, not on every card. */}
    {cmp.note && <p className="mt-3 text-sm text-ink-secondary">{cmp.note}</p>}
    </div>
  )
}

/** Gaps that leave a month's bars readable on a phone (UI-03's default leaves them 2 px wide). */
const barGap = (n: number) => (n > 60 ? 1 : n > 14 ? 3 : 8)
/** The bar chart's width at most: 16 px bars and those gaps. */
const barsWidth = (n: number) => n * 16 + (n - 1) * barGap(n)

const PHONE = '(max-width: 639px)'
/** True on a phone-width screen; false where the width cannot be read (tests, old browsers). */
function usePhoneWidth(): boolean {
  const read = () => typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia(PHONE).matches
  const [phone, setPhone] = useState(read)
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return
    const mql = window.matchMedia(PHONE)
    const on = () => setPhone(mql.matches)
    mql.addEventListener?.('change', on)
    return () => mql.removeEventListener?.('change', on)
  }, [])
  return phone
}

/** Veces que la abrieron, por día — the UI-03 bar chart, one bar a day, the busiest day named. */
export function OpensByDay({ series, block, propertyType, publishedDay, aside, children, fill = false }: {
  series: Series | undefined
  block: Pick<Block, 'from' | 'to'>
  propertyType?: string | null
  publishedDay?: string | null
  /** Beside the title, e.g. the days shown ("7 nov – 6 dic", the owner report). */
  aside?: ReactNode
  /** Under the busiest-day line. */
  children?: ReactNode
  /** The owner report: solid bars across the card's whole width. */
  fill?: boolean
}) {
  const word = pronoun(propertyType)
  // On a phone the chart is short, as the concept draws it (VAR-07 design review:
  // at 200 px it filled the first screen).
  const height = usePhoneWidth() ? 128 : 200
  // From the day it was published: earlier days are not days nobody opened it.
  const start = liveFrom(series, block, publishedDay)
  const points = trendSeries(series, block).filter((p) => p.day >= start)
  const data = points.map((p) => ({ label: shortDay(p.day), value: p.seen }))
  const busiest = busiestDayText(points, propertyType)
  const first = points[0]
  const middle = points[Math.floor((points.length - 1) / 2)]
  const last = points[points.length - 1]
  const label = `Veces que ${word} abrieron, por día`
  return (
    <section className={`${CARD} p-5 sm:p-7`} data-testid="numbers-by-day">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 className="font-serif text-[22px] font-normal leading-tight text-ink">
          <span className="hidden sm:inline">{label}</span>
          <span className="sm:hidden">{word === 'lo' ? 'Lo' : 'La'} abrieron, por día</span>
        </h2>
        {aside && <p className="text-[15px] text-ink-secondary">{aside}</p>}
      </div>
      <div className="mt-2">
        <BarChart label={label} data={data} notEnoughData={data.length === 0} height={height} gap={barGap(data.length)} fill={fill} tone={fill ? 'solid' : 'soft'} />
      </div>
      {data.length > 0 && (
        // As wide as the bars (16 px each, the chart's gaps), so the days sit under them.
        <div aria-hidden="true" className="mt-2 flex justify-between text-[13px] text-ink-tertiary" style={fill ? undefined : { maxWidth: barsWidth(data.length) }}>
          <span>{first ? shortDay(first.day) : ''}</span>
          {points.length > 6 && middle && <span className="hidden sm:inline">{shortDay(middle.day)}</span>}
          <span>{last && last !== first ? shortDay(last.day) : ''}</span>
        </div>
      )}
      {busiest && <p className="mt-4 text-[15px] text-ink-secondary">{busiest}</p>}
      {children}
    </section>
  )
}

/** Cómo llegaron — the rows add up to the opens; a row nobody recorded says "Sin dato" (ADR-058). */
export function HowTheyArrived({ sources, opens, propertyType, many = false }: { sources: Block['sources'] | undefined; opens: number; propertyType?: string | null; many?: boolean }) {
  const word = many ? 'las' : pronoun(propertyType)
  const a = arrivalRows(sources, opens)
  return (
    <section className={`${CARD} p-5 sm:p-7`} data-testid="numbers-arrivals">
      <h2 className="font-serif text-[22px] font-normal leading-tight text-ink">Cómo llegaron</h2>
      {a.kind === 'thin' ? (
        <div className="mt-4"><MoreData text={a.text} /></div>
      ) : (
        <>
          <ul className="mt-4 space-y-4">
            {a.rows.map((r) => (
              <li key={r.key}>
                <div className="flex items-baseline justify-between gap-3 text-[15px]">
                  <span data-label="" className="text-ink">{r.label}</span>
                  <span data-value="" className="tabular-nums text-ink">{fmt(r.value)}</span>
                </div>
                <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-surface-strong" aria-hidden="true">
                  <div
                    className={`h-full rounded-full ${r.key === 'unknown' ? 'bg-ink-tertiary' : 'bg-secondary'}`}
                    style={{ width: `${a.total ? (r.value / a.total) * 100 : 0}%` }}
                  />
                </div>
                {r.detail && <p className="mt-1.5 text-[13px] leading-snug text-ink-secondary">{r.detail}</p>}
              </li>
            ))}
          </ul>
          <p className="mt-5 font-serif text-xs font-light italic leading-snug text-ink-tertiary">
            {a.kind === 'platform'
              ? `${moreDataText('sources', { status: 'not-recorded' })} Mientras tanto, cuántas veces ${word} abrieron en la web y en la app.`
              : [
                  a.addsUp ? `Suman las ${fmt(opens)} veces que ${word} abrieron.` : '',
                  'Dentro de Oqupa: desde el mapa, una lista u otra pantalla de Oqupa; todavía no las separamos.',
                  a.rows.some((r) => r.key === 'unknown') ? 'Sin dato: veces que no sabemos cómo llegaron (antes de que empezáramos a registrarlo, o desde una versión antigua de la app).' : '',
                ].filter(Boolean).join(' ')}
          </p>
        </>
      )}
    </section>
  )
}
