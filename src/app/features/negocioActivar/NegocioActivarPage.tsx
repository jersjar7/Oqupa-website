// NEG-28 — «Activar Negocio» (concept F5 / F6, L67 / L68; Web PDF pp. 319-320, 570): the review step before Stripe.
// «Revisa tu plan»: the number of asesores, the comprobante as it stands on the company's file, and the price —
// ONE total with IGV inside (ADR-077), the same for a company with a RUC and a person — with PAY-06's «aprox. S/.».
// CONTINUAR AL PAGO asks the server (createNegocioCheckoutSession) and opens Stripe's own page; the plan itself is
// written by Stripe's events, never by this screen. Behind `negocioBilling`; only an active admin gets here.
import { useEffect, useRef, useState } from 'react'
import { Link, Navigate, useSearchParams } from 'react-router-dom'
import { BookOpen, CircleCheck, Lock, Minus, Plus } from 'lucide-react'
import { Button, Spinner, ToastProvider, useToast } from '@/app/components/ui'
import { useDocumentMeta } from '@/hooks/useDocumentMeta'
import { useCapabilitySwitchState } from '@/lib/capabilitySwitches'
import { formatApproxSoles, useFxRate } from '@/lib/fxRate'
import { setPrivatePage } from '@/lib/analyticsSuppression'
import { useAccountContext } from '@/app/features/account/accountContext'
import { readTeam } from '@/app/features/inmobiliaria/services/membershipService'
import { initialsName } from '@/app/features/companyPages/lib/publicPages'
import NotFoundPage from '@/pages/NotFoundPage'
import NegocioFlowHeader from './NegocioFlowHeader'
import { readCompanyLegal, type CompanyLegal } from './companyLegal'
import { openCheckoutPage, startNegocioCheckout } from './negocioCheckoutService'
import { MAX_SEATS, MIN_SEATS, clampSeats, seatsLine, totalCents, usdText } from './price'

export const NEGOCIO_BILLING_SWITCH = 'negocioBilling'

const LABEL = 'font-sans text-[13px] font-medium uppercase tracking-[0.5px] text-ink-secondary'
const CARD = 'rounded-2xl bg-white p-5 shadow-[0_2px_16px_rgba(0,0,0,0.06)]'

type Loaded = { seats: number; legal: CompanyLegal | null }

export default function NegocioActivarPage() {
  const on = useCapabilitySwitchState(NEGOCIO_BILLING_SWITCH)
  const { ctx, settled } = useAccountContext()
  useDocumentMeta({ title: 'Activar Oqupa Negocio - Oqupa', description: 'Revisa tu plan antes de pagar.', url: 'https://oqupa.com/negocio/activar' })
  // A private page: never counted in analytics.
  useEffect(() => { setPrivatePage(true); return () => setPrivatePage(false) }, [])

  if (on === 'loading' || !settled) return on === 'loading' ? null : <Waiting />
  if (!on) return <NotFoundPage />
  if (!ctx || ctx.kind !== 'member' || ctx.role !== 'admin') {
    // No inmobiliaria yet: the drawn way to make one. A member who is not an admin has nothing to buy.
    return <Navigate to={ctx && ctx.kind === 'member' ? '/app' : '/app/inmobiliaria/crear'} replace />
  }
  return <ToastProvider><Review inmId={ctx.inmId} inmName={ctx.inmName} /></ToastProvider>
}

const Waiting = () => <div className="flex min-h-[60vh] items-center justify-center"><Spinner size="lg" /></div>

function Review({ inmId, inmName }: { inmId: string; inmName: string }) {
  const [params] = useSearchParams()
  const cameBack = params.get('pago') === 'cancelado'
  const [loaded, setLoaded] = useState<Loaded | 'active' | null>(null)

  useEffect(() => {
    let live = true
    void (async () => {
      const [team, legal] = await Promise.all([readTeam(inmId).catch(() => null), readCompanyLegal(inmId)])
      if (!live) return
      if (team && team.ok && team.team.places.plan === 'negocio') return setLoaded('active')
      // Start from the team already in it, so nobody is left without a place.
      const inIt = team && team.ok ? team.team.places.used + team.team.places.held : 0
      setLoaded({ seats: clampSeats(inIt), legal })
    })()
    return () => { live = false }
  }, [inmId])

  if (loaded === 'active') return <Navigate to="/app" replace />
  if (!loaded) return <><NegocioFlowHeader step="Revisar y pagar" /><Waiting /></>
  return <ReviewForm inmId={inmId} inmName={inmName} start={loaded} cameBack={cameBack} />
}

