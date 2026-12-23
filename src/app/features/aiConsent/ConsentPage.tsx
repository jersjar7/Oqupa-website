// IA-20 — /app/conectar-ia: the pages Claude or ChatGPT opens on oqupa.com when
// someone adds Oqupa as a connector. Five steps (entrar, la cuenta, los
// permisos, las propiedades, leer y aceptar), then Listo, No conectaste,
// No pudimos conectar, and «Tu IA pide un permiso más».
//
// This page only shows what the server offers (POST /oauth/options) and sends
// what the person chose with her fresh ID token. The server decides: nothing is
// granted unless it receives the literal «Aceptación expresa» tick, the grant is
// re-checked against the same options, and its yes is followed only to its own
// /oauth/finish. Behind the `aiConnections` switch (off: Página no encontrada).
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { Check, Building2, CalendarDays, Lock, User } from 'lucide-react'
import { useAuthStore } from '@/stores/authStore'
import { useCapabilitySwitchState } from '@/lib/capabilitySwitches'
import { Spinner } from '@/app/components/ui'
import NotFoundPage from '@/pages/NotFoundPage'
import { setReturnUrl } from '@/lib/utils'
import { aiConnectRequest, clearAiConnectRequest, rememberAiConnectRequest } from '@/lib/privatePaths'
import { setPrivatePage } from '@/lib/analyticsSuppression'
import { card as cardPhoto } from '@/lib/imageUrl'
import { authService } from '@/services/authService'
import { switchAccount } from '@/app/features/auth/lib/switchAccount'
import { AI_CONNECTIONS_SWITCH } from '@/app/features/aiHelp/aiHelpWords'
import { usePhoneAccountState, entrarUrl } from '@/app/features/phoneAccount/phoneAccount'
import { SUPPORT_EMAIL } from '@/app/features/help/helpModel'
import { mcpSpikeBaseUrl } from '@/app/features/aiConnect/mcpSpike'
import { useCapabilitySwitch } from '@/lib/capabilitySwitches'
import { useAccountContext } from '@/app/features/account/accountContext'
import AiLimitStep from '@/app/features/studioSettings/AiLimitStep'
import { setAiLimit, studioAccountKey } from '@/app/features/studioSettings/studioSettingsService'
import { AI_LIMIT_WORDS, STUDIO_SETTINGS_SWITCH } from '@/app/features/studioSettings/studioSettingsWords'
import { fetchOptions, fetchRequestInfo, postConsent, type RequestInfo } from './consentApi'
import {
  MAX_LISTINGS, blockedLine, buildGrant, hasAnyPermission, litModes, propertiesLine, resourceReady, safeDenied, safeFinish,
  summaryLines, tapMode, visibleRows, whatIsNew, MODE_ORDER,
  type AccountDetail, type AccountInfo, type GrantMode, type OptionsAnswer, type Resource,
} from './consentModel'
import { AI_CONSENT_PATH, AI_SETTINGS_PATH, AI_TERMS_PATH, COPY, GROUP_ROWS, PROVIDERS, UNKNOWN_PROVIDER, type GroupRow, type Provider } from './consentWords'
import { DISABLED, Frame, GroupIcon, MiniIcon, Hint, Nav, OUTLINE, PRIMARY, Provisional, QUIET, StatusPage, Title } from './ConsentParts'

const REQ_RE = /^[A-Za-z0-9_-]{20,100}$/

type Done =
  | { kind: 'done'; finishUrl: string; accountName: string }
  | { kind: 'denied'; to: string }
  | { kind: 'error'; reverify?: boolean }

