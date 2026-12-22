// NEG-28 — /app/payments, and the way back from Stripe for Negocio. PAY-02's session returns to
// /app/payments?negocio=ok|cancelado; those two go to the screens drawn for them (Negocio activo, and the review with
// «Volviste sin pagar»). Anything else is Pagos, unchanged.
import { Navigate, useSearchParams } from 'react-router-dom'
import PaymentHistoryPage from '@/app/features/boost/pages/PaymentHistoryPage'

export default function PaymentsReturn() {
  const [params] = useSearchParams()
  const negocio = params.get('negocio')
  if (negocio === 'ok') return <Navigate to="/negocio/listo" replace />
  if (negocio === 'cancelado') return <Navigate to="/negocio/activar?pago=cancelado" replace />
  return <PaymentHistoryPage />
}
