// NEG-44 — «Verificar la inmobiliaria» on a computer (concept F78–F83, Web PDF pp. 392–397; the app's H12–H19):
// intro → permission for the face → the QR that moves the photos to the phone (or this computer's camera) → the
// answer: Verificada, No se pudo confirmar, Revisión de una persona. Behind the server switch `identityCheck`
// (the page is «Página no encontrada» while it is off); only the titular of her inmobiliaria sees it; the server
// checks both again on every call. F84 (No figuras como representante) is built as a card but not reached yet.
// The page never holds a photo: Didit's own page takes them. It asks the server for codes only, every 3 seconds,
// and follows by itself when the phone finishes.
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { IdCard, ScanFace, Trash2, UserCheck, UserSearch, ShieldCheck, Settings, X } from 'lucide-react'
import { Button, Spinner, TextField } from '@/app/components/ui'
import { InlineSpinner } from '@/app/components/ui/states'
import Checkbox from '@/app/components/ui/Checkbox'
import { useDocumentMeta } from '@/hooks/useDocumentMeta'
import { useCapabilitySwitchState } from '@/lib/capabilitySwitches'
import { setPrivatePage } from '@/lib/analyticsSuppression'
import { useAuthStore } from '@/stores/authStore'
import { useAccountContext } from '@/app/features/account/accountContext'
import { readTeam } from '@/app/features/inmobiliaria/services/membershipService'
import QrCode from '@/app/features/companyPages/components/QrCode'
import NotFoundPage from '@/pages/NotFoundPage'
import { askForReview, readCheck, screenFor, startInmobiliariaCheck } from './identityCheckService'
import { CLOSE_LABEL, CONSENT_WORDS, FAIL_WORDS, INTRO_WORDS, OK_WORDS, PHONE_WORDS, REVIEW_WORDS, SERVER_FORBIDDEN, STILL_OPEN, header } from './identityWords'
import logo from '@/assets/images/Oqupa_FullLogo_multicolor.webp'

export const IDENTITY_CHECK_SWITCH = 'identityCheck'
export const POLL_MS = 3000
/** The QR says it is good for 10 minutes: the page stops asking then. */
export const GIVE_UP_MS = 10 * 60 * 1000
const RESUMEN = '/app'

type Phase = 'intro' | 'consent' | 'phone' | 'ok' | 'fail' | 'failFinal' | 'review'

const CARD = 'w-full rounded-[24px] bg-white shadow-light'
const LINK_BTN = 'inline-flex min-h-11 justify-center px-3 items-center justify-center font-sans text-sm font-bold uppercase tracking-[1px] text-secondary hover:text-green-d'
const PILL = 'flex min-h-[48px] items-center justify-center rounded-full px-6 font-sans text-sm font-bold uppercase tracking-[1px]'

export default function VerifyInmobiliariaPage() {
  const on = useCapabilitySwitchState(IDENTITY_CHECK_SWITCH)
  const { ctx, settled } = useAccountContext()
  useDocumentMeta({ title: 'Verificar la inmobiliaria - Oqupa', description: 'Confirma que eres tú para verificar tu inmobiliaria.', url: 'https://oqupa.com/negocio/verificar' })
  useEffect(() => { setPrivatePage(true); return () => setPrivatePage(false) }, [])

  if (on === 'loading') return null
  if (!on) return <NotFoundPage />
  if (!settled) return <Waiting />
  if (!ctx || ctx.kind !== 'member' || ctx.role !== 'admin') return <Navigate to={RESUMEN} replace />
  return <Flow inmId={ctx.inmId} fallbackName={ctx.inmName} />
}

const Waiting = () => <div className="flex min-h-[60vh] items-center justify-center"><Spinner size="lg" /></div>

function Flow({ inmId, fallbackName }: { inmId: string; fallbackName: string }) {
  const [team, setTeam] = useState<{ name: string; titular: boolean } | null | 'failed'>(null)
  useEffect(() => {
    let live = true
    readTeam(inmId).then((out) => {
      if (!live) return
      setTeam(out.ok ? { name: out.team.name || fallbackName, titular: out.team.me.titular } : 'failed')
    }).catch(() => { if (live) setTeam('failed') })
    return () => { live = false }
  }, [inmId, fallbackName])

  if (team === null) return <Waiting />
  // Only the titular is checked (the server says the same); anyone else, or a failed read, goes back.
  if (team === 'failed' || !team.titular) return <Navigate to={RESUMEN} replace />
  return <Steps inmId={inmId} inmName={team.name} />
}

