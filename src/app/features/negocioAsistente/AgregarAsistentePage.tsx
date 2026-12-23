// NEG-29 — «Agregar la asistente» (concept F7, J44; Web PDF pp. 321, 505): the admin of a Negocio inmobiliaria picks
// WHO gets la asistente (one box per asesor with a place, US$ 5.99 a month each), sees «Hoy pagas» and the plan's next
// total, and confirms in a summary window. Every amount of «Hoy pagas» and of the next total is the server's preview
// (manageNegocioAsistente, which asks Stripe) — nothing is computed here; the only number this file multiplies is the
// listed price of one asesor, for the row and the «Al mes» line, as the drawing does. «aprox. S/. …» (PAY-06) goes
// beside every US$ amount. Behind `negocioBilling` AND `asistenteBilling`; only an active admin gets here.
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, Navigate, useSearchParams } from 'react-router-dom'
import { BookOpen, CircleCheck, Lock, Receipt } from 'lucide-react'
import { Button, Spinner, ToastProvider } from '@/app/components/ui'
import Avatar from '@/app/components/ui/Avatar'
import DialogActions from '@/app/components/ui/DialogActions'
import ErrorLine from '@/app/components/ui/ErrorLine'
import Modal from '@/app/components/ui/Modal'
import { useDocumentMeta } from '@/hooks/useDocumentMeta'
import { useCapabilitySwitchState } from '@/lib/capabilitySwitches'
import { formatApproxSoles, useFxRate } from '@/lib/fxRate'
import { thumbnail } from '@/lib/imageUrl'
import { setPrivatePage } from '@/lib/analyticsSuppression'
import { useAccountContext } from '@/app/features/account/accountContext'
import { readTeam, type TeamMember } from '@/app/features/inmobiliaria/services/membershipService'
import { initialsName } from '@/app/features/companyPages/lib/publicPages'
import NotFoundPage from '@/pages/NotFoundPage'
import NegocioFlowHeader from '@/app/features/negocioActivar/NegocioFlowHeader'
import { CARD, Comprobante, LABEL, NEGOCIO_BILLING_SWITCH } from '@/app/features/negocioActivar/NegocioActivarPage'
import { readCompanyLegal, type CompanyLegal } from '@/app/features/negocioActivar/companyLegal'
import { usdText } from '@/app/features/negocioActivar/price'
import { newAsistenteRequestId, previewAsistente, setAsistente, type AsistentePreview } from '@/app/features/plan/asistenteAllocationService'
import { readAsistenteHolders } from './holders'
import { asistenteRefusal } from './messages'

import { ASISTENTE_BILLING_SWITCH, LIST_UNIT_CENTS } from './switches'
import { shortDate } from './dates'
export { ASISTENTE_BILLING_SWITCH }
/** The listed price of one asesor's asistente a month (US$ cents, IGV inside). Display only: the preview's `unitCents` replaces it once it arrives. */
export { LIST_UNIT_CENTS }

export { shortDate }

type Loaded = { people: TeamMember[]; legal: CompanyLegal | null }
type Preview = { state: 'idle' } | { state: 'loading' } | { state: 'ok'; data: AsistentePreview } | { state: 'refused'; message: string }

export default function AgregarAsistentePage() {
  const negocioOn = useCapabilitySwitchState(NEGOCIO_BILLING_SWITCH)
  const asistenteOn = useCapabilitySwitchState(ASISTENTE_BILLING_SWITCH)
  const { ctx, settled } = useAccountContext()
  useDocumentMeta({ title: 'Agregar la asistente - Oqupa', description: 'Elige quién tendrá la asistente.', url: 'https://oqupa.com/negocio/asistente' })
  // A private page: never counted in analytics.
  useEffect(() => { setPrivatePage(true); return () => setPrivatePage(false) }, [])

  if (negocioOn === 'loading' || asistenteOn === 'loading') return null
  if (!negocioOn || !asistenteOn) return <NotFoundPage />
  if (!settled) return <Waiting />
  if (!ctx || ctx.kind !== 'member' || ctx.role !== 'admin') return <Navigate to={ctx && ctx.kind === 'member' ? '/app' : '/app/inmobiliaria/crear'} replace />
  return <ToastProvider><Load inmId={ctx.inmId} inmName={ctx.inmName} /></ToastProvider>
}

const Waiting = () => <div className="flex min-h-[60vh] items-center justify-center"><Spinner size="lg" /></div>
const Header = ({ renew }: { renew: boolean }) => <NegocioFlowHeader step="Revisar y pagar" title={renew ? 'Renovar la asistente' : 'Agregar la asistente'} closeTo="/app" />

