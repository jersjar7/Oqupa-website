// PLN-01 — «Plan» while healthy (concept F66 w-plan-ok, F68 w-plan-ending; Web PDF pp. 380, 382), for the admin of an inmobiliaria
// with Oqupa Negocio. The total with IGV and its parts, the places in use / held / free with CAMBIAR (F70–F72), the next
// charge, «Cambiar tarjeta» (Stripe's own page, F73) and «Cancelar el plan» (F67). Behind `negocioBilling`.
//
// EVERY AMOUNT AND DATE IS THE SERVER'S: Negocio's part is `previewSeats` at today's places, la asistente's part and the whole
// total are `previewAsistente` for one person who already has her (asked for nothing new, so it answers «unchanged» with today's
// figures). Nothing is multiplied or added up here. «aprox. S/. …» (PAY-06) sits beside each total.
//
// Left out, with the reason in the verification doc and missing-designs: the card line (Visa ••••) and «Pagos y recibos» with
// Recibo PDF (no server source), «SEGUIR CON NEGOCIO» and «Sigues con Negocio» (no undo call yet), phone width (not drawn).
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { Navigate } from 'react-router-dom'
import { CalendarX, CircleCheck } from 'lucide-react'
import { Button, Spinner } from '@/app/components/ui'
import ErrorLine from '@/app/components/ui/ErrorLine'
import { PageSkeleton } from '@/app/components/ui/EmptyState'
import { useSetPageMeta } from '@/app/components/shell/pageMetaContext'
import { useDocumentMeta } from '@/hooks/useDocumentMeta'
import { useCapabilitySwitchState } from '@/lib/capabilitySwitches'
import { formatApproxSoles, useFxRate } from '@/lib/fxRate'
import { setPrivatePage } from '@/lib/analyticsSuppression'
import { useAccountContext } from '@/app/features/account/accountContext'
import { readTeam } from '@/app/features/inmobiliaria/services/membershipService'
import { listCompanyListings } from '@/app/features/negocio/services/negocioService'
import { readAsistenteHolders } from '@/app/features/negocioAsistente/holders'
import { openCheckoutPage } from '@/app/features/negocioActivar/negocioCheckoutService'
import { usdText } from '@/app/features/negocioActivar/price'
import NotFoundPage from '@/pages/NotFoundPage'
import { previewAsistente } from './asistenteAllocationService'
import { cancelReduction, newSeatRequestId, openStripePage, previewSeats } from './negocioSeatsService'
import { markPortalTrip, recallPlan, rememberPlan } from './planCache'
import { firstNames as firstNamesOf, longDate, placesLine, planRefusal, shortMonthDate } from './planWords'
import SeatsDialog, { type SeatsInfo } from './SeatsDialog'
import CancelPlanDialog from './CancelPlanDialog'

/** The server switch of the Negocio billing screens (the same name as Activar Negocio's). */
const NEGOCIO_BILLING_SWITCH = 'negocioBilling'

interface Model {
  inmName: string
  places: SeatsInfo
  holderNames: string[]
  attending: number
  listings: number | null
  /** The fewest places allowed (the server's). */
  minimum: number
  /** The plan is ending (Stripe cancels at the period end): the server then refuses every change and preview. */
  ending: boolean
  /** The next charge, or the last day when ending; null when no longer known. */
  renewsAt: number | null
  totalCents: number | null
  negocioCents: number | null
  asistenteCents: number | null
  /** The places a waiting reduction leaves, when one waits for the period end. */
  reducingTo: number | null
}

type Load = { state: 'loading' } | { state: 'error'; message: string } | { state: 'go'; to: string } | { state: 'ok'; model: Model }

const READ_ERROR = 'No pudimos leer tu plan. Vuelve a intentarlo.'
const CARD = 'rounded-2xl bg-white p-6 shadow-[0_2px_16px_rgba(0,0,0,0.06)]'
const LINK = 'inline-flex min-h-11 items-center font-sans text-[15px] underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-secondary'

export default function PlanPage() {
  const on = useCapabilitySwitchState(NEGOCIO_BILLING_SWITCH)
  const { ctx, settled } = useAccountContext()
  useDocumentMeta({ title: 'Plan - Oqupa', description: 'Tu plan Oqupa Negocio.', url: 'https://oqupa.com/app/plan' })
  // A private page: never counted in analytics.
  useEffect(() => { setPrivatePage(true); return () => setPrivatePage(false) }, [])

  if (on === 'loading') return null
  if (!on) return <NotFoundPage />
  if (!settled) return <Waiting />
  if (!ctx || ctx.kind !== 'member' || ctx.role !== 'admin') return <Navigate to="/app" replace />
  return <Plan inmId={ctx.inmId} inmName={ctx.inmName} />
}

const Waiting = () => <div className="flex min-h-[40vh] items-center justify-center"><Spinner size="lg" /></div>