export default function ConsentPage() {
  const on = useCapabilitySwitchState(AI_CONNECTIONS_SWITCH)
  const { firebaseUser, user, isInitialized, isLoading } = useAuthStore()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const phoneAccount = usePhoneAccountState()
  const base = mcpSpikeBaseUrl()
  // Start-up took the id out of the address (main.tsx); a link that skipped
  // start-up (tests, client-side navigation) still has it there.
  const fromAddress = params.get('req')
  const req = fromAddress ?? aiConnectRequest() ?? ''
  const validReq = REQ_RE.test(req)

  const [info, setInfo] = useState<RequestInfo | 'loading' | 'gone'>('loading')
  const [options, setOptions] = useState<OptionsAnswer | null>(null)
  const [step, setStep] = useState<1 | 2 | 3 | 4 | 5>(2)
  const [accountKey, setAccountKey] = useState<string>('')
  const [detail, setDetail] = useState<AccountDetail | null>(null)
  const [modes, setModes] = useState<Record<string, GrantMode>>({})
  const [resource, setResource] = useState<Resource>({ kind: 'all' })
  const [accepted, setAccepted] = useState(false)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const [reverify, setReverify] = useState(false)
  const [done, setDone] = useState<Done | null>(null)
  const [reconsentOk, setReconsentOk] = useState(false)
  // STU-S1 (w-ea-conectar-limite): with `estudioSettings` on, the monthly outside-AI limit is offered right after the
  // grant is accepted (CONECTAR), starting at 0; nothing is sent to the server until it is saved.
  const limitOn = useCapabilitySwitch(STUDIO_SETTINGS_SWITCH)
  const { ctx: accountCtx } = useAccountContext()
  const [limitStep, setLimitStep] = useState<{ error: string | null } | null>(null)

  const ready = isInitialized && !isLoading
  const needsPipeline = !!firebaseUser && (!firebaseUser.emailVerified || !user?.name || !user?.isPhoneVerified)
  const live = on === true && !!base && validReq

  useEffect(() => { setPrivatePage(true); return () => setPrivatePage(false) }, [])
  useEffect(() => {
    if (!fromAddress) return
    if (REQ_RE.test(fromAddress)) rememberAiConnectRequest(fromAddress)
    window.history.replaceState(window.history.state, '', AI_CONSENT_PATH)
  }, [fromAddress])
  useEffect(() => { if (on === true) document.title = 'Conectar con Oqupa' }, [on])

  // Who is asking: no sign-in needed, so the first page already names the AI.
  useEffect(() => {
    if (!live || !base) return
    let alive = true
    void fetchRequestInfo(base, req).then((r) => { if (alive) setInfo(r.ok ? r.info : 'gone') })
    return () => { alive = false }
  }, [live, base, req])

  const signedIn = ready && !!firebaseUser && !needsPipeline
  // Her accounts, once she is in; or the «one more permission» page.
  useEffect(() => {
    if (!live || !base || !signedIn || !firebaseUser || info === 'loading' || info === 'gone') return
    let alive = true
    void (async () => {
      const r = await fetchOptions(base, req, await firebaseUser.getIdToken(), undefined)
      if (!alive) return
      if (r.ok) { setOptions(r.options); setAccountKey((k) => k || r.options.accounts[0]?.accountKey || '') }
      else if (r.why === 'not_verified') { setReverify(true); setDone({ kind: 'error', reverify: true }) }
      else if (r.why === 'reauth') await switchAccount({ logout: () => authService.logout(), navigate, returnTo: AI_CONSENT_PATH })
      else { clearAiConnectRequest(); setDone({ kind: 'error' }) }
    })()
    return () => { alive = false }
  }, [live, base, signedIn, firebaseUser, info, req, navigate])

  const provider: Provider = useMemo(() => (info !== 'loading' && info !== 'gone' && PROVIDERS[info.provider]) || UNKNOWN_PROVIDER, [info])
  const known = provider !== UNKNOWN_PROVIDER
  const account: AccountInfo | undefined = options?.accounts.find((a) => a.accountKey === accountKey)
  const accountName = account?.kind === 'inmobiliaria' ? (account.name ?? 'la inmobiliaria') : COPY.doneAccountPersonal
  const redirectHost = info !== 'loading' && info !== 'gone' ? info.redirectHost : ''

  const finishAndGo = useCallback((to: string) => { clearAiConnectRequest(); window.location.assign(to) }, [])

  /** Step 2 → 3: ask the server what this account can choose. */
  async function loadAccount() {
    if (!base || !firebaseUser || busy) return
    setBusy(true); setProblem(null)
    const r = await fetchOptions(base, req, await firebaseUser.getIdToken(), accountKey)
    setBusy(false)
    if (!r.ok || !r.options.account) { setProblem(COPY.retry); return }
    const d = r.options.account
    setDetail(d)
    setModes(Object.fromEntries(Object.keys(d.modes).map((g) => [g, 'none' as GrantMode])))
    // «Nunca todo por defecto» (R11): the whole inmobiliaria is never pre-chosen; an asesor's portfolio or her own properties are.
    setResource(d.resources.allKind === 'company' ? { kind: 'listings', ids: [] } : { kind: 'all' })
    setAccepted(false)
    setStep(3)
  }

  async function decide(decision: 'allow' | 'deny') {
    if (!base || !firebaseUser || busy) return
    setBusy(true); setProblem(null)
    const reconsent = options?.reconsent ?? null
    const grant = decision === 'allow' && !reconsent && detail ? buildGrant(modes, resource) : undefined
    const r = await postConsent(base, {
      req, decision,
      ...(decision === 'allow' ? { accountKey: reconsent ? reconsent.accountKey : accountKey, accepted: reconsent ? reconsentOk : accepted, ...(grant ? { grant } : {}),
        // The yes is for what this page showed: the waiting connection and its version, or none.
        ...(reconsent ? { reconsentOf: { id: reconsent.connectionId, grantVersion: reconsent.grantVersion } } : {}) } : {}),
    }, await firebaseUser.getIdToken(true))
    setBusy(false)
    if (r.ok) {
      if (decision === 'allow') {
        const to = safeFinish(r.redirectTo, base)
        if (to) { setDone({ kind: 'done', finishUrl: to, accountName: reconsent ? (reconsent.accountName ?? COPY.doneAccountPersonal) : accountName }); return }
        setProblem(COPY.retry); return
      }
      const to = safeDenied(r.redirectTo, redirectHost)
      if (reconsent && to) return finishAndGo(to)
      setDone({ kind: 'denied', to: to ?? provider.home })
      return
    }
    switch (r.code) {
      case 'not_verified': setProblem(COPY.notVerified); setReverify(true); return
      // PERMITIR needs a sign-in from the last 15 minutes: sign out and come back here, the request stays remembered.
      case 'reauth_required': await switchAccount({ logout: () => authService.logout(), navigate, returnTo: AI_CONSENT_PATH }); return
      case 'request_not_found': clearAiConnectRequest(); setDone({ kind: 'error' }); return
      // She changed the connection elsewhere while deciding: show the page again with what is true now.
      case 'options_changed': window.location.reload(); return
      case 'grant': setProblem(COPY.noPermission); setStep(3); return
      default: setProblem(COPY.retry)
    }
  }

  async function saveLimitAndAllow(credits: number) {
    if (!firebaseUser) return
    setBusy(true)
    const saved = await setAiLimit(firebaseUser.uid, studioAccountKey(accountCtx, firebaseUser.uid), credits)
    setBusy(false)
    if (!saved.ok) { setLimitStep({ error: saved.message || AI_LIMIT_WORDS.saveFailed }); return }
    setLimitStep(null)
    await decide('allow')
  }

  const cancel = () => {
    if (firebaseUser && signedIn) void decide('deny')
    // Nobody is signed in: nothing to tell the AI yet; the request simply expires.
    else setDone({ kind: 'denied', to: provider.home })
  }

  // ---- what to draw ----
  if (on === 'loading' || !ready) return <div className="flex min-h-dvh items-center justify-center bg-cream"><Spinner size="lg" /></div>
  if (on === false || !base) return <NotFoundPage />
  const pname = provider.name

  if (!validReq || info === 'gone') {
    return (
      <Frame provider={known ? pname : 'tu asistente'}>
        <StatusPage tone="bad" title={COPY.errorTitle(known ? pname : 'tu asistente')} body={known ? COPY.errorBody(pname) : COPY.errorBodyUnknown}
          action={known ? { label: COPY.backTo(pname), href: provider.home } : undefined}
          secondary={{ label: COPY.support, href: `mailto:${SUPPORT_EMAIL}` }} />
      </Frame>
    )
  }
  if (info === 'loading') return <div className="flex min-h-dvh items-center justify-center bg-cream"><Spinner size="lg" /></div>

  if (done?.kind === 'done') {
    return (
      <Frame provider={pname}>
        <StatusPage tone="good" title={COPY.doneTitle(pname)} body={COPY.doneBody(done.accountName)}
          action={{ label: COPY.backTo(pname), href: done.finishUrl }} secondary={{ label: COPY.seeInSettings, href: AI_SETTINGS_PATH }} />
      </Frame>
    )
  }
  if (done?.kind === 'denied') {
    return (
      <Frame provider={pname}>
        <StatusPage tone="neutral" title={COPY.deniedTitle(pname)} body={COPY.deniedBody(pname)} action={{ label: COPY.backTo(pname), href: done.to }} />
      </Frame>
    )
  }
  if (done?.kind === 'error') {
    return (
      <Frame provider={pname}>
        <StatusPage tone="bad" title={COPY.errorTitle(pname)} body={done.reverify ? COPY.notVerified : known ? COPY.errorBody(pname) : COPY.errorBodyUnknown}
          action={known ? { label: COPY.backTo(pname), href: provider.home } : undefined}
          secondary={done.reverify ? { label: COPY.verifyPhone, href: '/app/verify?reverify=phone' } : { label: COPY.support, href: `mailto:${SUPPORT_EMAIL}` }} />
      </Frame>
    )
  }

  // Not signed in, or signed in but unfinished: step 1 / the account steps first.
  if (!firebaseUser) return <Step1 {...{ provider, known, info, phoneAccount, cancel }} email={null} />
  if (needsPipeline) {
    setReturnUrl(AI_CONSENT_PATH)
    return <Navigate to="/app/verify" replace />
  }
  if (!options) return <div className="flex min-h-dvh items-center justify-center bg-cream"><Spinner size="lg" /></div>

  // «Tu IA pide un permiso más»: no step bar, one new box.
  if (options.reconsent) {
    const rc = options.reconsent
    const had = summaryLines(rc.had)
    const fresh = whatIsNew(rc.had, rc.wants)
    const what = [...fresh.groups.map((g) => `${g.label.toLowerCase()}: ${g.words}`), ...(fresh.resources ? ['llegar a más propiedades'] : [])].join(' · ')
    return (
      <Frame provider={pname} onCancel={() => void decide('deny')} wide>
        <div className="flex flex-col gap-1">
          <Title>{COPY.moreTitle(pname)}</Title>
          <Hint>{COPY.moreSince(rc.accountName ?? COPY.personal, rc.since ? new Date(rc.since).toLocaleDateString('es-PE', { day: 'numeric', month: 'long', timeZone: 'America/Lima' }) : '—')}</Hint>
        </div>
        <div className="mt-5 rounded-2xl border border-border bg-white px-4 py-3 shadow-light">
          <SectionLabel>{COPY.alreadyHas}</SectionLabel>
          <ul className="mt-1 divide-y divide-border">
            {had.length ? had.map((l) => <li key={l.group} className="flex items-center justify-between gap-3 py-2 font-sans text-[15px] text-ink"><span>{l.label}</span><span className="text-ink-secondary">{l.words}</span></li>)
              : <li className="py-2 font-sans text-[15px] text-ink-secondary">—</li>}
          </ul>
          <div className="mt-2 border-t border-border pt-3"><SectionLabel>{COPY.alsoAsks}</SectionLabel></div>
          <ul className="mt-1 divide-y divide-border">
            {fresh.groups.map((l) => <li key={l.group} className="flex items-center justify-between gap-3 py-2 font-sans text-[15px] font-medium text-ink"><span>{l.label}</span><span>{l.words}</span></li>)}
            {fresh.resources && <li className="py-2 font-sans text-[15px] font-medium text-ink">Más propiedades</li>}
          </ul>
        </div>
        <p className="mt-4 font-sans text-[15px] leading-[21px] text-ink">{COPY.moreWants(pname, what || 'un permiso más')}</p>
        <div className="mt-3"><Provisional /></div>
        <AcceptBox label={COPY.moreBox} checked={reconsentOk} onChange={setReconsentOk} title={COPY.explicit} />
        {problem && <Problem text={problem} reverify={reverify} />}
        <div className="mt-5 grid grid-cols-2 gap-3">
          <button type="button" className={QUIET + ' justify-self-center font-bold uppercase tracking-[1px]'} disabled={busy} onClick={() => void decide('deny')}>{COPY.notNow}</button>
          {reconsentOk && !busy
            ? <button type="button" className={PRIMARY} onClick={() => void decide('allow')}>{COPY.allow}</button>
            : <button type="button" className={DISABLED} disabled aria-disabled="true">{busy ? COPY.sending : COPY.allow}</button>}
        </div>
      </Frame>
    )
  }

  if (limitStep && !options.reconsent) {
    return (
      <Frame provider={pname} step={5} wide>
        <AiLimitStep busy={busy} error={limitStep.error} onBack={() => setLimitStep(null)}
          onCancel={() => { setLimitStep(null); void decide('deny') }} onSave={(n) => void saveLimitAndAllow(n)} />
      </Frame>
    )
  }

  const shown = step
  const accounts = options.accounts

  if (shown === 1) return <Step1 {...{ provider, known, info, phoneAccount, cancel }} email={firebaseUser.email ?? ''} onContinue={() => setStep(2)}
    onOther={() => void switchAccount({ logout: () => authService.logout(), navigate, returnTo: AI_CONSENT_PATH })} />

  if (shown === 2) {
    return (
      <Frame provider={pname} step={2} onCancel={cancel}>
        <Title>{COPY.accountTitle(pname)}</Title>
        <Hint>{COPY.accountHint}</Hint>
        <div role="radiogroup" aria-label={COPY.accountTitle(pname)} className="mt-5 flex flex-col gap-3">
          {accounts.map((a) => (
            <AccountChoice key={a.accountKey} account={a} chosen={a.accountKey === accountKey} onChoose={() => setAccountKey(a.accountKey)} userName={user?.name ?? ''} />
          ))}
        </div>
        <p className="mt-4 font-sans text-sm text-ink-secondary">{COPY.enteringAs(firebaseUser.email ?? '')}</p>
        {problem && <Problem text={problem} reverify={false} />}
        <Nav onBack={() => setStep(1)} onNext={() => void loadAccount()} nextDisabled={!accountKey} busy={busy} onCancel={cancel} />
      </Frame>
    )
  }

  if (!detail) return <Navigate to={AI_CONSENT_PATH} replace />

  if (shown === 3) {
    const rows = visibleRows(detail)
    const company = detail.resources.allKind !== 'personal'
    return (
      <Frame provider={pname} step={3} onCancel={cancel} wide>
        <Title>{COPY.permsTitle(pname)}</Title>
        <Hint>{company ? COPY.permsHintCompany : COPY.permsHintPersonal}</Hint>
        <div className="mt-5 rounded-2xl border border-border bg-white px-3 py-1 shadow-light sm:px-4">
          {rows.map((row, i) => {
            const m = detail.modes[row.group]
            if (!m) return null
            const chosen = modes[row.group] ?? 'none'
            const lit = litModes(m.offered, chosen)
            const note = blockedLine(m)
            const none = m.allowed.length === 0
            return (
              <div key={row.group} className={`flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:gap-3 ${i ? 'border-t border-border' : ''}`}>
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  <GroupIcon icon={row.icon} muted={none} />
                  <div className="min-w-0">
                    <p className={`font-sans text-[15px] font-medium ${none ? 'text-ink-secondary' : 'text-ink'}`}>{row.label}</p>
                    <p className="font-sans text-[13px] leading-[18px] text-ink-secondary">{note ?? row.hint}</p>
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-1.5 sm:w-[228px] sm:flex-none" role="group" aria-label={row.label}>
                  {MODE_ORDER.map((mode) => {
                    if (!m.offered.includes(mode)) return <span key={mode} className="flex min-h-11 items-center justify-center text-ink-tertiary" aria-hidden="true">—</span>
                    const allowed = m.allowed.includes(mode)
                    const isOn = lit.includes(mode)
                    return (
                      <button key={mode} type="button" aria-pressed={isOn} aria-disabled={!allowed || undefined}
                        aria-label={`${row.label}: ${COPY.modes[mode]}${allowed ? '' : ` (${COPY.blockedAll.toLowerCase()})`}`}
                        onClick={() => allowed && setModes((s) => ({ ...s, [row.group]: tapMode(m, s[row.group] ?? 'none', mode) }))}
                        className={`flex min-h-11 items-center justify-center gap-1 rounded-full px-2 font-sans text-[13px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary ${
                          !allowed ? 'cursor-not-allowed bg-surface-muted text-ink-tertiary'
                            : isOn ? 'bg-secondary text-white' : 'bg-white text-ink inset-ring-[1.5px] inset-ring-[#CFCFCF] hover:bg-green-soft'}`}>
                        {isOn && <Check className="h-3.5 w-3.5" strokeWidth={3} aria-hidden="true" />}
                        {COPY.modes[mode]}
                      </button>
                    )
                  })}
                </div>
              </div>
            )
          })}
        </div>
        <div className="mt-3 rounded-2xl bg-green-soft px-4 py-3 font-sans text-[14px] leading-[20px] text-ink">
          <p><span className="font-medium text-green-d">{COPY.modes.preparar}</span>{'  '}{COPY.legendPrepare}</p>
          <p className="mt-1"><span className="font-medium text-green-d">{COPY.modes.ejecutar}</span>{'  '}{COPY.legendExecute}</p>
        </div>
        <div className="mt-3 rounded-2xl bg-surface-muted px-4 py-3">
          <p className="flex items-center gap-1.5 font-sans text-[14px] font-medium text-ink"><Lock className="h-3.5 w-3.5" aria-hidden="true" />{COPY.onlyYouTitle}</p>
          <p className="mt-0.5 font-sans text-[13px] leading-[19px] text-ink-secondary">{COPY.onlyYou}</p>
        </div>
        <Nav onBack={() => setStep(2)} onNext={() => setStep(4)} nextDisabled={!hasAnyPermission(modes)} onCancel={cancel} />
      </Frame>
    )
  }

  if (shown === 4) {
    const r = detail.resources
    const allLabel = r.allKind === 'company' ? COPY.allCompany : r.allKind === 'portfolio' ? COPY.allPortfolio : COPY.allPersonal
    const shownList = r.listings.slice(0, 5)
    const pickedIds = resource.kind === 'listings' ? resource.ids : []
    const pickedGroups = resource.kind === 'groups' ? resource.ids : []
    return (
      <Frame provider={pname} step={4} onCancel={cancel}>
        <Title>{COPY.propsTitle}</Title>
        <Hint>{COPY.propsHint(pname)}</Hint>
        <div role="radiogroup" aria-label={COPY.propsTitle} className="mt-5 flex flex-col gap-3">
          <Choice chosen={resource.kind === 'all'} onChoose={() => setResource({ kind: 'all' })} title={allLabel}
            hint={r.allKind === 'company' ? undefined : r.listings.length ? COPY.count(r.listings.length) : COPY.noProps}>
            {resource.kind === 'all' && r.allKind !== 'company' && (
              <ul className="mt-3 flex flex-col gap-2 border-t border-border pt-3">
                {shownList.map((l) => <ListingLine key={l.id} l={l} ticked />)}
                {r.listings.length > shownList.length && <li className="pl-1 font-sans text-[13px] text-ink-secondary">{COPY.more(r.listings.length - shownList.length)}</li>}
                <li className="pl-1 font-sans text-[13px] text-ink-secondary">{r.allKind === 'portfolio' ? COPY.andLater : COPY.andLaterPersonal}</li>
              </ul>
            )}
          </Choice>
          <Choice chosen={resource.kind === 'listings'} onChoose={() => setResource({ kind: 'listings', ids: [] })} title={COPY.pick} hint={COPY.pickHint} disabled={!r.listings.length}>
            {resource.kind === 'listings' && (
              <ul className="mt-3 flex flex-col gap-1 border-t border-border pt-3">
                {r.listings.map((l) => (
                  <li key={l.id}>
                    <label className="flex min-h-11 cursor-pointer items-center gap-3">
                      <input type="checkbox" className="h-5 w-5 flex-none accent-[#3A6A55]" checked={pickedIds.includes(l.id)}
                        disabled={!pickedIds.includes(l.id) && pickedIds.length >= MAX_LISTINGS}
                        onChange={(e) => setResource({ kind: 'listings', ids: e.target.checked ? [...pickedIds, l.id] : pickedIds.filter((x) => x !== l.id) })} />
                      <ListingLine l={l} bare />
                    </label>
                  </li>
                ))}
                <li className="pl-1 font-sans text-[13px] text-ink-secondary">{COPY.pickMax}</li>
              </ul>
            )}
          </Choice>
          {r.groups.length > 0 && (
            <Choice chosen={resource.kind === 'groups'} onChoose={() => setResource({ kind: 'groups', ids: [] })} title={COPY.group} hint={COPY.groupHint}>
              {resource.kind === 'groups' && (
                <ul className="mt-3 flex flex-col gap-1 border-t border-border pt-3">
                  {r.groups.map((g) => (
                    <li key={g.id}>
                      <label className="flex min-h-11 cursor-pointer items-center gap-3 font-sans text-[15px] text-ink">
                        <input type="checkbox" className="h-5 w-5 flex-none accent-[#3A6A55]" checked={pickedGroups.includes(g.id)}
                          onChange={(e) => setResource({ kind: 'groups', ids: e.target.checked ? [...pickedGroups, g.id] : pickedGroups.filter((x) => x !== g.id) })} />
                        {g.name}
                      </label>
                    </li>
                  ))}
                </ul>
              )}
            </Choice>
          )}
        </div>
        <Nav onBack={() => setStep(3)} onNext={() => setStep(5)} nextDisabled={!resourceReady(resource)} onCancel={cancel} />
      </Frame>
    )
  }

  // 5 — read and accept. «Aceptación expresa» starts unticked; nothing is sent until it is.
  const lines = summaryLines(buildGrant(modes, resource))
  const groupNames = resource.kind === 'groups' ? detail.resources.groups.filter((g) => resource.ids.includes(g.id)).map((g) => g.name) : []
  const days = options.days || 90
  const until = new Date(Date.now() + days * 86400000).toLocaleDateString('es-PE', { day: 'numeric', month: 'long', timeZone: 'America/Lima' })
  const total = resource.kind === 'all' ? detail.resources.listings.length : 0
  return (
    <Frame provider={pname} step={5} onCancel={cancel} wide>
      <Title>{COPY.reviewTitle}</Title>
      <div className="mt-5 rounded-2xl border border-border bg-white px-4 py-4 shadow-light">
        <p className="font-sans text-[15px] font-medium text-ink">{pname} · {accountName === COPY.doneAccountPersonal ? COPY.personal : accountName}</p>
        <ul className="mt-3 flex flex-col gap-2 font-sans text-[15px] text-ink">
          {lines.map((l) => <SummaryLi key={l.group} icon={GROUP_ROWS.find((r) => r.group === l.group)!.icon}>{l.label}: {l.words}</SummaryLi>)}
          <SummaryLi icon="building">{propertiesLine(detail.resources.allKind, resource, total, groupNames)}</SummaryLi>
          <SummaryLi icon="calendar">{COPY.until(until)}</SummaryLi>
        </ul>
      </div>
      <div className="mt-3 rounded-2xl border border-border bg-white px-4 py-4 shadow-light">
        <h2 className="font-serif text-[20px] font-normal leading-[26px] text-ink">{COPY.beforeTitle}</h2>
        <p className="mt-1 font-sans text-[14px] leading-[20px] text-ink">{COPY.beforeBody(known ? pname : provider.name, provider.company)} {COPY.lasts(days)}</p>
        <div className="mt-1 flex flex-wrap items-center justify-between gap-x-4">
          <Link to={AI_TERMS_PATH} target="_blank" rel="noopener" className="inline-flex min-h-11 items-center font-sans text-[15px] font-medium text-secondary hover:text-green-d">{COPY.seeTerms}</Link>
          <Provisional />
        </div>
      </div>
      <AcceptBox label={COPY.acceptBox(pname)} checked={accepted} onChange={setAccepted} title={COPY.explicit} />
      {problem && <Problem text={problem} reverify={reverify} />}
      <Nav onBack={() => setStep(4)} onNext={() => (limitOn === true ? setLimitStep({ error: null }) : void decide('allow'))} nextLabel={COPY.connect(pname)} nextDisabled={!accepted} busy={busy} onCancel={cancel} />
    </Frame>
  )
}

