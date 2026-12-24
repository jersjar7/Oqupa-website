// IA-30 — the pieces the approval pages share: the state chip, the «Lo pidió» card and the listing's card as it will look.
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Heart } from 'lucide-react'
import { thumbnail } from '@/lib/imageUrl'
import { CARD } from '@/app/features/aiConnections/ConnectionsParts'
import { DETAIL as W } from './aiApprovalsWords'
import { STATE_CHIP, type ApprovalState, type Tone } from './approvalsModel'
import type { ListingFacts } from './listingFacts'

const CHIP: Record<Tone, string> = {
  wait: 'bg-yellow-soft text-ink',
  good: 'bg-green-soft text-green-d',
  quiet: 'bg-surface-muted text-ink-secondary',
  bad: 'bg-red-soft text-error-strong',
}

export function ApprovalChip({ state }: { state: ApprovalState }) {
  const c = STATE_CHIP[state]
  return <span className={`inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-1 font-sans text-[11px] font-medium uppercase leading-none tracking-[0.6px] ${CHIP[c.tone]}`}>{c.label}</span>
}

export function Facts({ rows }: { rows: Array<[string, ReactNode]> }) {
  return (
    <dl className="font-sans text-[15px]">
      {rows.map(([k, v]) => (
        <div key={k} className="grid grid-cols-[110px_minmax(0,1fr)] gap-x-3 border-b border-border py-3 last:border-b-0">
          <dt className="text-ink-secondary">{k}</dt>
          <dd className="min-w-0 text-ink">{v}</dd>
        </div>
      ))}
    </dl>
  )
}

/** «Lo pidió»: the AI, the account, the permission, why it waits and when. */
export function AskedByCard({ ai, rows }: { ai: string; rows: Array<[string, ReactNode]> }) {
  return (
    <section className={`${CARD} px-4 py-4 sm:px-5`} aria-labelledby="asked-by">
      <h3 id="asked-by" className="font-sans text-xs font-medium uppercase tracking-wide text-ink-secondary">{W.askedBy}</h3>
      <p className="mt-2 font-sans text-[17px] font-medium text-ink">{ai}</p>
      <p className="font-sans text-[14px] text-ink-secondary">{W.account}</p>
      <div className="mt-2"><Facts rows={rows} /></div>
    </section>
  )
}

/** The listing's card as visitors will see it (concept: «Así se verá en Oqupa»), with its facts beside it. */
export function ListingPreview({ facts, listingId, dim = false, heading }: { facts: ListingFacts; listingId: string | null; dim?: boolean; heading: string }) {
  const photo = facts.photos[0]
  return (
    <section className={`${CARD} px-4 py-4 sm:px-5 ${dim ? 'opacity-70' : ''}`} aria-labelledby="looks-like">
      <h3 id="looks-like" className="font-sans text-xs font-medium uppercase tracking-wide text-ink-secondary">{heading}</h3>
      <div className="mt-3 flex flex-col gap-4 xl:grid xl:grid-cols-[minmax(0,320px)_minmax(0,1fr)]">
        <div className="w-full max-w-[360px] self-start rounded-2xl border border-border bg-white p-3 shadow-light">
          <p className="font-sans text-[17px] font-medium text-ink">{facts.label}</p>
          <p className="font-sans text-[14px] text-ink-secondary">{facts.specsText}</p>
          <div className="relative mt-2 aspect-[16/10] overflow-hidden rounded-xl bg-surface-muted">
            {photo && <img src={thumbnail(photo)} alt="" className="h-full w-full object-cover" loading="lazy" />}
            <span className="absolute right-2 top-2 flex h-9 w-9 items-center justify-center rounded-full bg-white" aria-hidden="true"><Heart className="h-5 w-5 text-ink" /></span>
          </div>
          <div className="mt-2 flex items-end justify-between gap-2">
            <div>
              <p className="font-sans text-xs font-medium uppercase tracking-wide text-ink-secondary">{facts.operation}</p>
              <p className="font-serif text-[24px] leading-[30px] text-green-d">{facts.priceText}</p>
            </div>
            {listingId && <Link to={`/property/${listingId}`} className="inline-flex min-h-11 items-center rounded-full bg-secondary px-5 font-sans text-sm font-bold uppercase tracking-[1px] text-white">{W.see}</Link>}
          </div>
        </div>
        <Facts rows={[[W.type, facts.typeLine], [W.price, facts.priceText], [W.size, facts.sizeText || '—'], [W.address, facts.address || '—'], [W.photos, `${facts.photoCount} ${facts.photoCount === 1 ? 'foto' : 'fotos'}`]]} />
      </div>
    </section>
  )
}
