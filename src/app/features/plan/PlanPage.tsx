// PLN-01 — «Plan» while healthy (concept F66 w-plan-ok, F68 w-plan-ending; Web PDF pp. 380, 382), for the admin of an inmobiliaria
// with Oqupa Negocio. The total with IGV and its parts, the places in use / held / free with CAMBIAR (F70–F72), the next
// charge, «Cambiar tarjeta» (Stripe's own page, F73) and «Cancelar el plan» (F67). Behind `negocioBilling`.
//
// EVERY AMOUNT AND DATE IS THE SERVER'S: Negocio's part is `previewSeats` at today's places, la asistente's part and the whole
// total are `previewAsistente` for one person who already has her (asked for nothing new, so it answers «unchanged» with today's
// figures). Nothing is multiplied or added up here. «aprox. S/. …» (PAY-06) sits beside each total.
//
// PLN-01b: the card line (Visa •••• 4242), «Pagos y recibos» with Recibo PDF, the ending date and amounts, and SEGUIR CON NEGOCIO
// («Sigues con Negocio. Se renueva el …») come from the server's `plan` and `keepPlan` actions (planFactsService.ts). Nothing is kept
// in this browser any more. Left out (missing-designs): the phone width (not drawn).
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, Navigate, useLocation } from 'react-router-dom'
import { CalendarX, CircleCheck, CreditCard } from 'lucide-react'
import { toast } from 'sonner'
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
import { BASE_CENTS, EXTRA_CENTS, usdText } from '@/app/features/negocioActivar/price'
import { readEndingHolders } from '@/app/features/negocioAsistente/allocations'
import { shortDate } from '@/app/features/negocioAsistente/dates'
import { asistenteRefusal } from '@/app/features/negocioAsistente/messages'
import { ASISTENTE_BILLING_SWITCH, LIST_UNIT_CENTS } from '@/app/features/negocioAsistente/switches'
import { readTeam as readAsistenteTeam, type Team as AsistenteTeam } from '@/app/features/asistenteTeam/teamService'
import { useAuthStore } from '@/stores/authStore'
import NotFoundPage from '@/pages/NotFoundPage'
import { newAsistenteRequestId, previewAsistente, setAsistente } from './asistenteAllocationService'
import { cancelReduction, newSeatRequestId, openStripePage, previewSeats } from './negocioSeatsService'
import { markPortalTrip } from './planCache'
import { keepPlan, readPlanFacts, type PlanCard, type PlanInvoice, type RejectedCharge } from './planFactsService'
import { cardLine, firstNames as firstNamesOf, longDate, periodRange, placesLine, planRefusal, shortMonthDate } from './planWords'
import SeatsDialog, { type SeatsInfo } from './SeatsDialog'
import CancelPlanDialog from './CancelPlanDialog'
import AddAsistenteCard from './asistente/AddAsistenteCard'
import TeamAsistenteCard, { cardKind } from './asistente/TeamAsistenteCard'
import RemoveAsistenteDialog from './asistente/RemoveAsistenteDialog'

/** The server switch of the Negocio billing screens (the same name as Activar Negocio's). */
const NEGOCIO_BILLING_SWITCH = 'negocioBilling'

/** ASI-18: where la asistente stands on this plan — none yet, active, or ending (removed; she answers until the period paid ends). */
interface AsistenteModel {
  phase: 'none' | 'active' | 'ending'
  activeUids: string[]
  endingUids: string[]
  /** When the removal takes effect (ms), while ending. */
  endsAt: number | null
  /** «Agrega la asistente»: asesores who would get her, her monthly price for them all (null when the preview failed) and one asesor's. */
  addCount: number
  addCents: number | null
  unitCents: number
  /** While ending: the whole plan a month if she were kept, and her part of it (the server's own preview of putting her back). */
  keepTotalCents: number | null
  keepAsistenteCents: number | null
  /** The team's own numbers (Asistente · el equipo); null when they cannot be read. */
  team: AsistenteTeam | null
  /** The admin attends buyers herself: she can set up her own. */
  attends: boolean
}