// ---------------------------------------------------------------------------

function SummaryLi({ icon, children }: { icon: GroupRow['icon'] | 'building' | 'calendar'; children: React.ReactNode }) {
  return (
    <li className="flex items-start gap-2.5">
      {icon === 'building' ? <Building2 className="mt-0.5 h-[18px] w-[18px] flex-none text-secondary" aria-hidden="true" />
        : icon === 'calendar' ? <CalendarDays className="mt-0.5 h-[18px] w-[18px] flex-none text-secondary" aria-hidden="true" />
          : <MiniIcon icon={icon} />}
      <span>{children}</span>
    </li>
  )
}

function SectionLabel({ children }: { children: string }) {
  return <p className="font-sans text-xs font-medium uppercase tracking-wide text-secondary">{children}</p>
}

function Problem({ text, reverify }: { text: string; reverify: boolean }) {
  return (
    <div className="mt-4" role="alert">
      <p className="font-sans text-[15px] text-error-strong">{text}</p>
      {reverify && <Link to="/app/verify?reverify=phone" onClick={() => setReturnUrl(AI_CONSENT_PATH)} className={`${OUTLINE} mt-3`}>{COPY.verifyPhone}</Link>}
    </div>
  )
}

/** The only way to a yes: a box that starts empty and sits apart from the words around it. */
function AcceptBox({ title, label, checked, onChange }: { title: string; label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="mt-3 rounded-2xl border border-border bg-white px-4 py-4 shadow-light">
      <p className="font-sans text-xs font-medium uppercase tracking-wide text-ink-secondary">{title}</p>
      <label className="mt-2 flex min-h-11 cursor-pointer items-start gap-3">
        <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="mt-0.5 h-6 w-6 flex-none accent-[#3A6A55]" />
        <span className="font-sans text-[14px] leading-[20px] text-ink">{label}</span>
      </label>
    </div>
  )
}