function Steps({ inmId, inmName }: { inmId: string; inmName: string }) {
  const userName = useAuthStore((s) => s.user?.name?.trim() ?? '')
  const [phase, setPhase] = useState<Phase>('intro')
  const [fullName, setFullName] = useState(userName)
  const [dni, setDni] = useState('')
  const [agreed, setAgreed] = useState(false)
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [link, setLink] = useState<{ checkId: string; url: string } | null>(null)
  const [asking, setAsking] = useState(false)
  const [afterDecline, setAfterDecline] = useState(false)
  const sendingRef = useRef(false)

  const nameOk = fullName.trim().length >= 3
  const canSend = agreed && dni.length === 8 && nameOk && !sending

  const submit = async () => {
    if (!canSend || sendingRef.current) return
    sendingRef.current = true
    setSending(true)
    setError(null)
    const out = await startInmobiliariaCheck({ inmId, fullName: fullName.trim(), dni, agreed })
    sendingRef.current = false
    setSending(false)
    if (out.ok) { setLink({ checkId: out.checkId, url: out.url }); setPhase('phone'); return }
    if (out.already) { setPhase('ok'); return }
    // A check declined a moment ago stays open for her to ask for a review: the server says no to a new one.
    setError(afterDecline && out.message === SERVER_FORBIDDEN ? STILL_OPEN : out.message)
  }

  // The answer: asked every 3 s while the phone works (slower after a failed read, not at all in a hidden tab);
  // stops when she leaves, when an answer comes, or after the 10 minutes the QR says it lasts.
  const checkId = link?.checkId
  useEffect(() => {
    if (phase !== 'phone' || !checkId) return
    let live = true
    let timer: ReturnType<typeof setTimeout> | undefined
    const started = Date.now()
    let misses = 0
    const later = () => { timer = setTimeout(() => { void ask() }, POLL_MS * 2 ** Math.min(misses, 3)) }
    const ask = async () => {
      if (Date.now() - started >= GIVE_UP_MS) { setPhase('failFinal'); return }
      if (typeof document !== 'undefined' && document.hidden) { later(); return }
      const out = await readCheck(checkId)
      if (!live) return
      if (out.ok) {
        misses = 0
        const next = screenFor(out)
        if (next !== 'waiting') { setPhase(next); return }
      } else {
        misses += 1
      }
      later()
    }
    later()
    return () => { live = false; if (timer) clearTimeout(timer) }
  }, [phase, checkId])

  const again = useCallback(() => { setAfterDecline(phase === 'fail'); setLink(null); setAgreed(false); setError(null); setPhase('consent') }, [phase])
  const review = async () => {
    if (!link || asking) return
    setAsking(true)
    setError(null)
    const out = await askForReview(link.checkId)
    setAsking(false)
    if (out.ok) setPhase('review')
    else setError(out.message)
  }

  return (
    <div className="min-h-screen bg-cream">
      <header className="sticky top-0 z-30 border-b border-border bg-white px-4 sm:px-6" data-testid="identity-header">
        <div className="mx-auto flex min-h-[56px] max-w-[1200px] items-center gap-x-4">
          <Link to="/" aria-label="Oqupa" className="shrink-0"><img src={logo} alt="" className="h-7 w-auto" /></Link>
          <span aria-hidden="true" className="hidden h-6 w-px bg-border sm:block" />
          <span className="min-w-0 truncate font-sans text-sm font-medium text-ink">{header(inmName)}</span>
          <Link to={RESUMEN} aria-label={CLOSE_LABEL} className="ml-auto flex size-11 items-center justify-center rounded-full text-ink hover:bg-surface-muted sm:-mr-2">
            <X aria-hidden="true" className="h-5 w-5" />
          </Link>
        </div>
      </header>
      <main className="flex min-h-[calc(100vh-57px)] items-start justify-center px-4 pb-10 pt-8 sm:items-center sm:pt-0">
        {phase === 'intro' && <Intro onGo={() => setPhase('consent')} />}
        {phase === 'consent' && (
          <Consent
            fullName={fullName} onName={setFullName} dni={dni} onDni={(v) => setDni(v.replace(/\D/g, '').slice(0, 8))}
            agreed={agreed} onAgreed={setAgreed} canSend={canSend} sending={sending} error={error} onSubmit={submit}
          />
        )}
        {phase === 'phone' && link && <Phone url={link.url} />}
        {phase === 'ok' && <Answer tone="ok" icon={<UserCheck className="h-7 w-7" />} title={OK_WORDS.title} body={OK_WORDS.body(inmName)} />}
        {phase === 'review' && <Answer tone="soft" icon={<UserSearch className="h-7 w-7" />} title={REVIEW_WORDS.title} body={REVIEW_WORDS.body} />}
        {(phase === 'fail' || phase === 'failFinal') && (
          <section className={`${CARD} max-w-[540px] px-6 py-8 text-center sm:px-8`} aria-labelledby="idfail-title">
            <span aria-hidden="true" className="mx-auto flex size-14 items-center justify-center rounded-full bg-surface-muted text-ink"><ScanFace className="h-7 w-7" /></span>
            <h1 id="idfail-title" className="text-balance mt-4 font-serif text-[28px] font-normal leading-[34px] text-ink">{FAIL_WORDS.title}</h1>
            <p className="mt-2 font-sans text-[15px] leading-[22px] text-ink-secondary">{phase === 'fail' ? FAIL_WORDS.body : FAIL_WORDS.bodyNoReview}</p>
            {error && <p role="alert" className="mt-3 text-[15px] leading-5 text-error-strong">{error}</p>}
            <div className="mt-5 flex flex-col gap-3">
              <Button variant="main" className="w-full" onClick={again}>{FAIL_WORDS.again}</Button>
              {phase === 'fail' && <Button variant="outline" className="w-full !px-3 max-sm:!text-[13px] max-sm:!tracking-[0.5px]" onClick={review} isLoading={asking}>{FAIL_WORDS.review}</Button>}
            </div>
          </section>
        )}
      </main>
    </div>
  )
}

