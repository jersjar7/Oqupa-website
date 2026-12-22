// DISC-36 — Pagos in US$ (concept C6 w-x-payments, C7 w-x-refund, L103 m-w-payments), at /ajustes/pagos inside Ajustes.
// Each payment in its own currency: a US$ row has «aprox. S/. …» under it (DEC-4, display only), an older soles row stays in soles.
// Pedir reembolso lives only here (ADR-049) and only where the server would accept it; the server still enforces the 24/48 hours
// and its refusal is shown in our Spanish. Behind `destacarCheckout` (PaymentsReturn sends /app/payments here when it is on).
//
// «Recibo» (C6) / «Recibo PDF» (L103) asks the server's getPaymentReceipt for the buyer's own Stripe invoice or receipt (DISC-36b).
// Left out, not drawn from data the server keeps: the card's brand and last four digits (only the method is stored).
import { useState, useSyncExternalStore } from 'react'
import { Link, Navigate, useLocation } from 'react-router-dom'
import { Receipt } from 'lucide-react'
import { toast } from 'sonner'
import { useQueries } from '@tanstack/react-query'
import { useAuthStore } from '@/stores/authStore'
import { useUserBoostPayments, useRefundBoostPayment } from '@/hooks/useBoost'
import { Spinner } from '@/app/components/ui'
import Modal from '@/app/components/ui/Modal'
import Button from '@/app/components/ui/Button'
import DialogActions from '@/app/components/ui/DialogActions'
import ErrorLine from '@/app/components/ui/ErrorLine'
import { usePhoneWidth } from '@/app/components/shell/phoneShell'
import { useWebAccountState } from '@/app/features/entrar/webAccount'
import AjustesShell from '@/app/features/ajustes/AjustesShell'
import { nounWord } from '@/app/features/destacar/destacarWords'
import { firestoreService } from '@/services/firestoreService'
import { PROPERTY_TYPE_LABELS } from '@/types/enums'
import { formatApproxSoles, useFxRate } from '@/lib/fxRate'
import { AnalyticsLogger } from '@/lib/analytics'
import type { Payment } from '@/types/boost'
import { isRefundEligible } from '../lib/paymentDisplay'
import { hasReceipt } from '../lib/paymentReceipt'
import ReceiptLink from '../components/ReceiptLink'
import {
  PAGOS_WORDS as W, REFUND_REASONS, amountText, approxLine, conceptTitle, deadlineLine, isUsd, methodLabel, methodTo,
  pagoStatus, phoneDate, refusalMessage, shortDate, shownInPagos, type RefundReason,
} from '../lib/pagosView'

export const PAGOS_PATH = '/ajustes/pagos'

// Beside Ajustes' menu a six-column table needs a wide screen; below this the rows are the phone's cards (no tablet design, only nothing broken).
const NARROW = '(max-width: 1023.98px)'
const narrowNow = () => { try { return window.matchMedia(NARROW).matches } catch { return false } }
function subscribeNarrow(cb: () => void) {
  try { const m = window.matchMedia(NARROW); m.addEventListener('change', cb); return () => m.removeEventListener('change', cb) } catch { return () => {} }
}
const useNarrow = () => useSyncExternalStore(subscribeNarrow, narrowNow, () => false)

interface Listed { name: string; noun: string }

/** «Casa en Castilla» for each property a payment was for; nothing while it loads or when the property is gone. */
function useListed(payments: Payment[]): Record<string, Listed | undefined> {
  const ids = [...new Set(payments.map((p) => p.listingId).filter(Boolean))]
  const results = useQueries({
    queries: ids.map((id) => ({
      queryKey: ['payments', 'listingName', id],
      queryFn: () => firestoreService.getListingWithProperty(id),
      staleTime: 5 * 60 * 1000,
      retry: 1,
    })),
  })
  const out: Record<string, Listed | undefined> = {}
  ids.forEach((id, i) => {
    const data = results[i]?.data
    if (!data) return
    const type = data.property.propertyType
    const label = PROPERTY_TYPE_LABELS[type] ?? 'Propiedad'
    const place = data.property.location?.distrito
    out[id] = { name: place ? `${label} en ${place}` : label, noun: nounWord(type) }
  })
  return out
}

export default function PagosPage() {
  const web = useWebAccountState()
  const { firebaseUser, user, isInitialized, isLoading: authLoading } = useAuthStore()
  const location = useLocation()
  const phone = usePhoneWidth()
  const narrow = useNarrow()

  if (web === false) return <Navigate to="/app/profile" replace />
  if (web === 'loading' || !isInitialized || authLoading) {
    return <div className="flex min-h-[50vh] items-center justify-center"><Spinner size="lg" /></div>
  }
  if (!firebaseUser) return <Navigate to="/app/login" state={{ from: location }} replace />
  if (!user) return <Navigate to="/app/verify" replace />

  const body = <PagosBody uid={firebaseUser.uid} phone={phone} cards={phone || narrow} />
  if (phone) return <div className="mx-auto w-full max-w-[640px] px-4 pb-16 pt-24">{body}</div>
  return <AjustesShell activeTo="/app/payments">{body}</AjustesShell>
}