function ReviewForm({ inmId, inmName, start, cameBack }: { inmId: string; inmName: string; start: Loaded; cameBack: boolean }) {
  const toast = useToast()
  const fx = useFxRate()
  const [seats, setSeats] = useState(start.seats)
  const [opening, setOpening] = useState(false)
  const busy = useRef(false)
  const cents = totalCents(seats)
  const soles = formatApproxSoles(cents, fx?.usdToPen)
  const ruc = start.legal?.ruc ?? null

  const pay = async () => {
    if (busy.current) return
    busy.current = true
    setOpening(true)
    const out = await startNegocioCheckout({ inmId, seats })
    if (out.ok) { openCheckoutPage(out.url); return } // the page stays busy while Stripe's opens
    busy.current = false
    setOpening(false)
    toast.show({ kind: 'error', message: out.message })
  }

  return (
    <>
      <NegocioFlowHeader step="Revisar y pagar" />
      <main className="min-h-[calc(100vh-57px)] bg-cream px-4 pb-40 pt-8 sm:px-6 sm:pb-16 sm:pt-12">
        <div className="mx-auto grid max-w-[880px] gap-8 sm:grid-cols-[minmax(0,380px)_minmax(0,1fr)] sm:gap-12 lg:gap-16">
          <section aria-labelledby="revisa-title">
            <h1 id="revisa-title" className="font-serif text-[28px] font-normal leading-[34px] text-ink">Revisa tu plan</h1>
            <p className="mt-0.5 font-sans text-[13px] text-ink-secondary">{inmName}</p>

            <div className="mt-6 flex items-center justify-between sm:block">
              <p id="asesores-label" className={LABEL}>Asesores</p>
              <div className="flex h-11 w-[104px] items-center justify-between rounded-lg border border-separator bg-white sm:mt-1.5">
                <button type="button" aria-label="Quitar un asesor" aria-disabled={seats <= MIN_SEATS ? 'true' : undefined} onClick={() => setSeats((n) => clampSeats(n - 1))}
                  className="flex size-11 items-center justify-center rounded-lg text-ink aria-disabled:cursor-not-allowed aria-disabled:text-ink-tertiary/50 enabled:hover:bg-surface-muted">
                  <Minus aria-hidden="true" className="h-4 w-4" />
                </button>
                <output aria-labelledby="asesores-label" aria-label="Asesores" className="font-sans text-sm font-medium text-ink">{seats}</output>
                <button type="button" aria-label="Agregar un asesor" aria-disabled={seats >= MAX_SEATS ? 'true' : undefined} onClick={() => setSeats((n) => clampSeats(n + 1))}
                  className="flex size-11 items-center justify-center rounded-lg text-ink aria-disabled:cursor-not-allowed aria-disabled:text-ink-tertiary/50 enabled:hover:bg-surface-muted">
                  <Plus aria-hidden="true" className="h-4 w-4" />
                </button>
              </div>
            </div>

            <p className={`${LABEL} mt-5`}>Comprobante</p>
            <Comprobante legal={start.legal} />

            {/* On a phone the button stays fixed at the bottom with the Stripe line and the Libro (L67). */}
            <div className="mt-6 max-sm:fixed max-sm:inset-x-0 max-sm:bottom-0 max-sm:z-20 max-sm:mt-0 max-sm:border-t max-sm:border-border max-sm:bg-white max-sm:px-4 max-sm:pb-4 max-sm:pt-3">
              <PayArea opening={opening} onPay={pay} cameBack={cameBack} />
            </div>
          </section>

          <aside aria-label="Tu plan" className="sm:pt-[72px]">
            <div className={`${CARD} sm:max-w-[320px]`} data-testid="price-card">
              <div className="flex items-center gap-3 border-b border-border pb-4 max-sm:hidden">
                <span aria-hidden="true" className="flex size-10 shrink-0 items-center justify-center rounded-[10px] bg-secondary font-serif text-sm text-white">{initialsOf(inmName)}</span>
                <div className="min-w-0">
                  <p className="font-sans text-sm font-medium text-ink">Oqupa Negocio</p>
                  <p className="font-sans text-xs text-ink-secondary">{seatsLine(seats)}</p>
                </div>
              </div>
              <div className="flex items-baseline justify-between sm:mt-4">
                <span className="font-sans text-sm font-medium text-ink">Al mes</span>
                <span className="font-serif text-[26px] font-normal leading-8 text-ink">{usdText(cents)}</span>
              </div>
              {soles && <p className="mt-0.5 text-right font-sans text-xs text-ink-secondary">{soles} al mes</p>}
              <p className="mt-3 flex items-center gap-1.5 font-sans text-xs text-green-d">
                <CircleCheck aria-hidden="true" className="h-4 w-4 shrink-0" strokeWidth={1.8} />
                <span>{ruc ? 'IGV incluido · El RUC va en tu recibo' : 'IGV incluido'}</span>
              </p>
            </div>
            <p className="mt-3 font-sans text-xs text-ink-secondary sm:hidden">{seatsLine(seats)}</p>
          </aside>
        </div>
      </main>
    </>
  )
}

