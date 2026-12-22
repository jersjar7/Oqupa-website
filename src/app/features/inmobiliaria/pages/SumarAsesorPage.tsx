// FIX-Q-w-joinpay — «Sumar a un asesor» (concept batch Q: w-joinpay-signin F22,
// w-joinpay F23, w-joinpay-gratis F24, w-joinpay-done F25, w-joinpay-states F26,
// and the phone's L87–L89). The email's SUMAR button lands here:
// /negocio/equipo/sumar?asesor=<uid>, behind `cedePlace` (and the membership
// switches). The server decides every read and change; this only shows it.
//
// Money (NEG-15d, on PAY-02/PAY-03): the pay buttons call the server's manageJoinPay (services/joinPayService.ts).
// Gratis goes to Stripe's page and comes back here; Negocio buys one place and he is accepted. The request is
// accepted by the server when the payment goes through, never by this page.
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { CalendarX, Check, CircleCheck, Lock, ShieldCheck, Undo2, Users, X, type LucideIcon } from 'lucide-react'
import { usePhoneWidth } from '@/app/components/shell/phoneShell'
import { useAuthStore } from '@/stores/authStore'
import { useCapabilitySwitchState } from '@/lib/capabilitySwitches'
import { setReturnUrl } from '@/lib/utils'
import { thumbnail } from '@/lib/imageUrl'
import { setPrivatePage } from '@/lib/analyticsSuppression'
import Button from '@/app/components/ui/Button'
import Avatar from '@/app/components/ui/Avatar'
import { Spinner } from '@/app/components/ui'
import { approxSoles, formatUsd } from '@/app/components/ui/PaymentReview'
import Header from '@/components/layout/Header'
import { initialsName } from '@/app/features/companyPages/lib/publicPages'
import { useEntrarStore } from '@/app/features/entrar/entrarStore'
import { WEB_ACCOUNT_SWITCH } from '@/app/features/entrar/webAccount'
import logo from '@/assets/images/Oqupa_FullLogo_multicolor.webp'
import { useMembershipJoinState } from '../inmobiliariaSwitches'
import {
  FAILED, cedePlaceTo, decide, newIdempotencyKey, readMine, readTeam, readTeamList, type Answer,
} from '../services/membershipService'
import { finishJoinPay, joinStatus, openStripePage, startJoinPay } from '../services/joinPayService'
import {
  CASE_WORDS, JOIN_GATE_WORDS, POLL, SUMAR_SWITCH, asesorFromQuery, caseForState, doneLines, gratisNote, listQuote, negocioNote, resolveTeam,
  subtitle, sumarUrl, type Case, type Outcome, type SeatQuote,
} from '../lib/joinPay'
import { firstName } from '../lib/teamWords'

const EQUIPO = '/app/inmobiliaria/equipo'
const TITLE = 'font-serif text-[28px] font-normal leading-[34px] text-ink'
const LABEL = 'font-sans text-sm font-medium uppercase tracking-[0.5px] text-ink'

type View = { kind: 'loading' } | { kind: 'out'; out: Outcome; inmId: string | null }