function PagosBody({ uid, phone, cards }: { uid: string; phone: boolean; cards: boolean }) {
  const { data, isLoading, error, refetch } = useUserBoostPayments(uid)
  const payments = (data ?? []).filter(shownInPagos)
  const listed = useListed(payments)
  const rate = useFxRate()?.usdToPen
  const [asking, setAsking] = useState<Payment | null>(null)

  let content
  if (isLoading) {
    content = <div className="flex justify-center py-12"><Spinner size="lg" /></div>
  } else if (error) {
    content = (
      <div className="py-12 text-center">
        <p className="text-error-strong">No pudimos cargar tus pagos. Revisa tu internet y vuelve a intentarlo.</p>
        <Button variant="outline" size="sm" className="mt-3" onClick={() => void refetch()}>Reintentar</Button>
      </div>
    )
  } else if (payments.length === 0) {
    content = (
      <div className="rounded-2xl bg-white px-6 py-14 text-center shadow-card">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-surface-muted"><Receipt className="h-8 w-8 text-text-tertiary" /></div>
        <h2 className="mt-4 font-sans text-lg font-medium text-text-primary">Sin pagos</h2>
        <p className="mt-1 text-sm text-text-secondary">Aún no has realizado pagos para destacar publicaciones</p>
        <Link to="/app/listings" className="mt-4 inline-flex min-h-11 items-center rounded-full bg-primary px-6 text-sm font-bold uppercase tracking-[1px] text-white hover:bg-primary-hover">Ir a Mis propiedades</Link>
      </div>
    )
  } else if (cards) {
    content = (
      <>
        <ul className="divide-y divide-border rounded-2xl bg-white shadow-card">
          {payments.map((p) => <PhoneRow key={p.id} p={p} listed={listed[p.listingId]} rate={rate} onAsk={() => setAsking(p)} />)}
        </ul>
        {phone && payments.some(isUsd) && <p className="mt-4 font-sans text-xs leading-5 text-ink-secondary">{W.note}</p>}
      </>
    )
  } else {
    content = (
      <div className="overflow-x-auto rounded-2xl bg-white shadow-card">
        <table className="w-full min-w-[640px] border-collapse text-left font-sans">
          <thead>
            <tr className="text-[11px] font-medium uppercase tracking-[1px] text-ink-secondary">
              <th scope="col" className="px-5 pb-2 pt-4 font-medium">Fecha</th>
              <th scope="col" className="px-2 pb-2 pt-4 font-medium">Concepto</th>
              <th scope="col" className="px-2 pb-2 pt-4 font-medium">Pago</th>
              <th scope="col" className="px-2 pb-2 pt-4 font-medium">Monto</th>
              <th scope="col" className="px-2 pb-2 pt-4 font-medium">Estado</th>
              <th scope="col" className="px-5 pb-2 pt-4"><span className="sr-only">Acciones</span></th>
            </tr>
          </thead>
          <tbody>
            {payments.map((p) => <TableRow key={p.id} p={p} listed={listed[p.listingId]} rate={rate} onAsk={() => setAsking(p)} />)}
          </tbody>
        </table>
      </div>
    )
  }

  return (
    <>
      {phone && (
        <header className="mb-4">
          <h1 className="font-serif text-[28px] font-normal leading-tight text-text-primary">{W.title}</h1>
          <p className="mt-1 font-sans text-sm text-ink-secondary">{W.sub}</p>
        </header>
      )}
      {content}
      {asking && <PedirReembolso payment={asking} listed={listed[asking.listingId]} rate={rate} onClose={() => setAsking(null)} />}
    </>
  )
}

const LINK = 'inline-flex min-h-11 items-center whitespace-nowrap font-sans text-[13px] font-medium text-secondary hover:text-secondary-hover focus:outline-none focus-visible:underline'

const toneClass = (tone: ReturnType<typeof pagoStatus>['tone']) => (tone === 'success' ? 'text-secondary' : tone === 'danger' ? 'text-error-strong' : 'text-ink')

function concept(p: Payment, listed?: Listed) {
  return listed ? `${conceptTitle(p)} · ${listed.name}` : conceptTitle(p)
}

interface RowProps { p: Payment; listed?: Listed; rate?: number | null; onAsk: () => void }

function Amount({ p, rate }: { p: Payment; rate?: number | null }) {
  const approx = approxLine(p, rate)
  return (
    <>
      <span className="block font-sans text-[13px] font-medium text-ink">{amountText(p)}</span>
      {approx && <span className="block font-sans text-xs text-ink-secondary">{approx}</span>}
    </>
  )
}

function Status({ p }: { p: Payment }) {
  const s = pagoStatus(p)
  return (
    <>
      <span className={`font-sans text-[13px] ${toneClass(s.tone)}`}>{s.label}</span>
      {s.detail && <span className="block font-sans text-xs text-ink-secondary">{s.detail}</span>}
    </>
  )
}

