// NEG-32 (H3 w-an-locked) — Analítica for an administradora whose Negocio plan ended: each property still shows its own numbers
// (left), and what is paused with the plan (right) with VER PLAN. The 12 months of numbers are kept and come back on renewal.
import { Link } from 'react-router-dom'
import { CircleCheck, CirclePause } from 'lucide-react'
import { useSetPageMeta } from '@/app/components/shell/pageMetaContext'
import { conceptButtonLook } from '@/app/components/ui/Button'
import { useSellsNegocio } from '@/app/features/negocioFree/components/GratisParts'
import { L, RENEW_PATH } from './lapseWords'

const PAGE = 'mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8'

export default function AnaliticaLapsedPage({ inmName }: { inmName: string }) {
  useSetPageMeta({ title: L.anTitle, subtitle: inmName })
  const sells = useSellsNegocio()
  return (
    <div className={`${PAGE} grid items-start gap-4 lg:grid-cols-2`} data-testid="analitica-lapsed">
      <section aria-labelledby="an-free" className="flex min-w-0 flex-col rounded-[20px] border border-border bg-white p-6 shadow-light">
        <h2 id="an-free" className="flex items-center gap-2.5 font-serif text-[22px] font-normal leading-tight text-ink">
          <CircleCheck aria-hidden="true" className="h-5 w-5 shrink-0 text-secondary" strokeWidth={1.8} />{L.anFreeTitle}
        </h2>
        <p className="mt-3 font-sans text-base text-ink">{L.anFreeLine}</p>
        <div className="mt-5"><Link to="/app/listings" className={`${conceptButtonLook('outline')} min-h-[46px] px-6 text-sm`}>{L.anFreeButton}</Link></div>
      </section>
      <section aria-labelledby="an-paused" className="flex min-w-0 flex-col rounded-[20px] bg-surface-muted p-6">
        <h2 id="an-paused" className="flex items-center gap-2.5 font-serif text-[22px] font-normal leading-tight text-ink">
          <CirclePause aria-hidden="true" className="h-5 w-5 shrink-0 text-ink" strokeWidth={1.8} />{L.anPausedTitle}
        </h2>
        <ul className="mt-3 list-disc space-y-1.5 pl-5 font-sans text-base text-ink">
          {L.anPausedLines.map((t) => <li key={t}>{t}</li>)}
        </ul>
        <p className="mt-4 font-sans text-sm text-ink-secondary">{L.anPausedNote}</p>
        {sells && <div className="mt-4"><Link to={RENEW_PATH} className={`${conceptButtonLook('main')} min-h-[46px] px-6 text-sm`}>{L.anSeePlan}</Link></div>}
      </section>
    </div>
  )
}