export default function SumarAsesorPage() {
  const join = useMembershipJoinState()
  const cede = useCapabilitySwitchState(SUMAR_SWITCH)
  const web = useCapabilitySwitchState(WEB_ACCOUNT_SWITCH)
  const { firebaseUser, user, isInitialized, isLoading } = useAuthStore()
  const [params] = useSearchParams()
  const location = useLocation()
  const navigate = useNavigate()
  const asesor = asesorFromQuery(params)
  const paid = params.get('listo') === '1'
  const here = location.pathname + location.search
  const [view, setView] = useState<View>({ kind: 'loading' })
  const uid = firebaseUser?.uid ?? null
  const myName = user?.name ?? null

  // The email link is private: never counted in analytics.
  useEffect(() => { setPrivatePage(true); return () => setPrivatePage(false) }, [])

  const switchesOn = join === true && cede === true
  const switchesOff = join === false || cede === false
  const guest = isInitialized && !isLoading && !firebaseUser

  // F22 / L87: signed out, the usual Entrar window over the map, back here after.
  useEffect(() => {
    if (!switchesOn || !guest || web === 'loading') return
    if (web === true) {
      useEntrarStore.getState().openEntrar({ ...JOIN_GATE_WORDS, returnTo: here, purpose: 'join' })
      navigate('/explorar', { replace: true })
    } else {
      setReturnUrl(here)
      navigate('/app/login', { replace: true })
    }
  }, [switchesOn, guest, web, here, navigate])

  useEffect(() => {
    if (!switchesOn || !uid) return
    let live = true
    const settle = (out: Outcome, inmId: string | null = null) => { if (live) setView({ kind: 'out', out, inmId }) }
    void (async () => {
      const mine = await readMine(uid)
      const m = mine.ok ? mine.mine.member : null
      if (!m || !m.admin) {
        let adminName: string | null = null
        if (m) {
          const list = await readTeamList(m.inmId)
          if (list.ok) adminName = (list.members.find((x) => x.titular) ?? list.members.find((x) => x.role === 'admin'))?.name ?? null
        }
        return settle({ kind: 'case', which: 'not-admin', asesorName: null, inmName: m?.name ?? null, me: myName, adminName })
      }
      if (!asesor) return settle({ kind: 'case', which: 'closed', asesorName: null, inmName: m.name, me: null, adminName: null })
      let team = await readTeam(m.inmId)
      // Back from Stripe the webhook may still be on its way: look a few times, and once ask the server to finish
      // what the payment started, before handing over to Equipo (where the request keeps waiting if it never lands).
      let asked = false
      for (let i = 0; paid && team.ok && !team.team.members.some((x) => x.uid === asesor) && i < POLL.tries; i++) {
        await new Promise((r) => setTimeout(r, POLL.everyMs))
        if (!live) return
        if (!asked && i >= 1) { asked = true; await finishJoinPay({ inmId: m.inmId, asesorUid: asesor }) }
        team = await readTeam(m.inmId)
      }
      if (team.ok && paid && !team.team.members.some((x) => x.uid === asesor) && team.team.requests.some((r) => r.uid === asesor)) {
        return settle({ kind: 'toEquipo' }, m.inmId)
      }
      if (!team.ok) return settle({ kind: 'case', which: 'closed', asesorName: null, inmName: m.name, me: null, adminName: null })
      const out = resolveTeam(team.team, asesor, paid)
      // No request and not a member: say what really happened (withdrew, someone answered no, past its days).
      if (out.kind === 'case' && out.which === 'closed') {
        const why = await joinStatus({ inmId: m.inmId, asesorUid: asesor })
        if (!live) return
        const which = why.ok ? caseForState(why.state) : 'closed'
        return settle({ ...out, which, asesorName: why.ok ? why.asesorName : null }, m.inmId)
      }
      settle(out, m.inmId)
    })()
    return () => { live = false }
  }, [switchesOn, uid, asesor, paid, myName])

  if (switchesOff) return <Navigate to="/" replace />
  if (!switchesOn || guest || view.kind !== 'out') {
    return <div className="flex min-h-screen items-center justify-center bg-cream"><Spinner size="lg" /></div>
  }
  const out = view.out
  if (out.kind === 'toEquipo') return <Navigate to={EQUIPO} replace />
  if (out.kind === 'done') return <DonePage out={out} />
  if (out.kind === 'case') return <CasePage out={out} />
  return <ReadyPage out={out} inmId={view.inmId} onGone={(which, asesorName) => setView({ kind: 'out', inmId: view.inmId, out: { kind: 'case', which, asesorName, inmName: out.team.name, me: null, adminName: null } })} />
}

// ---------------------------------------------------------------- chrome

/** The site's header on a computer; on a phone these pages draw none (L89). */
function SiteChrome({ children, phoneHeader = false }: { children: React.ReactNode; phoneHeader?: boolean }) {
  return (
    <div className="min-h-screen bg-cream">
      <div className={phoneHeader ? '' : 'hidden lg:block'}><Header variant="minimal" isScrolled /></div>
      {children}
    </div>
  )
}

