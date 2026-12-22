// PRO-15 (F58 w-locked-gratis) — a Negocio page opened by a Gratis
// inmobiliaria's administradora (Analítica, Grupos): on the left what she
// already has free, on the right what Negocio adds, its price in dollars with
// the soles beside it, ACTIVAR NEGOCIO and Ver planes. Never «Renovar»: that
// is for a plan that ended. Nothing is bought here; the button opens NEG-28.
import { Link } from 'react-router-dom'
import { CircleCheck, Folder, LineChart } from 'lucide-react'
import { useSetPageMeta } from '@/app/components/shell/pageMetaContext'
import { conceptButtonLook } from '@/app/components/ui/Button'
import { FOCUS_RING } from '@/app/components/ui/states'
import { ActivarLink, NegocioPriceBlock, useSellsNegocio } from '../components/GratisParts'
import { G, LOCKED, PLANES_PATH } from '../gratisWords'

const PAGE = 'mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8'
const CARD = 'flex min-w-0 flex-col rounded-[20px] border border-border bg-white p-6 shadow-light'

export default function LockedNegocioPage({ kind, inmName }: { kind: 'analitica' | 'grupos'; inmName: string }) {
  const w = LOCKED[kind]
  const sells = useSellsNegocio()
  useSetPageMeta({ title: w.title, subtitle: inmName })
  return (
    <div className={`${PAGE} grid items-start gap-4 lg:grid-cols-2`} data-testid="locked-negocio" data-kind={kind}>
      <section className={CARD} aria-labelledby="locked-free">
        <h2 id="locked-free" className="flex items-center gap-2.5 font-serif text-[22px] font-normal leading-tight text-ink">
          <CircleCheck aria-hidden="true" className="h-5 w-5 shrink-0 text-secondary" strokeWidth={1.8} />
          Ya lo tienes gratis
        </h2>
        <p className="mt-3 font-sans text-base text-ink">{w.freeLine}</p>
        <div className="mt-5">
          <Link to="/app/listings" className={`${conceptButtonLook('outline')} min-h-[46px] px-6 text-sm`}>{w.freeButton}</Link>
        </div>
      </section>
      <section className={CARD} aria-labelledby="locked-negocio">
        <h2 id="locked-negocio" className="flex items-center gap-2.5 font-serif text-[22px] font-normal leading-tight text-ink">
          {kind === 'grupos' ? <Folder aria-hidden="true" className="h-5 w-5 shrink-0 text-secondary" strokeWidth={1.8} /> : <LineChart aria-hidden="true" className="h-5 w-5 shrink-0 text-secondary" strokeWidth={1.8} />}
          {w.negocioTitle}
        </h2>
        <ul className="mt-3 list-disc space-y-1.5 pl-5 font-sans text-base text-ink">
          {w.negocioLines.map((t) => <li key={t}>{t}</li>)}
        </ul>
        <div className="mt-5"><NegocioPriceBlock /></div>
        <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-3">
          <ActivarLink />
          {sells && <Link to={PLANES_PATH} className={`rounded-sm font-sans text-base font-medium text-secondary hover:text-secondary-hover ${FOCUS_RING}`}>{G.seePlans}</Link>}
        </div>
      </section>
    </div>
  )
}