function Load({ inmId, inmName }: { inmId: string; inmName: string }) {
  // ASI-19 (J53): RENOVAR LA ASISTENTE lands here with `?renovar=1`: the same page and the same price, other words.
  const renew = useSearchParams()[0].get('renovar') === '1'
  const [loaded, setLoaded] = useState<Loaded | 'no-plan' | 'nobody' | null>(null)

  useEffect(() => {
    let live = true
    void (async () => {
      const [team, legal, holders] = await Promise.all([readTeam(inmId).catch(() => null), readCompanyLegal(inmId), readAsistenteHolders(inmId)])
      if (!live) return
      if (!team || !team.ok) return setLoaded('nobody')
      if (team.team.places.plan !== 'negocio') return setLoaded('no-plan')
      const has = new Set(holders)
      const people = team.team.members.filter((m) => m.attends && !has.has(m.uid))
      setLoaded(people.length ? { people, legal } : 'nobody')
    })()
    return () => { live = false }
  }, [inmId])

  if (loaded === 'no-plan') return <Navigate to="/negocio/activar" replace />
  if (loaded === 'nobody') return <Navigate to="/app" replace />
  if (!loaded) return <><Header renew={renew} /><Waiting /></>
  return <Form inmId={inmId} inmName={inmName} people={loaded.people} legal={loaded.legal} renew={renew} />
}