const CASE_ICONS: Record<Case, LucideIcon> = { joined: CircleCheck, closed: CalendarX, withdrawn: Undo2, declined: CircleCheck, 'not-admin': ShieldCheck }

/** F26: one message for the case this link is in. */
export function CaseCard({ which, words, onGo }: { which: Case; words: { title: string; text: string; button: 'equipo' | 'mapa' }; onGo: () => void }) {
  const Icon = CASE_ICONS[which]
  return (
    <div data-case={which} className="flex w-full max-w-[340px] flex-col gap-3 rounded-2xl bg-white p-5 shadow-light">
      <Icon aria-hidden="true" className="h-6 w-6 text-ink" strokeWidth={1.6} />
      <h2 className="font-serif text-[22px] font-normal leading-7 text-ink">{words.title}</h2>
      <p className="text-[15px] leading-5 text-ink">{words.text}</p>
      <Button variant="outline" className="mt-3 w-full" onClick={onGo}>{words.button === 'equipo' ? 'Ir a Equipo' : 'Volver al mapa'}</Button>
    </div>
  )
}

function CasePage({ out }: { out: Extract<Outcome, { kind: 'case' }> }) {
  const navigate = useNavigate()
  const words = CASE_WORDS[out.which]({ asesor: out.asesorName, inm: out.inmName, me: out.me, admin: out.adminName })
  return (
    <SiteChrome phoneHeader>
      <main className="mx-auto flex w-full max-w-7xl flex-col gap-4 px-4 py-8 sm:px-6 lg:px-8">
        <div>
          <p className="font-sans text-[13px] font-medium uppercase tracking-[0.5px] text-ink">Sumar a un asesor · cuando el enlace ya no sirve</p>
          <h1 className="mt-1 font-serif text-[26px] font-normal leading-8 text-ink">Un mensaje por cada caso</h1>
        </div>
        <CaseCard which={out.which} words={words} onGo={() => navigate(words.button === 'equipo' ? EQUIPO : '/explorar')} />
      </main>
    </SiteChrome>
  )
}

/** F25 / L89 */
function DonePage({ out }: { out: Extract<Outcome, { kind: 'done' }> }) {
  const navigate = useNavigate()
  const lines = doneLines(out)
  return (
    <SiteChrome>
      <main className="mx-auto flex min-h-[calc(100vh-80px)] w-full max-w-[574px] flex-col px-4 py-8 lg:min-h-0 lg:py-12">
        <div className="flex flex-1 flex-col items-center gap-3 text-center lg:flex-none lg:rounded-2xl lg:bg-white lg:p-8 lg:shadow-light">
          <div className="mt-16 flex flex-col items-center gap-3 lg:mt-0">
            <span className="flex h-[74px] w-[74px] items-center justify-center rounded-full bg-secondary">
              <Check data-icon="done" aria-hidden="true" className="h-9 w-9 text-white" strokeWidth={2.5} />
            </span>
            <p className={LABEL}>Listo</p>
            <h1 className="max-w-[300px] text-balance font-serif text-[26px] font-normal leading-8 text-ink lg:max-w-none">{lines.title}</h1>
            <p className="max-w-[330px] text-balance text-base text-ink-secondary">{lines.text}</p>
          </div>
          <Button variant="main" className="mt-auto w-full lg:mt-5" onClick={() => navigate(EQUIPO)}>Ir a Equipo</Button>
        </div>
      </main>
    </SiteChrome>
  )
}

// ---------------------------------------------------------------- the flow (F23, F24, L88)