async function readModel(inmId: string, fallbackName: string): Promise<Load> {
  const [teamOut, holders, listingsOut] = await Promise.all([
    readTeam(inmId).catch(() => null),
    readAsistenteHolders(inmId),
    listCompanyListings(inmId).catch(() => null),
  ])
  if (!teamOut || !teamOut.ok) return { state: 'error', message: READ_ERROR }
  const { places, members, name } = teamOut.team
  if (places.plan === 'gratis') return { state: 'go', to: '/negocio/activar' }
  if (places.plan !== 'negocio') return { state: 'go', to: '/app' }

  const holding = holders.filter((uid) => members.some((m) => m.uid === uid))
  const holderNames = holding.map((uid) => members.find((m) => m.uid === uid)!.name)
  const listings = listingsOut && listingsOut.ok && !listingsOut.truncated ? listingsOut.listings.length : null
  const next = places.used + places.held + places.free
  const base = {
    inmName: name || fallbackName, places, holderNames, attending: places.used, listings,
    reducingTo: next < places.seats ? next : null,
  }

  const seats = await previewSeats({ inmId, seats: places.seats })
  if (!seats.ok) {
    if (seats.reason !== 'plan_ending') return { state: 'error', message: planRefusal(seats.reason) }
    // Ending: the server answers nothing more, so the date and amounts are what it last said in this browser, if anything.
    const last = recallPlan(inmId)
    return {
      state: 'ok',
      model: {
        ...base, minimum: places.seats, ending: true, reducingTo: null,
        renewsAt: last?.renewsAt ?? null, totalCents: last?.totalCents ?? null, negocioCents: last?.negocioCents ?? null, asistenteCents: last?.asistenteCents ?? null,
      },
    }
  }

  let asistenteCents: number | null = null
  let totalCents = seats.data.monthlyCents
  if (holding.length > 0) {
    const a = await previewAsistente({ inmId, add: [holding[0]!] })
    if (!a.ok) return { state: 'error', message: planRefusal(a.reason) }
    asistenteCents = a.data.asistenteMonthlyCents
    totalCents = a.data.monthlyCents
  }
  if (seats.data.renewsAt) rememberPlan(inmId, { renewsAt: seats.data.renewsAt, totalCents, negocioCents: seats.data.monthlyCents, asistenteCents })
  return {
    state: 'ok',
    model: { ...base, minimum: seats.data.minimum, ending: false, renewsAt: seats.data.renewsAt, totalCents, negocioCents: seats.data.monthlyCents, asistenteCents },
  }
}

function Plan({ inmId, inmName }: { inmId: string; inmName: string }) {
  useSetPageMeta({ title: 'Plan', subtitle: inmName })
  const [load, setLoad] = useState<Load>({ state: 'loading' })
  const alive = useRef(true)
  useEffect(() => { alive.current = true; return () => { alive.current = false } }, [])

  const refresh = useCallback(async () => {
    const out = await readModel(inmId, inmName)
    if (alive.current) setLoad(out)
  }, [inmId, inmName])
  useEffect(() => { void refresh() }, [refresh])

  if (load.state === 'go') return <Navigate to={load.to} replace />
  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      {load.state === 'loading' && <PageSkeleton rows={3} />}
      {load.state === 'error' && (
        <div className="flex max-w-md flex-col items-start gap-3">
          <ErrorLine>{load.message}</ErrorLine>
          <Button variant="outline" onClick={() => { setLoad({ state: 'loading' }); void refresh() }}>Reintentar</Button>
        </div>
      )}
      {load.state === 'ok' && <Body inmId={inmId} model={load.model} refresh={refresh} />}
    </div>
  )
}

function Row({ label, stack = false, children }: { label: string; stack?: boolean; children: ReactNode }) {
  return (
    <div className={`flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 py-[7px] text-[15px] ${stack ? 'max-sm:flex-col max-sm:items-start' : ''}`}>
      <dt className="shrink-0 text-ink-secondary">{label}</dt>
      <dd className={`ml-auto min-w-0 text-right font-medium text-ink ${stack ? 'max-sm:ml-0 max-sm:text-left' : ''}`}>{children}</dd>
    </div>
  )
}

