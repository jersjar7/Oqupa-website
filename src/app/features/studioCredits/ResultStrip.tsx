// STU-L2 — the drawn result of a purchase on the web (states board V34, column «Compra de créditos»): one strip, one action.
// Never claims success from Stripe's redirect alone: «Listo» shows only when the server says the purchase is done.
import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { CircleCheck, CreditCard } from 'lucide-react'
import { InlineSpinner } from '@/app/components/ui/states'
import { pollPurchase } from './studioCreditsLib'
import { readPurchase } from './studioCreditsService'
import { RESULT, SALDO_PATH } from './studioCreditsWords'

export type PurchaseView = { kind: 'none' } | { kind: 'confirming'; stalled: boolean } | { kind: 'done'; credits: number } | { kind: 'failed' }

const PAYMENT_ID = /^[A-Za-z0-9_-]{1,128}$/

/** Reads ?compra=ok&pago=<id> / ?compra=cancelado and asks the server (every 3 s, up to 60 s) how the purchase stands. */
export function usePurchaseView(accountKey: string): { view: PurchaseView; dismiss: () => void } {
  const [params, setParams] = useSearchParams()
  const compra = params.get('compra')
  const pago = params.get('pago')
  const [view, setView] = useState<PurchaseView>({ kind: 'none' })
  const paid = compra === 'ok' && pago && PAYMENT_ID.test(pago) ? pago : null
  const cancelled = compra === 'cancelado'

  useEffect(() => {
    if (cancelled) { setView({ kind: 'failed' }); return }
    if (!paid) { setView({ kind: 'none' }); return }
    let stopped = false
    setView({ kind: 'confirming', stalled: false })
    void pollPurchase(() => readPurchase(accountKey, paid), { isStopped: () => stopped }).then((r) => {
      if (stopped || r.status === 'stopped') return
      if (r.status === 'done') setView({ kind: 'done', credits: r.credits })
      else if (r.status === 'failed') setView({ kind: 'failed' })
      // 60 s without an answer: still not claimed either way; the spinner stops.
      else setView({ kind: 'confirming', stalled: true })
    })
    return () => { stopped = true }
  }, [accountKey, paid, cancelled])

  const dismiss = () => setParams((p) => { const n = new URLSearchParams(p); n.delete('compra'); n.delete('pago'); return n }, { replace: true })
  return { view, dismiss }
}

const BASE = 'flex min-h-14 items-center gap-3 rounded-2xl px-4 py-3 font-sans text-[15px] leading-5'
const ACTION = 'ml-auto inline-flex min-h-11 shrink-0 cursor-pointer items-center rounded font-sans text-sm font-bold uppercase tracking-[1px] text-secondary hover:underline'

export default function ResultStrip({ view, onRetry }: { view: PurchaseView; onRetry: () => void }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => { if (view.kind !== 'none') ref.current?.scrollIntoView?.({ block: 'nearest' }) }, [view.kind])
  if (view.kind === 'none') return null
  if (view.kind === 'confirming') {
    return (
      <div ref={ref} role="status" className={`${BASE} bg-surface-muted text-ink-secondary`}>
        {!view.stalled && <InlineSpinner size={20} className="text-secondary" />}
        <span>{RESULT.confirming}</span>
      </div>
    )
  }
  if (view.kind === 'done') {
    return (
      <div ref={ref} role="status" className={`${BASE} bg-green-soft text-green-d`}>
        <CircleCheck aria-hidden="true" className="h-5 w-5 shrink-0" strokeWidth={2} />
        <span>{RESULT.done(view.credits)}</span>
        <Link to={SALDO_PATH} className={ACTION}>{RESULT.doneAction}</Link>
      </div>
    )
  }
  return (
    <div ref={ref} role="alert" className={`${BASE} bg-red-soft text-ink`}>
      <CreditCard aria-hidden="true" className="h-5 w-5 shrink-0" strokeWidth={2} />
      <span>{RESULT.failed}</span>
      <button type="button" onClick={onRetry} className={`${ACTION}`}>{RESULT.failedAction}</button>
    </div>
  )
}