function Form({ inmId, inmName, people, legal, renew }: { inmId: string; inmName: string; people: TeamMember[]; legal: CompanyLegal | null; renew: boolean }) {
  const fx = useFxRate()
  const soles = (cents: number) => formatApproxSoles(cents, fx?.usdToPen)
  const [chosen, setChosen] = useState<Set<string>>(() => new Set(people.map((p) => p.uid)))
  const [preview, setPreview] = useState<Preview>({ state: 'idle' })
  const [summary, setSummary] = useState(false)
  const [adding, setAdding] = useState(false)
  const [failure, setFailure] = useState<string | null>(null)
  const [done, setDone] = useState(false)
  const busy = useRef(false)
  const requestId = useRef<string | null>(null)
  const add = useMemo(() => people.filter((p) => chosen.has(p.uid)).map((p) => p.uid), [people, chosen])
  const key = add.join(',')

  // The server's preview, asked again whenever the choice changes. A late answer to an old choice is dropped.
  useEffect(() => {
    if (add.length === 0) { setPreview({ state: 'idle' }); return }
    let live = true
    setPreview({ state: 'loading' })
    void previewAsistente({ inmId, add, remove: [] }).then((out) => {
      if (!live) return
      setPreview(out.ok ? { state: 'ok', data: out.data } : { state: 'refused', message: asistenteRefusal(out.reason) })
    })
    return () => { live = false }
    // `key` stands for `add`
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inmId, key])

  const toggle = (uid: string) => {
    setFailure(null)
    requestId.current = null
    setChosen((s) => { const n = new Set(s); if (n.has(uid)) n.delete(uid); else n.add(uid); return n })
  }

  const data = preview.state === 'ok' ? preview.data : null
  const unit = data?.unitCents ?? LIST_UNIT_CENTS
  const monthly = add.length * unit
  const canContinue = !!data && !adding
  const ruc = legal?.ruc ?? null

  const confirm = async () => {
    if (busy.current || !data) return
    busy.current = true
    setAdding(true)
    setFailure(null)
    requestId.current ??= newAsistenteRequestId()
    const out = await setAsistente({ inmId, add, remove: [], requestId: requestId.current })
    busy.current = false
    setAdding(false)
    if (out.ok) { setDone(true); return }
    if (out.reason !== 'error') requestId.current = null // a clean refusal is not retried under the same id
    setFailure(asistenteRefusal(out.reason))
  }

  // ASI-18 (J45): she lands on the Plan page, which says «Listo. Tu equipo ya tiene la asistente.»
  if (done) return <Navigate to="/app/plan" replace state={{ asistenteAdded: true }} />

  return (
    <>
      <Header renew={renew} />
      <main className="min-h-[calc(100vh-57px)] bg-cream px-4 pb-40 pt-8 sm:px-6 sm:pb-16 sm:pt-12">
        <div className="mx-auto grid max-w-[920px] grid-cols-[minmax(0,1fr)] gap-8 md:grid-cols-[minmax(0,1fr)_300px] md:gap-8 lg:grid-cols-[minmax(0,460px)_minmax(0,1fr)] lg:gap-16">
          <section aria-labelledby="quien-title">
            <h1 id="quien-title" className="font-serif text-[28px] font-normal leading-[34px] text-ink">{renew ? 'Renueva la asistente' : '¿Quién tendrá asistente?'}</h1>
            <p className="mt-0.5 font-sans text-[13px] text-ink-secondary">{inmName} · cada asesor tiene la suya</p>

            <ul className={`${CARD} mt-6 !p-0`} aria-label="Asesores">
              {people.map((p, i) => {
                const on = chosen.has(p.uid)
                const line = soles(unit)
                return (
                  <li key={p.uid} className={i > 0 ? 'border-t border-border' : ''}>
                    <button type="button" role="checkbox" aria-checked={on} aria-label={p.name} onClick={() => toggle(p.uid)}
                      className="flex min-h-[56px] w-full items-center gap-3 px-4 py-2.5 text-left max-sm:gap-2.5 hover:bg-surface-muted/50 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-secondary">
                      <span aria-hidden="true" className={`flex size-6 shrink-0 items-center justify-center rounded-[7px] ${on ? 'bg-secondary text-white' : 'bg-white inset-ring-2 inset-ring-separator'}`}>
                        {on && <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round"><path d="M4 10.5l4 4 8-9" /></svg>}
                      </span>
                      <Avatar name={p.name} photoUrl={p.photoKey ? thumbnail(p.photoKey) : undefined} size={36} />
                      <span className="min-w-0 flex-1 break-words font-sans text-sm font-medium text-ink max-sm:min-w-[88px]">{p.name}</span>
                      <span className="shrink-0 whitespace-nowrap text-right font-sans max-sm:hidden">
                        <span className="block text-[13px] font-medium text-ink">{usdText(unit)} al mes</span>
                        {line && <span className="block text-xs text-ink-secondary">{line}</span>}
                      </span>
                      {/* The phone drawing: one line, «US$ 5.99 · aprox. S/. 22.50». */}
                      <span data-testid="row-price-phone" className="shrink text-right font-sans text-[13px] text-ink max-sm:text-[12.5px] sm:hidden">
                        {line ? <><span className="whitespace-nowrap">{usdText(unit)} ·</span> <span className="whitespace-nowrap">{line}</span></> : usdText(unit)}
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>

            {/* The phone drawing has no Comprobante box here: the card says «El RUC va en tu recibo». */}
            <div data-testid="comprobante-block" className="max-sm:hidden">
              <p className={`${LABEL} mt-6`}>Comprobante</p>
              <Comprobante legal={legal} />
            </div>

            {failure && !summary && <ErrorLine className="mt-4">{failure}</ErrorLine>}
            {/* On a phone the button stays fixed at the bottom with the Stripe line and the Libro, as in Activar Negocio (L67). */}
            <div className="mt-6 max-sm:fixed max-sm:inset-x-0 max-sm:bottom-0 max-sm:z-20 max-sm:mt-0 max-sm:border-t max-sm:border-border max-sm:bg-white max-sm:px-4 max-sm:pb-4 max-sm:pt-3">
              <div className="flex flex-col items-stretch">
                <Button variant="main" className="w-full sm:max-w-[300px]" aria-disabled={!canContinue ? 'true' : undefined} onClick={() => { if (canContinue) { setFailure(null); setSummary(true) } }}>
                  <Lock aria-hidden="true" className="h-[18px] w-[18px] shrink-0" strokeWidth={2.2} />
                  Continuar al pago
                </Button>
                <p className="mt-3 flex flex-wrap items-center gap-x-1.5 gap-y-1 font-sans text-xs text-ink-secondary max-sm:flex-col max-sm:gap-y-1.5">
                  <span>Pago seguro con Stripe · Cancela cuando quieras<span className="max-sm:hidden"> ·</span></span>
                  <Link to="/libro-de-reclamaciones" className="inline-flex items-center gap-1 underline-offset-2 hover:underline">
                    <BookOpen aria-hidden="true" className="h-3.5 w-3.5" />
                    Libro de Reclamaciones
                  </Link>
                </p>
              </div>
            </div>
          </section>

          <aside aria-label="Tu pedido" className="md:pt-20">
            <div className={`${CARD} lg:max-w-[320px]`} data-testid="price-card">
              <div data-testid="price-card-head" className="flex items-center gap-3 border-b border-border pb-4 max-sm:hidden">
                <span aria-hidden="true" className="flex size-10 shrink-0 items-center justify-center rounded-[10px] bg-secondary font-serif text-sm text-white">{initialsOf(inmName)}</span>
                <div className="min-w-0">
                  <p className="font-sans text-sm font-medium text-ink">Asistente · {add.length} {add.length === 1 ? 'asesor' : 'asesores'}</p>
                  <p className="font-sans text-xs text-ink-secondary">Una para cada asesor</p>
                </div>
              </div>
              {add.length === 0 ? (
                <p className="mt-4 font-sans text-sm text-ink-secondary">Elige al menos un asesor.</p>
              ) : (
                <div className="flex flex-col">
                  <div className="mt-4 flex items-baseline justify-between max-sm:mt-0">
                    <span className="font-sans text-sm font-medium text-ink">Al mes</span>
                    <span className="font-serif text-[26px] font-normal leading-8 text-ink">{usdText(monthly)}</span>
                  </div>
                  {soles(monthly) && <p className="mt-0.5 text-right font-sans text-xs text-ink-secondary">{soles(monthly)} al mes</p>}

                  {preview.state === 'loading' && <p role="status" className="mt-4 font-sans text-xs text-ink-secondary">Calculando lo de hoy…</p>}
                  {preview.state === 'refused' && <ErrorLine className="mt-4 !text-[13px] !leading-[18px]">{preview.message}</ErrorLine>}
                  {data && (
                    <>
                      <div className="mt-4 flex items-baseline justify-between">
                        <span className="font-sans text-sm font-medium text-ink">Hoy pagas</span>
                        <span className="font-serif text-xl font-normal leading-7 text-ink">{usdText(data.prorationCents)}</span>
                      </div>
                      {soles(data.prorationCents) && <p className="mt-0.5 text-right font-sans text-xs text-ink-secondary">{soles(data.prorationCents)}</p>}
                      <p data-testid="card-days" className="mt-1 font-sans text-xs text-ink-secondary max-sm:hidden">{data.renewsAt ? `Por los días hasta el ${shortDate(data.renewsAt)}` : 'Por los días que quedan de este mes'}</p>
                    </>
                  )}
                  <p data-testid="card-igv" className="mt-3 flex items-center gap-1.5 font-sans text-xs text-green-d max-sm:order-2">
                    <CircleCheck aria-hidden="true" className="h-4 w-4 shrink-0" strokeWidth={1.8} />
                    <span>{ruc ? 'IGV incluido · El RUC va en tu recibo' : 'IGV incluido'}</span>
                  </p>
                  {data && (
                    <p data-testid="card-since" className="mt-4 border-t border-border pt-3 font-sans text-xs text-ink max-sm:order-1 max-sm:mt-3 max-sm:border-t-0 max-sm:pt-0">
                      {data.renewsAt ? `Desde el ${shortDate(data.renewsAt)}, con Negocio:` : 'Desde la próxima factura, con Negocio:'} {usdText(data.monthlyCents)} al mes
                      {soles(data.monthlyCents) && <> ({soles(data.monthlyCents)})</>}
                    </p>
                  )}
                </div>
              )}
            </div>
          </aside>
        </div>
      </main>

      <Modal isOpen={summary && !!data} onClose={() => { if (!adding) setSummary(false) }} title={renew ? 'Renovar la asistente' : 'Agregar la asistente'}>
        {data && (
          <div className="mt-3 font-sans text-sm text-ink">
            <Row label="Ahora" value={`Negocio · ${usdText(data.monthlyCents - (data.charged + data.restored) * data.unitCents)}`} soles={soles(data.monthlyCents - (data.charged + data.restored) * data.unitCents)} />
            <Row label="Con la asistente" value={usdText(data.monthlyCents)} soles={soles(data.monthlyCents)} />
            <Row label="Asesores" value={`${add.length}, cada uno con su asistente`} />
            <p className="mt-4 flex items-start gap-2.5 rounded-xl bg-green-soft p-3.5 text-[13px] leading-[18px]">
              <Receipt aria-hidden="true" className="mt-px h-4 w-4 shrink-0 text-green-d" strokeWidth={1.8} />
              <span>
                Hoy pagas <strong className="font-bold">{usdText(data.prorationCents)}</strong>{soles(data.prorationCents) && <span className="whitespace-nowrap"> ({soles(data.prorationCents)})</span>} por los días que quedan{data.renewsAt ? ` hasta el ${shortDate(data.renewsAt)}` : ' de este mes'}.
              </span>
            </p>
            <p className="mt-2 text-xs text-ink-secondary">Se cobra a la tarjeta de tu plan · Cancela cuando quieras</p>
            {failure && <ErrorLine className="mt-3">{failure}</ErrorLine>}
            <DialogActions>
              <Button variant="ghost" onClick={() => setSummary(false)} disabled={adding}>Cancelar</Button>
              <Button variant="main" isLoading={adding} onClick={() => { void confirm() }}>Agregar</Button>
            </DialogActions>
          </div>
        )}
      </Modal>
    </>
  )

  function Row({ label, value, soles: s }: { label: string; value: string; soles?: string | null }) {
    return (
      <div className="flex items-baseline justify-between gap-4 border-b border-border py-2.5 last:border-b-0 max-sm:flex-col max-sm:gap-0.5">
        <span className="shrink-0 whitespace-nowrap text-xs text-ink-secondary">{label}</span>
        <span className="font-medium sm:text-right"><span className="whitespace-nowrap">{value}</span>{s && <span className="whitespace-nowrap"> · {s} al mes</span>}</span>
      </div>
    )
  }
}

const initialsOf = (name: string) => initialsName(name).split(/\s+/).filter(Boolean).slice(0, 2).map((w) => (Array.from(w)[0] ?? '').toUpperCase()).join('')