function ReadyPage({ out, inmId, onGone }: { out: Extract<Outcome, { kind: 'ready' }>; inmId: string | null; onGone: (which: Case, asesorName: string) => void }) {
  const navigate = useNavigate()
  const { request, team, variant, holdsPlace } = out
  const first = firstName(request.name)
  const gratis = variant === 'gratis'
  const [busy, setBusy] = useState<'pay' | 'cede' | Answer | null>(null)
  const [error, setError] = useState<string | null>(null)
  const keys = useRef(new Map<string, string>())
  const key = (what: string) => {
    let k = keys.current.get(what)
    if (!k) { k = newIdempotencyKey(); keys.current.set(what, k) }
    return k
  }
  const quote: SeatQuote = useMemo(
    () => listQuote({ variant, seats: team.places.seats, asesor: request.name, inmName: team.name }),
    [variant, team.places.seats, request.name, team.name],
  )
  const phone = usePhoneWidth()

  async function pay() {
    if (busy) return
    setError(null)
    setBusy('pay')
    const res = inmId ? await startJoinPay({ inmId, asesorUid: request.uid, kind: gratis ? 'activate-negocio' : 'add-place' }) : null
    if (res && res.ok) {
      // Gratis: Stripe's page, and back here with «listo» or «cancelado». Negocio: the place is bought and he is
      // accepted (or about to be): this page, with «listo», says so.
      if (res.status === 'checkout') { openStripePage(res.url); return }
      navigate(sumarUrl(request.uid, '&listo=1'), { replace: true })
      return
    }
    setBusy(null)
    // The request is no longer waiting (he withdrew, someone answered, it closed): the card says which.
    if (res && res.reason === 'request_gone') { onGone(caseForState(res.state), request.name); return }
    setError(res ? res.message : FAILED)
  }

  async function answer(a: Answer) {
    if (busy || !inmId) return
    setError(null)
    setBusy(a)
    const r = await decide(inmId, request.uid, a, key(`decide:${a}`))
    if (r.ok) { navigate(EQUIPO); return }
    setBusy(null)
    setError(r.message)
  }

  async function giveMine() {
    if (busy || !inmId) return
    setError(null)
    setBusy('cede')
    const r = await cedePlaceTo(inmId, request.uid, key('cede'))
    if (r.ok) { navigate(EQUIPO); return }
    setBusy(null)
    setError(r.message)
  }

  return (
    <div className="min-h-screen bg-cream">
      <header className="flex h-14 items-center border-b border-border bg-white px-4 lg:h-[60px] lg:px-8">
        <button type="button" aria-label="Cerrar" onClick={() => navigate(EQUIPO)} className="order-first -ml-2 flex h-10 w-10 items-center justify-center rounded-full text-ink focus-visible:outline-2 focus-visible:outline-secondary lg:order-last lg:ml-auto lg:mr-0">
          <X aria-hidden="true" className="h-5 w-5" strokeWidth={1.8} />
        </button>
        <Link to="/" className="hidden items-center lg:flex"><img src={logo} alt="Oqupa" className="h-10" /></Link>
        <span aria-hidden="true" className="mx-4 hidden h-6 w-px bg-border lg:block" />
        <p className="flex-1 text-center font-sans text-base font-medium text-ink lg:flex-none lg:text-left">
          <span className="lg:hidden">Sumar a {first}</span>
          <span className="hidden lg:inline">Sumar a un asesor</span>
        </p>
        <span className="w-10 lg:hidden" aria-hidden="true" />
      </header>

      <main className="mx-auto grid w-full max-w-[1000px] gap-x-14 gap-y-4 px-4 py-8 lg:grid-cols-[minmax(0,1fr)_380px] lg:px-8 lg:py-10">
        <section className="flex flex-col gap-4 lg:col-start-1 lg:row-start-1">
          <div>
            <h1 className={TITLE}>Suma a {request.name}</h1>
            <p className="mt-1 text-[15px] leading-5 text-ink-secondary">{subtitle(team.name, request.requestedAt)}</p>
          </div>
          <div className="flex items-center gap-3 rounded-2xl border border-border bg-white p-3.5">
            <Avatar name={request.name} photoUrl={request.photoKey ? thumbnail(request.photoKey) : undefined} size={44} />
            <div className="min-w-0">
              <p className="break-words font-sans font-medium text-ink">{request.name}</p>
              <p className="text-[15px] leading-5 text-ink-secondary">Asesor</p>
            </div>
          </div>
          <div className="flex items-start gap-2.5 rounded-[14px] bg-yellow-soft px-3.5 py-3">
            <Users aria-hidden="true" className="mt-0.5 h-5 w-5 flex-none text-ink" strokeWidth={1.6} />
            <p className="text-[15px] leading-5 text-ink">
              {gratis ? gratisNote(team.name, holdsPlace) : negocioNote(team.places, request.name)}
            </p>
          </div>
        </section>

        <aside className="lg:col-start-2 lg:row-span-2 lg:row-start-1">
          <QuoteCard quote={quote} inmName={team.name} />
        </aside>

        <section className="flex flex-col gap-3 lg:col-start-1 lg:row-start-2">
          {error && <p role="alert" className="text-base text-error-strong">{error}</p>}
          <Button variant="main" className="w-full lg:w-fit lg:px-10" isLoading={busy === 'pay'} disabled={busy !== null} onClick={() => void pay()}>
            {gratis && busy !== 'pay' && <Lock data-lock="" aria-hidden="true" className="h-[18px] w-[18px] shrink-0" strokeWidth={2.2} />}
            {gratis ? 'Activar Negocio y sumarlo' : 'Agregar 1 lugar y sumarlo'}
          </Button>
          <div className="flex items-center justify-center gap-3 lg:justify-start">
            {gratis ? (
              holdsPlace && (
                <Button variant="outline" size="sm" isLoading={busy === 'cede'} disabled={busy !== null} onClick={() => void giveMine()}>Cederle mi lugar</Button>
              )
            ) : (
              <Button variant={phone ? 'ghost' : 'outline'} size="sm" className={phone ? 'font-normal! normal-case! tracking-normal! text-ink!' : ''} isLoading={busy === 'later'} disabled={busy !== null} onClick={() => void answer('later')}>
                Ahora no
              </Button>
            )}
            <Button variant="ghost" size="sm" className="font-normal! normal-case! tracking-normal! text-ink!" isLoading={busy === 'no'} disabled={busy !== null} onClick={() => void answer('no')}>No es de aquí</Button>
          </div>
        </section>
      </main>
    </div>
  )
}


