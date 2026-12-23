// NEG-34 (w-leads, m-w-leads): «Sol del Norte · diciembre — 3 de hasta 5», the
// team's shared counter, and «Tú · diciembre — 0 de 1» for an asesor alone. It
// lives only in the page header — nowhere else repeats it.
import { counterText, type Allowance } from '../lib/leadsAllowance'
import NeedMoreLink from './NeedMoreLink'

export default function AllowanceCard({ allowance }: { allowance: Allowance }) {
  return (
    <div className="w-full sm:w-[340px]" data-testid="allowance">
      <div className="rounded-2xl border border-border bg-white px-4 py-3">
        <div className="flex items-center justify-between gap-3 text-sm">
          <span className="min-w-0 truncate font-medium text-text-primary">{allowance.who}</span>
          <span className="shrink-0 whitespace-nowrap text-text-secondary">{counterText(allowance)}</span>
        </div>
        {allowance.used !== null && <div className="mt-2 h-2 overflow-hidden rounded-full bg-surface-muted" role="progressbar"
          aria-label="Oportunidades usadas este mes" aria-valuemin={0} aria-valuemax={100} aria-valuenow={allowance.percent}>
          <div className="h-full rounded-full bg-secondary transition-all" style={{ width: `${allowance.percent}%` }} />
        </div>}
      </div>
      {allowance.needMore && <NeedMoreLink className="mt-2" />}
    </div>
  )
}