function Choice({ chosen, onChoose, title, hint, disabled = false, children }: {
  chosen: boolean; onChoose: () => void; title: string; hint?: string; disabled?: boolean; children?: React.ReactNode
}) {
  return (
    <div className={`rounded-2xl bg-white px-4 py-3 shadow-light ${chosen ? 'inset-ring-[1.5px] inset-ring-secondary' : 'border border-border'} ${disabled ? 'opacity-60' : ''}`}>
      <button type="button" role="radio" aria-checked={chosen} disabled={disabled} onClick={onChoose}
        className="flex min-h-11 w-full items-center gap-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary rounded-xl">
        <Dot on={chosen} />
        <span className="min-w-0">
          <span className="block font-sans text-[15px] font-medium text-ink">{title}</span>
          {hint && <span className="block font-sans text-[13px] text-ink-secondary">{hint}</span>}
        </span>
      </button>
      {children}
    </div>
  )
}

function Dot({ on }: { on: boolean }) {
  return (
    <span aria-hidden="true" className={`flex h-5 w-5 flex-none items-center justify-center rounded-full ${on ? 'bg-secondary' : 'inset-ring-2 inset-ring-[#CFCFCF]'}`}>
      {on && <span className="h-2 w-2 rounded-full bg-white" />}
    </span>
  )
}

