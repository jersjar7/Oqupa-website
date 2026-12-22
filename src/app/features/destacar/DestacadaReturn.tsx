// PUB-25 — shows «Destacada» over Mis propiedades when the address says which listing was just bought
// (/app/listings?destacada=<id>, set by PaymentsReturn on the way back from Stripe).
import { lazy, Suspense, useCallback } from 'react'
import { useSearchParams } from 'react-router-dom'
// Loaded only when the address names a listing: the page itself carries none of this.
const DestacadaDialog = lazy(() => import('./DestacadaDialog'))

export default function DestacadaReturn() {
  const [params, setParams] = useSearchParams()
  const id = params.get('destacada')
  const close = useCallback(() => setParams((p) => { const n = new URLSearchParams(p); n.delete('destacada'); return n }, { replace: true }), [setParams])
  if (!id || !/^[A-Za-z0-9_-]{1,128}$/.test(id)) return null
  return <Suspense fallback={null}><DestacadaDialog listingId={id} onClose={close} /></Suspense>
}