const NO_ASISTENTE: AsistenteModel = {
  phase: 'none', activeUids: [], endingUids: [], endsAt: null, addCount: 0, addCents: null, unitCents: LIST_UNIT_CENTS,
  keepTotalCents: null, keepAsistenteCents: null, team: null, attends: false,
}

interface Model {
  asistente: AsistenteModel
  /** The `asistenteBilling` switch: the add / remove / keep controls are drawn only while la asistente is on sale. */
  asistenteOn: boolean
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
  /** The card on file (brand, last four); null when none or unknown. */
  card: PlanCard | null
  /** SEGUIR CON NEGOCIO is offered only when the admin ended the plan herself (the server says). */
  keepable: boolean
  /** The plan's payments; null when they could not be read. */
  invoices: PlanInvoice[] | null
  /** NEG-32 (H1): the last charge was rejected and Stripe is retrying — every change is refused until it goes through. */
  pastDue: boolean
  /** When Stripe tries the card again; null when none is scheduled. */
  retryAt: number | null
  /** ASI-19 (J51): the day the 14 days of retries end — la asistente answers until then; null when unknown. */
  graceUntil: number | null
  /** The rejected charge, listed in «Pagos y recibos» without a receipt. */
  rejected: RejectedCharge | null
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

async function readModel(inmId: string, fallbackName: string, asistenteOn: boolean, myUid: string | null): Promise<Load> {
  const [teamOut, holders, listingsOut, factsOut] = await Promise.all([
    readTeam(inmId).catch(() => null),
    readAsistenteHolders(inmId),
    listCompanyListings(inmId).catch(() => null),
    readPlanFacts({ inmId }),
  ])
  const facts = factsOut.ok ? factsOut.data : null
  if (!teamOut || !teamOut.ok) return { state: 'error', message: READ_ERROR }
  const { places, members, name } = teamOut.team
  // Gratis buys Negocio; NEG-32: a plan that ended is renewed on the same page (H5 «Renueva tu plan»).
  if (places.plan === 'gratis' || places.plan === 'paused') return { state: 'go', to: '/negocio/activar' }
  if (places.plan !== 'negocio') return { state: 'go', to: '/app' }

  const holding = holders.filter((uid) => members.some((m) => m.uid === uid))
  const holderNames = holding.map((uid) => members.find((m) => m.uid === uid)!.name)
  const listings = listingsOut && listingsOut.ok && !listingsOut.truncated ? listingsOut.listings.length : null
  const next = places.used + places.held + places.free
  const base = {
    inmName: name || fallbackName, places, holderNames, attending: places.used, listings,
    reducingTo: next < places.seats ? next : null,
    card: facts?.card ?? null,
    keepable: facts?.keepable ?? true,
    invoices: facts?.invoices ?? null,
    pastDue: false, retryAt: null as number | null, graceUntil: null as number | null, rejected: null as RejectedCharge | null,
    asistenteOn,
    asistente: { ...NO_ASISTENTE, phase: holding.length > 0 ? ('active' as const) : ('none' as const), activeUids: holding },
  }

  // NEG-32 (H1): while a payment is pending every preview is refused, so the page is the server's own `plan` read.
  if (facts?.state === 'past_due') {
    // ASI-19 (J51): while the retries run la asistente keeps answering, so her card stays beside the plan.
    const asistente: AsistenteModel = { ...base.asistente }
    if (holding.length > 0) asistente.team = await readAsistenteTeam(inmId).then((t) => (t.ok ? t.value : null)).catch(() => null)
    return {
      state: 'ok',
      model: {
        ...base, asistente, minimum: places.seats, ending: facts.ending, reducingTo: null,
        renewsAt: facts.ending ? (facts.endsAt ?? facts.renewsAt) : facts.renewsAt,
        totalCents: facts.totalCents, negocioCents: facts.negocioCents, asistenteCents: facts.asistenteCents,
        pastDue: true, retryAt: facts.retryAt, graceUntil: facts.graceUntil, rejected: facts.rejected,
      },
    }
  }

  const seats = await previewSeats({ inmId, seats: places.seats })
  if (!seats.ok) {
    if (seats.reason !== 'plan_ending') return { state: 'error', message: planRefusal(seats.reason) }
    // Ending: every preview is refused, so the date and the amounts are the server's own `plan` read (nothing remembered here).
    return {
      state: 'ok',
      model: {
        ...base, minimum: places.seats, ending: true, reducingTo: null,
        renewsAt: facts ? (facts.endsAt ?? facts.renewsAt) : null,
        totalCents: facts?.totalCents ?? null, negocioCents: facts?.negocioCents ?? null, asistenteCents: facts?.asistenteCents ?? null,
      },
    }
  }

  let asistenteCents: number | null = null
  let totalCents = seats.data.monthlyCents
  const asistente: AsistenteModel = { ...NO_ASISTENTE, activeUids: holding, attends: members.some((m) => m.uid === myUid && m.attends) }
  if (holding.length > 0) {
    const a = await previewAsistente({ inmId, add: [holding[0]!] })
    if (!a.ok) return { state: 'error', message: planRefusal(a.reason) }
    asistenteCents = a.data.asistenteMonthlyCents
    totalCents = a.data.monthlyCents
    asistente.phase = 'active'
  } else if (asistenteOn) {
    const ending = (await readEndingHolders(inmId)).filter((e) => members.some((m) => m.uid === e.uid))
    if (ending.length > 0) {
      // Putting her back is free and the server prices it: that is the plan as she is paid for until the end date.
      const a = await previewAsistente({ inmId, add: ending.map((e) => e.uid) })
      asistente.phase = 'ending'
      asistente.endingUids = ending.map((e) => e.uid)
      asistente.endsAt = Math.max(...ending.map((e) => e.endsAt))
      if (a.ok) { asistente.keepTotalCents = a.data.monthlyCents; asistente.keepAsistenteCents = a.data.asistenteMonthlyCents }
    } else {
      const who = members.filter((m) => m.attends)
      asistente.addCount = who.length
      if (who.length > 0) {
        const a = await previewAsistente({ inmId, add: who.map((m) => m.uid) })
        if (a.ok) { asistente.addCents = a.data.asistenteMonthlyCents; asistente.unitCents = a.data.unitCents }
      }
    }
  }
  if (asistente.phase !== 'none') asistente.team = await readAsistenteTeam(inmId).then((t) => (t.ok ? t.value : null)).catch(() => null)
  return {
    state: 'ok',
    model: { ...base, minimum: seats.data.minimum, ending: false, renewsAt: seats.data.renewsAt, totalCents, negocioCents: seats.data.monthlyCents, asistenteCents, asistente },
  }
}

function Plan({ inmId, inmName }: { inmId: string; inmName: string }) {
  useSetPageMeta({ title: 'Plan', subtitle: inmName })
  const [load, setLoad] = useState<Load>({ state: 'loading' })
  const alive = useRef(true)
  useEffect(() => { alive.current = true; return () => { alive.current = false } }, [])
  const asistenteSwitch = useCapabilitySwitchState(ASISTENTE_BILLING_SWITCH)
  const asistenteOn = asistenteSwitch === true
  const myUid = useAuthStore((s) => s.firebaseUser?.uid ?? null)

  const refresh = useCallback(async () => {
    if (asistenteSwitch === 'loading') return
    const out = await readModel(inmId, inmName, asistenteOn, myUid)
    if (alive.current) setLoad(out)
  }, [inmId, inmName, asistenteOn, asistenteSwitch, myUid])
  useEffect(() => { void refresh() }, [refresh])

  // J45: back from «Agregar la asistente», the page says it is done (once).
  const where = useLocation()
  const announced = useRef(false)
  useEffect(() => {
    if (announced.current || !(where.state as { asistenteAdded?: boolean } | null)?.asistenteAdded) return
    announced.current = true
    toast.success('Listo. Tu equipo ya tiene la asistente.')
  }, [where.state])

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
  const [dialog, setDialog] = useState<'seats' | 'cancel' | 'remove' | null>(null)
  const [failure, setFailure] = useState<string | null>(null)
  const [working, setWorking] = useState(false)
  const [keepFailure, setKeepFailure] = useState<string | null>(null)
  const busy = useRef(false)

  const as = m.asistente
  const hasAsistente = as.phase !== 'none'
  // J45: «Negocio con asistente»; the payment-pending page keeps its drawn «Negocio y Asistente» (L72).
  const name = hasAsistente || m.holderNames.length > 0 ? (m.pastDue ? 'Negocio y Asistente' : 'Negocio con asistente') : 'Negocio'
  const asistenteEnding = as.phase === 'ending' && !m.ending && !m.pastDue
  const asistenteEnd = as.endsAt ? shortDate(as.endsAt) : null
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

  // SEGUIR CON NEGOCIO (F68 → F69): one request per click; the page is read again, then «Sigues con Negocio. Se renueva el …».
  const keepGoing = async () => {
    if (busy.current) return
    busy.current = true
    setWorking(true)
    setKeepFailure(null)
    const out = await keepPlan({ inmId, requestId: newSeatRequestId() })
    if (!out.ok) {
      busy.current = false
      setWorking(false)
      setKeepFailure(planRefusal(out.reason))
      return
    }
    await refresh()
    busy.current = false
    setWorking(false)
    if (out.data.status === 'kept') {
      const when = out.data.renewsAt ? longDate(out.data.renewsAt) : null
      toast.success(when ? `Sigues con Negocio. Se renueva el ${when}.` : 'Sigues con Negocio.')
    }
  }

  // J47: SEGUIR CON LA ASISTENTE puts her back — free, her end was waiting (the unit is paid for this period).
  const keepAsistente = async () => {
    if (busy.current) return
    busy.current = true
    setWorking(true)
    setKeepFailure(null)
    const out = await setAsistente({ inmId, add: as.endingUids, requestId: newAsistenteRequestId() })
    busy.current = false
    if (!out.ok) { setWorking(false); setKeepFailure(asistenteRefusal(out.reason)); return }
    await refresh()
    setWorking(false)
    toast.success('Listo. La asistente sigue en tu equipo.')
  }

  const asistenteCard = !m.ending && (!m.pastDue || as.phase === 'active') && (
    as.phase === 'none'
      ? (m.asistenteOn && as.addCount > 0 ? <AddAsistenteCard count={as.addCount} monthlyCents={as.addCents} unitCents={as.unitCents} soles={soles} /> : null)
      : <TeamAsistenteCard team={as.team} kind={cardKind(as.team)} attends={as.attends} ending={as.phase === 'ending'} />
  )

  return (
    <>
      {asistenteEnding && (
        <div role="region" aria-label="Aviso" className="mb-6 max-w-[1100px] rounded-2xl bg-surface-muted px-5 py-4" data-testid="asistente-ending-banner">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
            <CalendarX aria-hidden="true" className="h-6 w-6 shrink-0 text-ink-secondary" strokeWidth={1.6} />
            <div className="min-w-0 flex-1 basis-60">
              <p className="font-sans text-base font-medium text-ink">{asistenteEnd ? `La asistente termina el ${asistenteEnd}` : 'La asistente termina pronto'}</p>
              <p className="font-sans text-sm text-ink-secondary">Hasta ese día las asistentes siguen respondiendo.</p>
            </div>
            <Button variant="outline" size="sm" className="max-sm:w-full" isLoading={working} onClick={() => { void keepAsistente() }}>Seguir con la asistente</Button>
          </div>
          {keepFailure && <ErrorLine className="mt-3">{keepFailure}</ErrorLine>}
        </div>
      )}
      {m.pastDue && (
        <div role="region" aria-label="Aviso" className="mb-6 max-w-[1100px] rounded-2xl bg-surface-muted px-5 py-4" data-testid="past-due-banner">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
            <CreditCard aria-hidden="true" className="h-6 w-6 shrink-0 text-ink-secondary" strokeWidth={1.6} />
            <div className="min-w-0 flex-1 basis-60">
              <p className="font-sans text-base font-medium text-ink">No pudimos cobrar tu plan</p>
              <p className="font-sans text-sm text-ink-secondary">
                {as.phase === 'active' && typeof m.graceUntil === 'number'
                  ? `Actualiza tu tarjeta antes del ${shortDate(m.graceUntil)} para que las asistentes sigan respondiendo.`
                  : 'Actualiza tu tarjeta para seguir usando las herramientas de tu equipo.'}
              </p>
            </div>
            <Button variant="main" size="sm" className="max-sm:w-full" onClick={() => { void openCard() }}>Cambiar tarjeta</Button>
          </div>
          {failure && <ErrorLine className="mt-3">{failure}</ErrorLine>}
        </div>
      )}
      {m.ending && !m.pastDue && (
        <div role="region" aria-label="Aviso" className="mb-6 max-w-[1100px] rounded-2xl bg-surface-muted px-5 py-4">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
            <CalendarX aria-hidden="true" className="h-6 w-6 shrink-0 text-ink-secondary" strokeWidth={1.6} />
            <div className="min-w-0 flex-1 basis-60">
              <p className="font-sans text-base font-medium text-ink">{date ? `Tu plan termina el ${date}` : 'Tu plan termina pronto'}</p>
              <p className="font-sans text-sm text-ink-secondary">No te cobraremos más. {date ? 'Hasta ese día todo sigue igual.' : 'Hasta el último día todo sigue igual.'}</p>
            </div>
            {m.keepable && <Button variant="main" size="sm" className="max-sm:w-full" isLoading={working} onClick={() => { void keepGoing() }}>Seguir con Negocio</Button>}
          </div>
          {keepFailure && <ErrorLine className="mt-3">{keepFailure}</ErrorLine>}
        </div>
      )}

      <div className="grid max-w-[1100px] items-start gap-6 lg:grid-cols-[485px_minmax(0,1fr)]">
      <section aria-label="Tu plan" className={`${CARD} w-full max-w-[485px]`}>
        <div className="flex items-start justify-between gap-3">
          <h2 className="font-serif text-[22px] font-normal leading-7 text-ink">{name}</h2>
          <span className={`mt-1 shrink-0 rounded-full px-3 py-1 font-sans text-xs font-medium uppercase tracking-[0.5px] ${m.pastDue ? 'bg-surface-muted text-ink' : m.ending || asistenteEnding ? 'bg-surface-muted text-ink-secondary' : 'bg-green-soft text-green-d'}`}>
            {m.pastDue ? 'Pago pendiente' : m.ending ? (m.renewsAt ? `Termina el ${shortMonthDate(m.renewsAt)}` : 'Termina pronto') : asistenteEnding ? (asistenteEnd ? `Hasta el ${asistenteEnd}` : 'Termina pronto') : 'Activo'}
          </span>
        </div>

        {m.totalCents !== null && (() => {
          const shown = asistenteEnding && as.keepTotalCents !== null ? as.keepTotalCents : m.totalCents
          return (
            <>
              <p className="mt-2 flex flex-wrap items-baseline gap-x-2">
                <span className="font-serif text-[40px] font-normal leading-[48px] text-ink">{usdText(shown)}</span>
                <span className="font-sans text-sm text-ink-secondary">al mes{soles(shown) ? ` · ${soles(shown)}` : ''}</span>
              </p>
              {/* J45 / J47: what the total is made of; J43: what Negocio costs per asesor, with soles. */}
              {m.negocioCents !== null && (as.phase === 'active' && m.asistenteCents !== null
                ? <p data-testid="total-parts" className="font-sans text-xs text-ink-secondary">Negocio {usdText(m.negocioCents)} + Asistente {usdText(m.asistenteCents)}</p>
                : asistenteEnding && as.keepAsistenteCents !== null
                  ? <p data-testid="total-parts" className="font-sans text-xs text-ink-secondary">Negocio {usdText(m.negocioCents)} + Asistente {usdText(as.keepAsistenteCents)}</p>
                  : !m.ending && !m.pastDue && (
                    <p data-testid="unit-prices" className="font-sans text-xs text-ink-secondary">
                      {usdText(BASE_CENTS)}{soles(BASE_CENTS) ? ` (${soles(BASE_CENTS)})` : ''} el primer asesor y {usdText(EXTRA_CENTS)}{soles(EXTRA_CENTS) ? ` (${soles(EXTRA_CENTS)})` : ''} cada asesor adicional
                    </p>))}
              <p className="mt-1 flex items-center gap-1.5 font-sans text-sm text-green-d">
                <CircleCheck aria-hidden="true" className="h-4 w-4 shrink-0" strokeWidth={1.8} />
                <span>IGV incluido · El RUC va en tu recibo</span>
              </p>
            </>
          )
        })()}

        <dl className="mt-5 divide-y-0">
          {m.negocioCents !== null && <Row label={`Negocio · ${m.places.seats} ${m.places.seats === 1 ? 'lugar' : 'lugares'}`}>{usdText(m.negocioCents)}{soles(m.negocioCents) && <span className="block text-xs font-normal text-ink-secondary">{soles(m.negocioCents)}</span>}</Row>}
          {m.asistenteCents !== null && m.holderNames.length > 0 && <Row label={`Asistente · ${firstNamesOf(m.holderNames)}`}>{usdText(m.asistenteCents)}{soles(m.asistenteCents) && <span className="block text-xs font-normal text-ink-secondary">{soles(m.asistenteCents)}</span>}</Row>}
          <Row label="Lugares" stack>
            <span>{placesLine(m.places)}</span> ·{' '}
            {m.pastDue ? <Link to="/app/inmobiliaria/equipo" className="font-medium text-secondary hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-secondary">Cambiar en Equipo</Link> : <button type="button" aria-label="Cambiar lugares" onClick={() => { setFailure(null); setDialog('seats') }} className="-my-3 inline-block py-3 font-medium text-secondary hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-secondary">
              Cambiar
            </button>}
          </Row>
          {m.reducingTo !== null && (
            <p className="-mt-1 pb-1 text-right font-sans text-[13px] text-ink-secondary">
              Bajan a {m.reducingTo} {m.reducingTo === 1 ? 'lugar' : 'lugares'}{date ? ` el ${date}` : ' en el próximo cobro'} ·{' '}
              <button type="button" disabled={working} onClick={() => { void undoReduction() }} className="-my-3 inline-block py-3 font-medium text-secondary hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-secondary">Deshacer</button>
            </p>
          )}
          {m.pastDue
            ? m.retryAt !== null && <Row label="Nuevo intento de cobro">{shortMonthDate(m.retryAt)}</Row>
            : <Row label="Próximo cobro">{m.ending ? `Ninguno${date ? ` · termina el ${date}` : ''}` : asistenteEnding && m.negocioCents !== null ? `${m.renewsAt ? shortDate(m.renewsAt) : '—'} · ${usdText(m.negocioCents)} (Negocio)` : date ?? '—'}</Row>}
          {m.card && <Row label="Tarjeta">{cardLine(m.card)}</Row>}
        </dl>

        {failure && !m.pastDue && <ErrorLine className="mt-3">{failure}</ErrorLine>}

        <div className="mt-4 flex items-center justify-between gap-4 border-t border-border pt-4">
          <button type="button" onClick={() => { void openCard() }} className={`${LINK} text-secondary`}>Cambiar tarjeta</button>
          {m.asistenteOn && as.phase === 'active' && !m.ending && !m.pastDue && (
            <button type="button" onClick={() => { setFailure(null); setDialog('remove') }} className={`${LINK} text-ink-secondary`}>Quitar la asistente</button>
          )}
          {!m.ending && m.renewsAt && (
            <button type="button" onClick={() => { setFailure(null); setDialog('cancel') }} className={`${LINK} text-ink-secondary`}>Cancelar el plan</button>
          )}
        </div>
      </section>
      {asistenteCard || null}
      <PaymentsCard inmName={m.inmName} invoices={m.invoices} rejected={m.rejected} soles={soles} wide={!!asistenteCard} />
      </div>

      {dialog === 'remove' && (
        <RemoveAsistenteDialog
          inmId={inmId}
          uids={as.activeUids}
          soles={soles}
          onClose={() => setDialog(null)}
          onDone={() => { setDialog(null); void refresh() }}
        />
      )}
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


/** «Pagos y recibos» (F66): each payment of the plan with its Recibo PDF. Only paid invoices; nothing when none can be shown. */
function PaymentsCard({ inmName, invoices, rejected, soles, wide = false }: { inmName: string; invoices: PlanInvoice[] | null; rejected: RejectedCharge | null; soles: (cents: number) => string | null; wide?: boolean }) {
  const paid = (invoices ?? []).filter((i) => i.status === 'paid')
  if (paid.length === 0 && !rejected) return null
  const th = 'pb-2 text-left font-sans text-[11px] font-medium uppercase tracking-[0.5px] text-ink-secondary'
  return (
    <section aria-label="Pagos y recibos" className={`${CARD} min-w-0 ${wide ? 'lg:col-span-2' : ''}`}>
      <h2 className="font-sans text-sm font-medium text-ink">Pagos y recibos</h2>
      <div className="mt-3">
        <table className="w-full border-collapse text-[13px]">
          <thead className="max-sm:sr-only">
            <tr><th scope="col" className={th}>Fecha</th><th scope="col" className={th}>Concepto</th><th scope="col" className={th}>Monto</th><th scope="col" className="w-20"><span className="sr-only">Recibo</span></th></tr>
          </thead>
          <tbody>
            {rejected && (
              <tr key={rejected.id} data-testid="rejected-row" className="border-t border-border align-top max-sm:grid max-sm:grid-cols-[1fr_auto] max-sm:gap-x-3 max-sm:py-3">
                <td className="whitespace-nowrap py-3 pr-3 text-ink max-sm:col-start-1 max-sm:row-start-2 max-sm:py-0 max-sm:pt-0.5 max-sm:text-ink-secondary">{shortMonthDate(rejected.createdMs)}</td>
                <td className="py-3 pr-3 text-ink max-sm:col-start-1 max-sm:row-start-3 max-sm:py-0 max-sm:text-ink-secondary">{`Oqupa Negocio${rejected.includesAsistente ? ' y Asistente' : ''} · ${periodRange(rejected.periodStartMs, rejected.periodEndMs)}`}</td>
                <td className="whitespace-nowrap py-3 pr-3 font-medium text-ink max-sm:col-start-1 max-sm:row-start-1 max-sm:py-0 max-sm:pr-0 max-sm:text-left max-sm:text-[15px]">{usdText(rejected.amountCents)} · rechazado{soles(rejected.amountCents) && <span className="block text-[11px] font-normal text-ink-secondary">{soles(rejected.amountCents)}</span>}</td>
                <td className="whitespace-nowrap py-3 text-right font-sans text-[13px] text-ink-secondary max-sm:col-start-2 max-sm:row-span-3 max-sm:row-start-1 max-sm:py-0 max-sm:text-right">Sin recibo</td>
              </tr>
            )}
            {paid.map((i) => {
              const href = i.pdfUrl ?? i.hostedUrl
              const sol = soles(i.amountCents)
              return (
                <tr key={i.id} className="border-t border-border align-top max-sm:grid max-sm:grid-cols-[1fr_auto] max-sm:gap-x-3 max-sm:py-3">
                  <td className="whitespace-nowrap py-3 pr-3 text-ink max-sm:col-start-1 max-sm:row-start-2 max-sm:py-0 max-sm:pt-0.5 max-sm:text-ink-secondary">{shortMonthDate(i.createdMs)}</td>
                  <td className="py-3 pr-3 text-ink max-sm:col-start-1 max-sm:row-start-3 max-sm:py-0 max-sm:text-ink-secondary">{`${i.asistenteUnits ? `Asistente para ${i.asistenteUnits} ${i.asistenteUnits === 1 ? 'asesor' : 'asesores'}` : `Oqupa Negocio${i.includesAsistente ? ' y Asistente' : ''}`} · ${periodRange(i.periodStartMs, i.periodEndMs)}`}</td>
                  <td className="whitespace-nowrap py-3 pr-3 font-medium text-ink max-sm:col-start-1 max-sm:row-start-1 max-sm:py-0 max-sm:pr-0 max-sm:text-left max-sm:text-[15px]">{usdText(i.amountCents)}{sol && <span className="block text-[11px] font-normal text-ink-secondary">{sol}</span>}</td>
                  <td className="whitespace-nowrap py-3 text-right max-sm:col-start-2 max-sm:row-span-3 max-sm:row-start-1 max-sm:py-0 max-sm:text-right">
                    {href && <a href={href} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center font-sans text-[13px] font-medium text-secondary hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-secondary">Recibo PDF</a>}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <p className="mt-3 font-sans text-[12px] text-ink-secondary">Cada recibo lleva el RUC de {inmName} y el IGV que incluye el pago.</p>
    </section>
  )
}