function Body({ inmId, model: m, refresh }: { inmId: string; model: Model; refresh: () => Promise<void> }) {
  const fx = useFxRate()
  const soles = (cents: number) => formatApproxSoles(cents, fx?.usdToPen)
  const [dialog, setDialog] = useState<'seats' | 'cancel' | null>(null)
  const [failure, setFailure] = useState<string | null>(null)
  const [working, setWorking] = useState(false)
  const busy = useRef(false)

  const name = m.holderNames.length > 0 ? 'Negocio y Asistente' : 'Negocio'
  const date = m.renewsAt ? longDate(m.renewsAt) : null

  const openCard = async () => {
    if (busy.current) return
    busy.current = true
    setFailure(null)
    const out = await openStripePage({ inmId, flow: 'card' })
    busy.current = false
    if (out.ok) { markPortalTrip(); openCheckoutPage(out.url); return }
    setFailure(planRefusal(out.reason))
  }

  const undoReduction = async () => {
    if (busy.current) return
    busy.current = true
    setWorking(true)
    setFailure(null)
    const out = await cancelReduction({ inmId, requestId: newSeatRequestId() })
    busy.current = false
    setWorking(false)
    if (!out.ok) { setFailure(planRefusal(out.reason)); return }
    await refresh()
  }

  return (
    <>
      {m.ending && (
        <div role="region" aria-label="Aviso" className="mb-6 flex max-w-[485px] items-center gap-4 rounded-2xl bg-surface-muted px-5 py-4">
          <CalendarX aria-hidden="true" className="h-6 w-6 shrink-0 text-ink-secondary" strokeWidth={1.6} />
          <div className="min-w-0">
            <p className="font-sans text-base font-medium text-ink">{date ? `Tu plan termina el ${date}` : 'Tu plan termina pronto'}</p>
            <p className="font-sans text-sm text-ink-secondary">No te cobraremos más. {date ? 'Hasta ese día todo sigue igual.' : 'Hasta el último día todo sigue igual.'}</p>
          </div>
        </div>
      )}

      <section aria-label="Tu plan" className={`${CARD} max-w-[485px]`}>
        <div className="flex items-start justify-between gap-3">
          <h2 className="font-serif text-[22px] font-normal leading-7 text-ink">{name}</h2>
          <span className={`mt-1 shrink-0 rounded-full px-3 py-1 font-sans text-xs font-medium uppercase tracking-[0.5px] ${m.ending ? 'bg-surface-muted text-ink-secondary' : 'bg-green-soft text-green-d'}`}>
            {m.ending ? (m.renewsAt ? `Termina el ${shortMonthDate(m.renewsAt)}` : 'Termina pronto') : 'Activo'}
          </span>
        </div>

        {m.totalCents !== null && (
          <>
            <p className="mt-2 flex flex-wrap items-baseline gap-x-2">
              <span className="font-serif text-[40px] font-normal leading-[48px] text-ink">{usdText(m.totalCents)}</span>
              <span className="font-sans text-sm text-ink-secondary">al mes{soles(m.totalCents) ? ` · ${soles(m.totalCents)}` : ''}</span>
            </p>
            <p className="mt-1 flex items-center gap-1.5 font-sans text-sm text-green-d">
              <CircleCheck aria-hidden="true" className="h-4 w-4 shrink-0" strokeWidth={1.8} />
              <span>IGV incluido · El RUC va en tu recibo</span>
            </p>
          </>
        )}

        <dl className="mt-5 divide-y-0">
          {m.negocioCents !== null && <Row label={`Negocio · ${m.places.seats} ${m.places.seats === 1 ? 'lugar' : 'lugares'}`}>{usdText(m.negocioCents)}</Row>}
          {m.asistenteCents !== null && m.holderNames.length > 0 && <Row label={`Asistente · ${firstNamesOf(m.holderNames)}`}>{usdText(m.asistenteCents)}</Row>}
          <Row label="Lugares" stack>
            <span>{placesLine(m.places)}</span> ·{' '}
            <button type="button" aria-label="Cambiar lugares" onClick={() => { setFailure(null); setDialog('seats') }} className="-my-3 inline-block py-3 font-medium text-secondary hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-secondary">
              Cambiar
            </button>
          </Row>
          {m.reducingTo !== null && (
            <p className="-mt-1 pb-1 text-right font-sans text-[13px] text-ink-secondary">
              Bajan a {m.reducingTo} {m.reducingTo === 1 ? 'lugar' : 'lugares'}{date ? ` el ${date}` : ' en el próximo cobro'} ·{' '}
              <button type="button" disabled={working} onClick={() => { void undoReduction() }} className="-my-3 inline-block py-3 font-medium text-secondary hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-secondary">Deshacer</button>
            </p>
          )}
          <Row label="Próximo cobro">{m.ending ? `Ninguno${date ? ` · termina el ${date}` : ''}` : date ?? '—'}</Row>
        </dl>

        {failure && <ErrorLine className="mt-3">{failure}</ErrorLine>}

        <div className="mt-4 flex items-center justify-between gap-4 border-t border-border pt-4">
          <button type="button" onClick={() => { void openCard() }} className={`${LINK} text-secondary`}>Cambiar tarjeta</button>
          {!m.ending && m.renewsAt && (
            <button type="button" onClick={() => { setFailure(null); setDialog('cancel') }} className={`${LINK} text-ink-secondary`}>Cancelar el plan</button>
          )}
        </div>
      </section>

      {dialog === 'seats' && (
        <SeatsDialog
          inmId={inmId}
          places={m.places}
          minimum={m.minimum}
          holderNames={m.holderNames}
          asistenteCents={m.asistenteCents}
          onClose={() => setDialog(null)}
          onChanged={() => { setDialog(null); void refresh() }}
        />
      )}
      {dialog === 'cancel' && m.renewsAt && (
        <CancelPlanDialog
          inmId={inmId}
          inmName={m.inmName}
          endsAt={m.renewsAt}
          attending={m.attending}
          holderNames={m.holderNames}
          listings={m.listings}
          onClose={() => setDialog(null)}
        />
      )}
    </>
  )
}

