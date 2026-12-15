import type { ReactNode } from 'react'
import { useDelayedFlag } from '@/app/components/ui/states'

/**
 * VAR-01 — loading at phone width (concept m-w-loading): grey shapes in the
 * exact place of the content that is coming, never a spinner on an empty
 * page. The header and tab bar are real from the first moment (they are the
 * Layout's, not the page's). Shapes appear only after 300 ms, so a quick load
 * never flashes them (UI-03, board b-w-empty-loading).
 */

const SK = 'rounded-lg bg-surface-strong'

function Delayed({ label, className = '', children }: { label: string; className?: string; children: ReactNode }) {
  const show = useDelayedFlag(true)
  return (
    <div role="status" aria-busy="true" aria-label={label} className={className}>
      {show && <div data-skeleton="" aria-hidden="true">{children}</div>}
    </div>
  )
}

/** One listing card while it loads: photo, price, facts, address. */
export function CardSkeleton() {
  return (
    <div className="overflow-hidden rounded-[20px] bg-white shadow-card">
      <div className="h-[170px] bg-surface-strong" />
      <div className="flex flex-col gap-2 px-4 py-3.5">
        <div className={`${SK} h-[18px] w-[55%]`} />
        <div className={`${SK} h-3.5 w-[80%]`} />
        <div className={`${SK} h-3.5 w-[40%]`} />
      </div>
    </div>
  )
}

/** A list page: the chips, the count and two cards. */
export function ListSkeleton({ chips = true, className = '' }: { chips?: boolean; className?: string }) {
  return (
    <Delayed label="Cargando" className={className}>
      {chips && (
        <div className="flex gap-2">
          {[44, 96, 92, 80].map((w) => <div key={w} className="h-9 rounded-full bg-surface-strong" style={{ width: w }} />)}
        </div>
      )}
      <div className={`${SK} mt-4 mb-3.5 h-5 w-[170px]`} />
      <div className="flex flex-col gap-3.5">
        <CardSkeleton />
        <CardSkeleton />
      </div>
    </Delayed>
  )
}

/** A listing page: the photo full width, then the price, title and facts. */
export function ListingSkeleton() {
  return (
    <Delayed label="Cargando propiedad" className="-mx-4">
      <div className="h-[300px] bg-surface-strong" />
      <div className="flex flex-col gap-3 px-4 pt-5">
        <div className={`${SK} h-7 w-[45%]`} />
        <div className={`${SK} h-[22px] w-[75%]`} />
        <div className={`${SK} h-4 w-[60%]`} />
        <div className="mt-2 flex gap-2">
          {[72, 72, 88].map((w, i) => <div key={i} className="h-8 rounded-full bg-surface-strong" style={{ width: w }} />)}
        </div>
        <div className={`${SK} mt-3 h-4 w-full`} />
        <div className={`${SK} h-4 w-[92%]`} />
        <div className={`${SK} h-4 w-[70%]`} />
      </div>
    </Delayed>
  )
}