function AccountChoice({ account, chosen, onChoose, userName }: { account: AccountInfo; chosen: boolean; onChoose: () => void; userName: string }) {
  const company = account.kind === 'inmobiliaria'
  const title = company ? (account.name ?? 'Inmobiliaria') : COPY.personal
  const hint = company ? (account.role === 'admin' ? COPY.adminHint : COPY.asesorHint) : `${userName ? `${userName} · ` : ''}${COPY.personalHint.toLowerCase().replace(/^./, (c) => c.toLowerCase())}`
  return (
    <button type="button" role="radio" aria-checked={chosen} onClick={onChoose}
      className={`flex min-h-[68px] w-full items-center gap-3 rounded-2xl bg-white px-4 py-3 text-left shadow-light focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary ${chosen ? 'inset-ring-[1.5px] inset-ring-secondary' : 'border border-border'}`}>
      <Dot on={chosen} />
      <span className="flex h-10 w-10 flex-none items-center justify-center rounded-xl bg-green-soft text-secondary" aria-hidden="true">
        {company ? <Building2 className="h-5 w-5" /> : <User className="h-5 w-5" />}
      </span>
      <span className="min-w-0">
        <span className="block font-sans text-[15px] font-medium text-ink">{title}</span>
        <span className="block font-sans text-[13px] leading-[18px] text-ink-secondary">{hint}</span>
      </span>
    </button>
  )
}

