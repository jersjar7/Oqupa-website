// NEG-28 — /app/payments, and the way back from Stripe for Negocio. PAY-02's session returns to
// /app/payments?negocio=ok|cancelado; those two go to the screens drawn for them (Negocio activo, and the review with
// «Volviste sin pagar»). PLN-01: a return from Stripe's card/cancel page goes to Plan. Anything else is Pagos, unchanged.
import { useEffect, useState } from 'react'
import { Navigate, useSearchParams } from 'react-router-dom'
import { useCapabilitySwitch } from '@/lib/capabilitySwitches'
import PaymentHistoryPage from '@/app/features/boost/pages/PaymentHistoryPage'
import { takePortalTrip } from '@/app/features/plan/planCache'
import { clearPendingDestacar, readPendingDestacar } from '@/app/features/destacar/destacarService'

export default function PaymentsReturn() {
  const [params] = useSearchParams()
  // DISC-36: with Destacar through Stripe on (and the website account), Pagos is the drawn one inside Ajustes.
  const destacarOn = useCapabilitySwitch('destacarCheckout')
  const webAccountOn = useCapabilitySwitch('webAccount')
  const drawnPagos = destacarOn && webAccountOn
  // PLN-01: back from Stripe's card or cancel page, which the Plan page marked before leaving (F73: «Vuelve a Plan»).
  const [fromPlan] = useState(() => takePortalTrip())
  const negocio = params.get('negocio')
  if (negocio === 'ok') return <Navigate to="/negocio/listo" replace />
  if (negocio === 'cancelado') return <Navigate to="/negocio/activar?pago=cancelado" replace />
  if (fromPlan && !params.get('destacar')) return <Navigate to="/app/plan" replace />
  // PUB-25: Destacar's session returns here too. Its address carries no listing, so the one being bought was remembered
  // before leaving; with no memory of it (older tab, private window) this is Pagos, as it always was.
  const destacar = params.get('destacar')
  const bought = destacar === 'ok' || destacar === 'cancelado' ? readPendingDestacar() : null
  if (bought && destacar === 'ok') return <Navigate to={`/app/listings?destacada=${encodeURIComponent(bought)}`} replace />
  if (bought) return <LeftUnpaid />
  if (drawnPagos) return <Navigate to="/ajustes/pagos" replace />
  return <PaymentHistoryPage />
}

/** Back from Stripe without paying: nothing was charged and nothing is said; the memory of the purchase is dropped. */
function LeftUnpaid() {
  useEffect(() => clearPendingDestacar(), [])
  return <Navigate to="/app/listings" replace />
}