export function QuoteCard({ quote, inmName }: { quote: SeatQuote; inmName: string }) {
  return (
    <div data-quote="" className="rounded-2xl border border-border bg-white p-5 shadow-light">
      <div className="flex items-center gap-3 border-b border-border pb-4">
        <Avatar name={initialsName(inmName)} size={44} square className="font-serif! font-normal!" />
        <div className="min-w-0">
          <p className="font-sans font-medium text-ink">Oqupa Negocio</p>
          <p className="text-[14px] leading-5 text-ink-secondary">{[quote.subtitle, quote.card].filter(Boolean).join(' · ')}</p>
        </div>
      </div>
      <ul className="flex flex-col gap-2.5 border-b border-border py-4">
        {quote.rows.map((r) => (
          <li key={r.label} className="flex items-baseline justify-between gap-3 text-[14px] leading-5">
            <span className="text-ink-secondary">{r.label}</span>
            <span className="font-sans font-bold text-ink">{formatUsd(r.usd)}</span>
          </li>
        ))}
      </ul>
      <div className="pt-4">
        <p className="flex items-baseline justify-between gap-3">
          <span className="font-sans text-[15px] font-medium text-ink">{quote.totalLabel}</span>
          <span className="font-serif text-[26px] font-normal leading-8 text-ink">{formatUsd(quote.monthlyUsd)}</span>
        </p>
        <p className="mt-0.5 text-right text-[14px] leading-5 text-ink-secondary">{approxSoles(quote.monthlyUsd)} · IGV incluido</p>
        {quote.todayNote && <p className="mt-3 text-[14px] leading-5 text-ink">{quote.todayNote}</p>}
        {quote.footnote && <p className="mt-3 text-[14px] leading-5 text-ink">{quote.footnote}</p>}
      </div>
    </div>
  )
}