function ListingLine({ l, bare = false, ticked = false }: { l: { title: string; price: string | null; photoKey: string | null }; bare?: boolean; ticked?: boolean }) {
  const line = (
    <>
      {ticked && <span aria-hidden="true" className="flex h-5 w-5 flex-none items-center justify-center rounded-md bg-secondary text-white"><Check className="h-3.5 w-3.5" strokeWidth={3} /></span>}
      <span className="flex h-10 w-10 flex-none items-center justify-center overflow-hidden rounded-lg bg-green-soft text-secondary" aria-hidden="true">
        {l.photoKey ? <img src={cardPhoto(l.photoKey)} alt="" className="h-full w-full object-cover" loading="lazy" /> : <Building2 className="h-5 w-5" />}
      </span>
      <span className="min-w-0">
        <span className="block truncate font-sans text-[14px] font-medium text-ink">{l.title}</span>
        {l.price && <span className="block font-sans text-[13px] text-ink-secondary">{l.price}</span>}
      </span>
    </>
  )
  return bare ? <span className="flex min-w-0 items-center gap-3">{line}</span> : <li className="flex items-center gap-3">{line}</li>
}

/** Step 1: who is asking, and how she enters. Signed in already, it shows only «Continuar». */
function Step1({ provider, known, info, phoneAccount, cancel, email, onContinue, onOther }: {
  provider: Provider; known: boolean; info: RequestInfo; phoneAccount: boolean | 'loading'
  cancel: () => void; email: string | null; onContinue?: () => void; onOther?: () => void
}) {
  const navigate = useNavigate()
  const pname = provider.name
  // The sign-in is the site's own (every rule of «Entra a Oqupa» holds: terms, email confirmed, phone); it
  // brings her back to this page, where the request is remembered for the 30 minutes the server honours it.
  function enter(email_: boolean) {
    setReturnUrl(AI_CONSENT_PATH)
    if (phoneAccount === true) navigate(entrarUrl(AI_CONSENT_PATH) + (email_ ? '&correo=1' : ''))
    else navigate('/app/login')
  }
  return (
    <Frame provider={pname} step={1} onCancel={cancel}>
      <div className="flex items-center gap-2" aria-hidden="true">
        <span className="rounded-xl bg-white px-3 py-2 font-sans text-sm font-bold text-ink shadow-light">{pname}</span>
        <span className="text-ink-tertiary">⇄</span>
        <span className="rounded-xl bg-white px-3 py-2 font-sans text-sm font-bold text-ink shadow-light">Oqupa</span>
      </div>
      <h1 className="mt-4 font-serif text-[26px] font-normal leading-[32px] text-ink sm:text-[28px]">{COPY.wantsTo(pname)}</h1>
      {!known && <p className="mt-2 font-sans text-[15px] text-ink">{COPY.unverified(info.clientName || 'sin nombre')}</p>}
      <div className="mt-4 rounded-2xl border border-border bg-white px-4 py-4 shadow-light">
        <h2 className="font-serif text-[18px] font-normal leading-[24px] text-ink">{COPY.controlTitle}</h2>
        <p className="mt-1 font-sans text-[14px] leading-[20px] text-ink">{COPY.controlBody}</p>
      </div>
      {email === null ? (
        <>
          <p className="mt-5 font-sans text-xs font-medium uppercase tracking-wide text-ink-secondary">{COPY.signInLabel}</p>
          <div className="mt-2 flex flex-col gap-3">
            <button type="button" className="flex h-12 w-full items-center justify-center rounded-full bg-white font-sans text-base font-medium text-ink inset-ring-[1.5px] inset-ring-[#CFCFCF] hover:bg-cream-strong" onClick={() => enter(false)}>{COPY.google}</button>
            <button type="button" className="flex h-12 w-full items-center justify-center rounded-full bg-[#1A1A1A] font-sans text-base font-medium text-white hover:bg-black" onClick={() => enter(false)}>{COPY.apple}</button>
            <button type="button" className={QUIET + ' self-center'} onClick={() => enter(true)}>{COPY.email}</button>
          </div>
        </>
      ) : (
        <>
          <p className="mt-5 font-sans text-sm text-ink-secondary">{COPY.signedInAs(email)}</p>
          <div className="mt-3 flex flex-col items-center gap-1">
            <button type="button" className={PRIMARY} onClick={onContinue}>{COPY.next}</button>
            <button type="button" className={QUIET} onClick={onOther}>{COPY.otherAccount}</button>
          </div>
        </>
      )}
    </Frame>
  )
}