function TableRow({ p, listed, rate, onAsk }: RowProps) {
  return (
    <tr className="border-t border-border align-top">
      <td className="whitespace-nowrap px-5 py-3.5 font-sans text-[13px] text-ink">{shortDate(p.completedAt ?? p.createdAt)}</td>
      <td className="px-2 py-3.5 font-sans text-[13px] text-ink">{concept(p, listed)}</td>
      <td className="whitespace-nowrap px-2 py-3.5 font-sans text-[13px] text-ink-secondary">{methodLabel(p.method)}</td>
      <td className="whitespace-nowrap px-2 py-3.5"><Amount p={p} rate={rate} /></td>
      <td className="px-2 py-3.5"><Status p={p} /></td>
      <td className="px-5 py-1.5 text-right">
        <span className="inline-flex items-center gap-4">
          {hasReceipt(p) && <ReceiptLink paymentId={p.id} label="Recibo" className={LINK} />}
          {isRefundEligible(p) && <button type="button" onClick={onAsk} className={LINK}>Pedir reembolso</button>}
        </span>
      </td>
    </tr>
  )
}

function PhoneRow({ p, listed, rate, onAsk }: RowProps) {
  const line = deadlineLine(p)
  const eligible = isRefundEligible(p)
  return (
    <li className="px-4 py-4">
      <div className="flex items-start justify-between gap-3">
        <p className="font-sans text-[15px] font-medium text-ink">{conceptTitle(p)}</p>
        <p className="shrink-0 text-right"><Amount p={p} rate={rate} /></p>
      </div>
      <p className="mt-0.5 font-sans text-xs text-ink-secondary">
        {[listed?.name, phoneDate(p.completedAt ?? p.createdAt), methodLabel(p.method)].filter(Boolean).join(' · ')}
      </p>
      <p className="mt-1"><Status p={p} /></p>
      {(hasReceipt(p) || eligible) && (
        <div className="mt-1 flex flex-wrap items-center gap-x-5">
          {hasReceipt(p) && <ReceiptLink paymentId={p.id} label="Recibo PDF" className={LINK} />}
          {eligible && <button type="button" onClick={onAsk} className={LINK}>Pedir reembolso</button>}
        </div>
      )}
      {eligible && line && <p className="font-sans text-xs text-ink-secondary">{line}</p>}
    </li>
  )
}

function PedirReembolso({ payment, listed, rate, onClose }: { payment: Payment; listed?: Listed; rate?: number | null; onClose: () => void }) {
  const refund = useRefundBoostPayment()
  const [reason, setReason] = useState<RefundReason>('sin_querer')
  const [problem, setProblem] = useState<string | null>(null)
  const approx = isUsd(payment) ? formatApproxSoles(Math.round(payment.amount * 100), rate) : null
  const tier = String(payment.boostTier)

  async function ask() {
    if (refund.isPending) return
    setProblem(null)
    void AnalyticsLogger.boostRefund('requested', tier, undefined, reason)
    try {
      await refund.mutateAsync(payment.id)
      void AnalyticsLogger.boostRefund('succeeded', tier, undefined, reason)
      toast.success(W.success)
      onClose()
    } catch (err) {
      void AnalyticsLogger.boostRefund('failed', tier, String((err as { code?: string } | null)?.code ?? 'unknown'), reason)
      setProblem(refusalMessage(err, payment))
    }
  }

  return (
    <Modal isOpen onClose={onClose} title={W.ask} placement="sheet" grabber>
      <p className="font-sans text-xs text-ink-secondary">{concept(payment, listed)}</p>
      <p className="mt-3 font-sans text-[13px] leading-5 text-ink">
        {`Te devolvemos ${amountText(payment)}${approx ? ` (${approx})` : ''} a ${methodTo(payment.method)} y tu ${listed?.noun ?? 'propiedad'} deja de estar destacada.`}
      </p>
      <fieldset className="mt-4">
        <legend className="font-sans text-[11px] font-medium uppercase tracking-[1px] text-ink-secondary">{W.why}</legend>
        <div className="mt-1 divide-y divide-border">
          {REFUND_REASONS.map((r) => (
            <label key={r.value} className="flex min-h-12 cursor-pointer items-center gap-3 font-sans text-[13px] text-ink">
              <input type="radio" name="motivo" value={r.value} checked={reason === r.value} onChange={() => setReason(r.value)} className="peer sr-only" />
              <span aria-hidden="true" className="flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full border-[1.5px] border-ink-tertiary peer-checked:border-secondary peer-checked:bg-secondary peer-focus-visible:ring-2 peer-focus-visible:ring-secondary peer-focus-visible:ring-offset-2">
                <span className={`h-1.5 w-1.5 rounded-full bg-white ${reason === r.value ? '' : 'hidden'}`} />
              </span>
              {r.title}
            </label>
          ))}
        </div>
      </fieldset>
      {problem && <ErrorLine className="mt-3">{problem}</ErrorLine>}
      <DialogActions>
        <Button variant="ghost" type="button" onClick={onClose}>{W.cancel}</Button>
        <Button variant="main" type="button" isLoading={refund.isPending} onClick={() => void ask()}>{W.askButton}</Button>
      </DialogActions>
    </Modal>
  )
}