function Intro({ onGo }: { onGo: () => void }) {
  const icons = [<IdCard key="a" className="h-[18px] w-[18px]" />, <ScanFace key="b" className="h-[18px] w-[18px]" />, <UserSearch key="c" className="h-[18px] w-[18px]" />]
  return (
    <section className={`${CARD} max-w-[540px] px-6 py-7 sm:px-8`} aria-labelledby="idcheck-title">
      <h1 id="idcheck-title" className="text-balance font-serif text-[30px] font-normal leading-[36px] text-ink">{INTRO_WORDS.title}</h1>
      <p className="mt-1 font-sans text-sm text-ink-secondary">{INTRO_WORDS.lead}</p>
      <ol className="mt-5 divide-y divide-separator rounded-[18px] border border-separator px-4">
        {INTRO_WORDS.steps.map((s, i) => (
          <li key={s.title} className="flex items-center gap-3 py-3">
            <span aria-hidden="true" className="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-green-soft text-secondary">{icons[i]}</span>
            <span className="min-w-0">
              <span className="block font-sans text-[15px] font-medium text-ink">{s.title}</span>
              <span className="block font-sans text-[13px] leading-[18px] text-ink-secondary">{s.note}</span>
            </span>
          </li>
        ))}
      </ol>
      <p className="mt-4 flex items-start gap-2.5 rounded-[16px] bg-surface-muted px-4 py-3 font-sans text-[13px] leading-[19px] text-ink">
        <ShieldCheck aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-secondary" />
        <span>{INTRO_WORDS.privacy}</span>
      </p>
      <div className="mt-5 flex flex-col-reverse items-stretch gap-1 sm:grid sm:grid-cols-[auto_minmax(0,1fr)] sm:items-center sm:gap-6">
        <Link to={RESUMEN} className={LINK_BTN}>{INTRO_WORDS.later}</Link>
        <Button variant="main" className="w-full" onClick={onGo}>{INTRO_WORDS.go}</Button>
      </div>
    </section>
  )
}

interface ConsentProps {
  fullName: string; onName: (v: string) => void; dni: string; onDni: (v: string) => void
  agreed: boolean; onAgreed: (v: boolean) => void; canSend: boolean; sending: boolean; error: string | null; onSubmit: () => void
}

