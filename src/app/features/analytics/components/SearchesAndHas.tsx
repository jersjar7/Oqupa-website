import { Link } from 'react-router-dom'
import { CirclePlus, Search } from 'lucide-react'
import type { Block, OwnerListing, PeriodKey } from '../types'
import { similarSearches } from '../searchDemand'
import { featuresMoreData, rowsOf } from './WhatItHas'
import { MoreData } from './Section'
import { shortDay } from '../words'

// PUB-40 — the row under «Veces que la abrieron» in one listing's numbers
// (board w-numbers, E6): how often homes like it came up in map searches
// (PUB-38's `similar`), and what the most-opened similar homes have (NEG-08's
// `features`, the «Lo que tiene» view in short). Behind `listingSearchDemand`.
// No «Avísame» count and nothing about alerts (ADR-085).

const CARD = 'min-w-0 rounded-[20px] border border-border bg-white p-5 shadow-light sm:p-7'
const LINK = 'inline-flex min-h-11 items-center font-sans text-[15px] font-medium text-secondary underline-offset-2 hover:text-secondary-hover hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary focus-visible:ring-offset-2 rounded'

/** «Salieron 210 veces en búsquedas» — homes like it, in map searches over the period. */
export function SimilarSearchesCard({ block, listing, period }: { block: Block; listing: OwnerListing; period: PeriodKey }) {
  const s = similarSearches(block.mapSearches, listing.propertyType, period)
  return (
    <section className={CARD} data-testid="numbers-searches">
      <div className="flex items-start gap-3">
        <Search className="mt-1 h-5 w-5 shrink-0 text-secondary" strokeWidth={2.2} aria-hidden="true" />
        {'title' in s ? (
          <div className="min-w-0">
            <h2 className="text-balance font-serif text-[22px] font-normal leading-tight text-ink">{s.title}</h2>
            <p className="mt-1.5 text-[15px] leading-snug text-ink-secondary">{s.sub}</p>
          </div>
        ) : (
          <div className="min-w-0 flex-1">
            <h2 className="font-serif text-[22px] font-normal leading-tight text-ink">Búsquedas del mapa</h2>
            <div className="mt-3"><MoreData text={s.moreData} /></div>
          </div>
        )}
      </div>
    </section>
  )
}

/** «Lo que tienen las parecidas que más se abren», in short: what it lacks, each with its action. */
export function HasCard({ block, listing }: { block: Block; listing: OwnerListing }) {
  const edit = `/app/listings/${listing.id}/edit`
  const f = block.features
  const ok = f && f.status === 'ok' ? f : null
  const rows = ok ? rowsOf(ok, false).missing : null
  return (
    <section className={CARD} data-testid="numbers-has">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 className="text-balance font-serif text-[22px] font-normal leading-tight text-ink">Lo que tienen las parecidas que más se abren</h2>
        <p className="text-[15px] text-ink-secondary">
          ¿Algo no es así? <Link to={edit} className={LINK}>Corrígelo</Link>
        </p>
      </div>
      {!rows ? (
        <div className="mt-4"><MoreData text={featuresMoreData(f, listing.district, `del ${shortDay(block.from)} al ${shortDay(block.to)}`)} /></div>
      ) : rows.length === 0 ? (
        <p className="mt-4 border-t border-border pt-4 text-[15px] text-ink">Tiene al menos lo que tiene la mitad de las parecidas que más se abren.</p>
      ) : (
        // Two columns only where each has room (design review r1 #1: beside the sidebar at 768 they wrapped word by word).
        <ul className="mt-3 grid gap-x-8 xl:grid-cols-2">
          {rows.map((r) => (
            <li key={r.title} data-testid="numbers-has-row" className="flex items-start gap-3 border-t border-border py-3.5">
              <CirclePlus className="mt-0.5 h-5 w-5 shrink-0 text-ink-secondary" strokeWidth={2.2} aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <p className="text-[15px] font-medium text-ink">{r.title}</p>
                {r.sub && <p className="text-pretty text-sm text-ink-secondary">{r.sub}</p>}
              </div>
              <Link to={edit} className={`${LINK} -mb-2.5 -mt-3 shrink-0`}>{r.button === 'Agregar fotos' ? 'Agregar' : r.button}</Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