const initialsOf = (name: string) => initialsName(name).split(/\s+/).filter(Boolean).slice(0, 2).map((w) => (Array.from(w)[0] ?? '').toUpperCase()).join('')

/** What is on the company's file, as the receipt will carry it. Read only: the server takes the RUC from the file. */
function Comprobante({ legal }: { legal: CompanyLegal | null }) {
  const ruc = legal?.ruc ?? null
  return (
    <div className="mt-1.5 rounded-xl border border-border bg-white p-3.5">
      <div role="checkbox" aria-checked={ruc ? 'true' : 'false'} aria-readonly="true" aria-label="Compro para mi empresa" className="flex items-center gap-2.5">
        <span aria-hidden="true" className={`flex size-5 shrink-0 items-center justify-center rounded-[6px] ${ruc ? 'bg-secondary text-white' : 'bg-white inset-ring-2 inset-ring-separator'}`}>
          {ruc && <svg viewBox="0 0 20 20" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round"><path d="M4 10.5l4 4 8-9" /></svg>}
        </span>
        <span className="font-sans text-sm text-ink">Compro para mi empresa</span>
        {!ruc && <span className="font-sans text-xs text-ink-secondary">· con RUC</span>}
      </div>
      {ruc && (
        <>
          <div className="mt-3 flex h-11 items-center justify-between rounded-lg bg-cream px-3 font-sans text-sm text-ink">
            <span>{ruc}</span>
            <CircleCheck aria-label="RUC verificado" className="h-[18px] w-[18px] text-secondary" strokeWidth={2} />
          </div>
          {legal?.legalName && <p className="mt-2 font-sans text-xs uppercase text-ink-secondary">{legal.legalName}</p>}
        </>
      )}
    </div>
  )
}

function PayArea({ opening, onPay, cameBack }: { opening: boolean; onPay: () => void; cameBack: boolean }) {
  return (
    <div className="flex flex-col items-stretch sm:max-w-[300px]">
      {cameBack && !opening && <p className="mb-3 font-sans text-[15px] leading-5 text-ink-secondary">Volviste sin pagar. No te cobramos nada.</p>}
      <Button variant="main" className="w-full" isLoading={opening} onClick={onPay}>
        {!opening && <Lock aria-hidden="true" className="h-[18px] w-[18px] shrink-0" strokeWidth={2.2} />}
        Continuar al pago
      </Button>
      {opening && <span role="status" className="mt-2 text-center font-sans text-[15px] leading-5 text-ink-secondary">Abriendo el pago seguro…</span>}
      <p className="mt-3 flex flex-wrap items-center gap-x-1.5 gap-y-1 font-sans text-xs text-ink-secondary max-sm:justify-center">
        <span>Pago seguro con Stripe · Cancela cuando quieras ·</span>
        <Link to="/libro-de-reclamaciones" className="inline-flex items-center gap-1 underline-offset-2 hover:underline">
          <BookOpen aria-hidden="true" className="h-3.5 w-3.5" />
          Libro de Reclamaciones
        </Link>
      </p>
    </div>
  )
}