function Consent({ fullName, onName, dni, onDni, agreed, onAgreed, canSend, sending, error, onSubmit }: ConsentProps) {
  const points = [<Trash2 key="a" className="h-4 w-4" />, <UserCheck key="b" className="h-4 w-4" />, <Settings key="c" className="h-4 w-4" />]
  return (
    <form className={`${CARD} max-w-[540px] px-6 py-7 sm:px-8`} aria-labelledby="idconsent-title" onSubmit={(e) => { e.preventDefault(); onSubmit() }} noValidate>
      <h1 id="idconsent-title" className="text-balance font-serif text-[28px] font-normal leading-[34px] text-ink">{CONSENT_WORDS.title}</h1>
      <p className="mt-2 font-sans text-[15px] leading-[22px] text-ink-secondary">{CONSENT_WORDS.lead}</p>
      <ul className="mt-4 flex flex-col gap-2.5">
        {CONSENT_WORDS.points.map((p, i) => (
          <li key={p} className="flex items-start gap-2.5 font-sans text-[13.5px] leading-[19px] text-ink">
            <span aria-hidden="true" className="mt-0.5 shrink-0 text-secondary">{points[i]}</span>
            <span>{p}</span>
          </li>
        ))}
      </ul>
      <div className="mt-5 grid gap-3 sm:grid-cols-[minmax(0,1fr)_150px]">
        <TextField label={CONSENT_WORDS.nameLabel} value={fullName} onChange={(e) => onName(e.target.value)} autoComplete="name" maxLength={100} />
        <TextField label={CONSENT_WORDS.dniLabel} value={dni} onChange={(e) => onDni(e.target.value)} inputMode="numeric" autoComplete="off" placeholder={CONSENT_WORDS.dniPlaceholder} maxLength={8} />
      </div>
      <div className="mt-4 flex items-start gap-1 rounded-[16px] border border-separator px-3 py-3">
        <Checkbox hideLabel label={`${CONSENT_WORDS.box}${CONSENT_WORDS.boxLink}.`} checked={agreed} onChange={onAgreed} />
        <p className="font-sans text-[13.5px] leading-[19px] text-ink">
          {CONSENT_WORDS.box}
          <Link to="/privacy" target="_blank" className="font-medium text-secondary underline-offset-2 hover:underline">{CONSENT_WORDS.boxLink}</Link>.
        </p>
      </div>
      {error && <p role="alert" className="mt-3 text-[15px] leading-5 text-error-strong">{error}</p>}
      <div className="mt-5 flex flex-col-reverse items-stretch gap-1 sm:grid sm:grid-cols-[auto_minmax(0,1fr)] sm:items-center sm:gap-6">
        <Link to={RESUMEN} className={LINK_BTN}>{CONSENT_WORDS.later}</Link>
        <Button type="submit" variant="main" className="w-full" disabled={!canSend} isLoading={sending}>{CONSENT_WORDS.go}</Button>
      </div>
    </form>
  )
}

function Phone({ url }: { url: string }) {
  return (
    <section className={`${CARD} max-w-[640px] px-6 py-7 sm:px-9 sm:py-8`} aria-labelledby="idphone-title">
      <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0 sm:max-w-[330px]">
          <h1 id="idphone-title" className="text-balance font-serif text-[28px] font-normal leading-[34px] text-ink">{PHONE_WORDS.title}</h1>
          <p className="mt-2 font-sans text-[15px] leading-[22px] text-ink-secondary">{PHONE_WORDS.lead}</p>
          <p className="mt-4 flex items-center gap-2 font-sans text-sm text-ink" role="status">
            <InlineSpinner size={18} className="text-secondary" /> {PHONE_WORDS.waiting}
          </p>
          <p className="mt-1 font-sans text-[13px] text-ink-secondary">{PHONE_WORDS.waitingNote}</p>
          <button
            type="button"
            onClick={() => window.open(url, '_blank', 'noopener,noreferrer')}
            className="mt-4 min-h-11 cursor-pointer text-left font-sans text-[15px] font-medium text-secondary underline underline-offset-2 hover:text-green-d"
          >
            {PHONE_WORDS.useComputer}
          </button>
        </div>
        <div className="flex shrink-0 flex-col items-center gap-2 self-center">
          <div className="rounded-[16px] border border-separator bg-white p-3">
            <QrCode text={url} label={PHONE_WORDS.qrLabel} className="h-[170px] w-[170px] sm:h-[190px] sm:w-[190px]" />
          </div>
          <p className="font-sans text-[13px] text-ink-secondary">{PHONE_WORDS.expires}</p>
        </div>
      </div>
    </section>
  )
}

function Answer({ tone, icon, title, body }: { tone: 'ok' | 'soft'; icon: React.ReactNode; title: string; body: string }) {
  return (
    <section className={`${CARD} max-w-[540px] px-6 py-8 text-center sm:px-8`} aria-labelledby="idanswer-title">
      <span aria-hidden="true" className={`mx-auto flex size-[60px] items-center justify-center rounded-full ${tone === 'ok' ? 'bg-secondary text-white' : 'bg-green-soft text-secondary'}`}>{icon}</span>
      <h1 id="idanswer-title" className="text-balance mt-4 font-serif text-[28px] font-normal leading-[34px] text-ink">{title}</h1>
      <p className="mt-2 font-sans text-[15px] leading-[22px] text-ink-secondary">{body}</p>
      <Link to={RESUMEN} className={`${PILL} mx-auto mt-5 w-fit bg-secondary text-white hover:bg-green-d`}>{OK_WORDS.done}</Link>
    </section>
  )
}
