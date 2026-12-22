// PRO-15 — the small pieces the Gratis screens share: ACTIVAR NEGOCIO (a link
// to NEG-28's page, never a purchase made here) and Negocio's price with the
// soles beside it (PAY-06, from the one stored daily rate).
import { Link } from 'react-router-dom'
import { conceptButtonLook } from '@/app/components/ui/Button'
import { useCapabilitySwitch } from '@/lib/capabilitySwitches'
import { formatApproxSoles, useFxRate } from '@/lib/fxRate'
import { EXTRA_ASESOR_CENTS, NEGOCIO_CENTS, usd } from '@/lib/negocioPrices'
import { ACTIVAR_PATH, BILLING_SWITCH, G } from '../gratisWords'

/** Whether the website sells Negocio now (`negocioBilling`): off, no price and no buttons that lead to a missing page. */
export const useSellsNegocio = (): boolean => useCapabilitySwitch(BILLING_SWITCH)

/** ACTIVAR NEGOCIO, as a link: /negocio/activar owns the payment. */
export function ActivarLink({ className = '' }: { className?: string }) {
  if (!useSellsNegocio()) return null
  return (
    <Link to={ACTIVAR_PATH} className={`${conceptButtonLook('main')} min-h-[46px] px-6 text-sm ${className}`.trim()}>
      {G.activate}
    </Link>
  )
}

/** «US$ 9.99 al mes  aprox. S/. 37.46 · con 1 asesor» and the extra-asesor line under it. */
export function NegocioPriceBlock() {
  const sells = useSellsNegocio()
  const fx = useFxRate()
  if (!sells) return null
  const soles = formatApproxSoles(NEGOCIO_CENTS, fx?.usdToPen)
  return (
    <div data-testid="negocio-price">
      <p className="flex flex-wrap items-baseline gap-x-2">
        <span className="font-serif text-[24px] font-normal leading-tight text-ink">{usd(NEGOCIO_CENTS)} al mes</span>
        <span className="font-sans text-sm text-ink-secondary">{soles ? `${soles} · con 1 asesor` : 'con 1 asesor'}</span>
      </p>
      <p className="mt-0.5 font-sans text-sm text-ink-secondary">
        {usd(EXTRA_ASESOR_CENTS)} por cada asesor más. Es el total: no se suma nada al pagar.
      </p>
    </div>
  )
}

/** The same price inside a sentence: «US$ 9.99 (aprox. S/. 37.46) al mes con 1 asesor y US$ 2.99 por cada asesor más». */
export function usePriceSentence(): string {
  const fx = useFxRate()
  const soles = formatApproxSoles(NEGOCIO_CENTS, fx?.usdToPen)
  return `${usd(NEGOCIO_CENTS)}${soles ? ` (${soles})` : ''} al mes con 1 asesor y ${usd(EXTRA_ASESOR_CENTS)} por cada asesor más`
}
