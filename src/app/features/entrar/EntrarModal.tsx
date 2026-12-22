import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import Modal from '@/app/components/ui/Modal'
import { authService } from '@/services/authService'
import { useAuthStore } from '@/stores/authStore'
import { getSocialSignInError } from '@/lib/authErrors'
import { isTermsRequired } from '@/lib/termsAcceptance'
import { accountCreation } from '@/lib/accountCreation'
import { setReturnUrl } from '@/lib/utils'
import { refreshStoredProfile } from '@/app/features/auth/lib/createEmailAccount'
import { CONTACT_GATE_STEPS, logContactMilestone, pendingContactErrand } from '@/app/features/listings/contactFunnel'
import TermsLine from '@/app/features/auth/components/TermsLine'
import NewAccountTermsSheet from '@/app/features/auth/components/NewAccountTermsSheet'
import { useEntrarStore, type EntrarClose, type EntrarContact, type EntrarStart } from './entrarStore'
import { landingAfterEntrar } from './webAccount'
import { useEmailSignIn } from './emailSignIn'
import EmailSignInPanel, { type EmailSignInPanelHandle, type EmailPanelView } from './EmailSignInPanel'
import SignUpPanel, { type SignUpPanelHandle, type SignUpView } from './SignUpPanel'
import { SIGNUP_COPY, SIGNUP_TOTAL_STEPS, landingAfterSignUp, useEmailSignUp } from './emailSignUp'
import { EMAIL_CHANGE_COPY } from '@/lib/emailChange'
import { CONTACT_STATES_COPY } from '@/app/features/contact/contactPathStates'
import { usePhoneContact } from '@/app/features/phoneContact/phoneContact'
import logo from '@/assets/images/Oqupa_FullLogo_multicolor.webp'
import PhoneFrame from '@/app/features/phoneAccount/PhoneFrame'

type Provider = 'google' | 'apple'

// The two provider buttons share one shape; only the colours differ (root
// CLAUDE.md: "Google and Apple as matching buttons, email as a link"), as the
// app's OqupaButton.google / .apple.
const PROVIDER_SHAPE =
  'flex h-12 w-full items-center justify-center gap-3 rounded-full font-sans text-base transition-colors disabled:opacity-60 focus:outline-none focus-visible:ring-2 focus-visible:ring-secondary focus-visible:ring-offset-2'

// m-w-gate draws the two provider buttons in sentence case, medium weight.
const PHONE_GATE_LABEL = ' font-medium'
const PROVIDER_LABEL = ' font-bold uppercase tracking-[1px]'

/**
 * DISC-11 (W-C1) — "Entra a Oqupa" over the page the person is on: Google,
 * Apple, then "Continuar con correo". Exactly the sign-in page's rules:
 * - a new Google/Apple account stops at the terms sheet (clickwrap), held
 *   meanwhile so nothing gives it a profile without the acceptance;
 * - a finished account (email confirmed, name, phone confirmed) stays on this
 *   page; anything else goes through the steps at /app/verify, which bring it
 *   back here. Email confirmation is never skipped.
 * Email opens the sign-in page with this page as the way back.
 */
export interface EntrarPageMode {
  /** Where a sign-in goes on to (always an address inside the site). */
  returnTo: string
  /** Where × and «Ahora no» go. */
  dismissTo: string
  /** The Tú page's card: Google and Apple only; the email steps are their own pages. */
  inline?: boolean
  startOn?: 'providers' | 'email' | 'signup'
}

/** The words under «Entra a Oqupa» (concept L43). */
const PAGE_BODY = 'Para guardar, contactar y publicar. Mirar el mapa no necesita cuenta.'
const CARD_BODY = 'Para guardar, contactar y publicar.'

/**
 * VAR-04: with `page`, the same sign-in as a page at phone width (m-w-signin,
 * m-w-google, m-w-email, m-w-signup, m-w-verifyemail) instead of a window over
 * another page. Every rule below is the window's, unchanged; only the frame
 * and the way back differ, and Google goes by redirect.
 */
export default function EntrarModal({ page }: { page?: EntrarPageMode } = {}) {
  const store = useEntrarStore()
  const pageOpener = useMemo<EntrarContact | null>(
    () => (page ? { title: 'Entra a Oqupa', body: page.inline ? CARD_BODY : PAGE_BODY, returnTo: page.returnTo, purpose: 'join' } : null),
    [page?.returnTo, page?.inline], // eslint-disable-line react-hooks/exhaustive-deps
  )
  const pageStart: EntrarStart | null = page?.startOn === 'signup' ? { view: 'signup' } : null
  const pageNavigate = useNavigate()
  const isOpen = page ? true : store.isOpen
  const opener = page ? pageOpener : store.contact
  const start = page ? pageStart : store.start
  const pageReturnTo = page?.returnTo
  const pageDismissTo = page?.dismissTo
  const pageClose = useCallback(
    (how: EntrarClose = 'dismissed') => {
      if (how === 'dismissed') pageNavigate(pageDismissTo ?? '/tu', { replace: true })
      else if (how === 'signed-in') pageNavigate(pageReturnTo ?? '/tu', { replace: true })
    },
    [pageNavigate, pageDismissTo, pageReturnTo],
  )
  const closeEntrar = page ? pageClose : store.closeEntrar
  // GAP-03 (D16): PUBLICAR opens the same window with its own words.
  const publishing = opener?.purpose === 'publish' || opener?.purpose === 'join'
  // ONB-02b (C61): a guest's ♡ opens it as «Entra para guardar».
  const saving = opener?.purpose === 'save'
  const contact = publishing || saving ? null : opener
  // VAR-08 (switch phoneContact): the contact gate on a phone is the drawn bottom sheet (m-w-gate).
  const phoneGate = usePhoneContact() && contact !== null
  const location = useLocation()
  const navigate = useNavigate()
  const { firebaseUser, user, isLoading } = useAuthStore()
  // DISC-21: from the contact gate, the way back is the listing with the intent.
  const here = opener?.returnTo ?? location.pathname + location.search
  // Kept past the close: the landing decision runs after the window closes.
  const contactRef = useRef(contact)
  const publishRef = useRef(publishing ? opener : null)
  const saveRef = useRef(saving ? opener : null)
  if (isOpen) {
    contactRef.current = contact
    publishRef.current = publishing ? opener : null
    saveRef.current = saving ? opener : null
  }

  const [busy, setBusy] = useState<Provider | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [termsFor, setTermsFor] = useState<{ provider: Provider; email: string | null; errand: ReturnType<typeof pendingContactErrand> } | null>(null)
  const [finishing, setFinishing] = useState(false)
  // A declined sign-in being undone: nothing starts another meanwhile (review round 1, L5).
  const [declining, setDeclining] = useState(false)
  // The uid just signed in here, until the store has read its profile.
  const [signedIn, setSignedIn] = useState<string | null>(null)
  // ONB-02 (switch webEmailSignIn): «Usar mi correo» opens the email step in
  // this same window (w-email) instead of leaving for the sign-in page.
  // VAR-04: the page IS the email step's own page, whatever the window's switch says.
  const emailInWindow = useEmailSignIn() || Boolean(page)
  const [view, setView] = useState<'providers' | 'email' | 'signup'>('providers')
  const emailPanel = useRef<EmailSignInPanelHandle>(null)
  // ONB-03 (switch webEmailSignUp): «Crear cuenta» opens the three steps in
  // this same window (w-signup … w-verifyemail-change).
  const signUpInWindow = useEmailSignUp() || Boolean(page)
  const signUpPanel = useRef<SignUpPanelHandle>(null)
  const [signUpStep, setSignUpStep] = useState<SignUpView>('form')
  const [signUpStart, setSignUpStart] = useState<{ email: string; startOn: 'form' | 'verify'; key: number; gate?: boolean }>({ email: '', startOn: 'form', key: 0 })
  // ONB-04 (w-verifygate): Contactar with the email not confirmed opens step 3 as the gate.
  const gate = view === 'signup' && signUpStart.gate === true
  // What the email step opens with when another view hands over to it.
  const [emailStart, setEmailStart] = useState<{ email: string; notice: string | null; startOn: EmailPanelView; key: number }>({ email: '', notice: null, startOn: 'email', key: 0 })

  // Leaving (closing the page, navigating away) with a sign-in held for the
  // terms is a "no": undone, never left half made — as the sign-in page.
  const held = useRef(false)
  held.current = termsFor !== null
  const finishingRef = useRef(false)
  finishingRef.current = finishing
  useEffect(() => () => {
    if (!held.current || finishingRef.current) return
    void authService.abandonNewSocialAccount().catch(() => {}).finally(() => accountCreation.end())
  }, [])

  // Every opening starts clean, on Google and Apple — or, ONB-03, straight on
  // Crear cuenta when the opener asked for it.
  useEffect(() => {
    if (isOpen) {
      setError(null)
      if (start) {
        openSignUp(start.email ?? '', start.view === 'signup' ? 'form' : 'verify', start.view === 'verify-gate')
      } else if (page?.startOn === 'email') {
        openEmail('')
      } else {
        setView('providers')
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen])

  // Decide once the store has this account's profile (or knows it has none).
  useEffect(() => {
    if (!signedIn || isLoading || firebaseUser?.uid !== signedIn) return
    setSignedIn(null)
    const fromContact = contactRef.current
    const fromPublish = publishRef.current
    const fromSave = saveRef.current
    const back = fromContact?.returnTo ?? fromPublish?.returnTo ?? fromSave?.returnTo ?? here
    // ONB-02b: saving needs an account, not a phone (C61; the phone is asked
    // at contact or publish). Email and name still go through the steps.
    if (landingAfterEntrar(firebaseUser, user, { phoneOverPage: Boolean(fromContact || fromSave) }) === 'verify') {
      // Leaving for the steps: the page behind must not carry on meanwhile (DISC-21 r2 #2).
      closeEntrar('steps')
      setReturnUrl(back)
      navigate('/app/verify')
    } else {
      closeEntrar('signed-in')
      // D16: «Al entrar va directo al paso 1».
      if (fromPublish) navigate(fromPublish.returnTo)
    }
  }, [signedIn, isLoading, firebaseUser, user, here, navigate, closeEntrar])

  // VAR-04: coming back from Google. Finished here, on the page that started
  // it: an existing account signs in, a new one stops at the terms sheet,
  // exactly as after the popup.
  const redirectTried = useRef(false)
  useEffect(() => {
    if (!page || redirectTried.current || !authService.redirectReturning()) return
    redirectTried.current = true
    void (async () => {
      let holding = false
      setBusy('google')
      try {
        const signed = await authService.completeGoogleRedirect()
        if (signed) setSignedIn(signed.uid)
      } catch (err) {
        if (isTermsRequired(err)) {
          holding = true
          setTermsFor({ provider: 'google', email: err.email, errand: null })
          return
        }
        const info = getSocialSignInError(err)
        if (info) setError(info.message)
      } finally {
        if (!holding) accountCreation.end()
        setBusy(null)
      }
    })()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function onProvider(provider: Provider) {
    if (busy || termsFor || declining) return
    setError(null)
    setBusy(provider)
    // From the contact gate the errand starts now; nothing is stored unless the person leaves.
    // Publishing (D16) is no contact errand: nothing counted in the contact funnel.
    const errand = contact ? { at: Date.now() } : publishing || saving ? null : pendingContactErrand()
    accountCreation.begin()
    let holding = false
    try {
      if (page && provider === 'google') {
        // VAR-04: by redirect. The page leaves for Google and comes back to
        // this same page, which finishes it below; nothing runs after this.
        holding = true
        await authService.startGoogleRedirect()
        return
      }
      const signed = provider === 'google' ? await authService.signInWithGoogle() : await authService.signInWithApple()
      logContactMilestone(CONTACT_GATE_STEPS.signedIn, errand)
      setSignedIn(signed.uid)
    } catch (err) {
      if (isTermsRequired(err)) {
        holding = true
        setTermsFor({ provider, email: err.email, errand })
        return
      }
      const info = getSocialSignInError(err)
      if (info) setError(info.message)
    } finally {
      if (!holding) accountCreation.end()
      setBusy(null)
    }
  }

  async function onTermsAccepted() {
    const pending = termsFor
    if (!pending || finishing) return
    setFinishing(true)
    try {
      const created = await authService.finishNewSocialAccount()
      logContactMilestone(CONTACT_GATE_STEPS.signedIn, pending.errand)
      await refreshStoredProfile()
      setSignedIn(created.uid)
    } catch (err) {
      await authService.abandonNewSocialAccount().catch(() => {})
      setError(getSocialSignInError(err)?.message ?? 'No pudimos crear tu cuenta. Inténtalo de nuevo.')
    } finally {
      setFinishing(false)
      setTermsFor(null)
      accountCreation.end()
    }
  }

  async function onTermsDeclined() {
    if (!termsFor || finishing) return
    setDeclining(true)
    setTermsFor(null)
    try {
      await authService.abandonNewSocialAccount()
    } catch {
      // Signed out or not, nothing was created.
    } finally {
      accountCreation.end()
      setDeclining(false)
    }
  }

  // ONB-02: signed in with email and password in this window — the same
  // landing as Google and Apple (an unfinished account goes through the steps).
  function onEmailSignedIn(uid: string) {
    const errand = contact ? { at: Date.now() } : publishing || saving ? null : pendingContactErrand()
    logContactMilestone(CONTACT_GATE_STEPS.signedIn, errand)
    setSignedIn(uid)
  }

  function openSignUp(email: string, startOn: 'form' | 'verify' = 'form', asGate = false) {
    setError(null)
    setSignUpStep(startOn === 'verify' ? 'verify' : 'form')
    setSignUpStart((s) => ({ email, startOn, key: s.key + 1, gate: asGate }))
    setView('signup')
  }

  function openEmail(email: string, opts: { notice?: string | null; startOn?: EmailPanelView } = {}) {
    setError(null)
    setEmailStart((s) => ({ email, notice: opts.notice ?? null, startOn: opts.startOn ?? 'email', key: s.key + 1 }))
    setView('email')
  }

  // ONB-03: the email is confirmed. The phone is asked only at contact or
  // publish (batch A): from the contact gate the listing asks for it over
  // itself; from PUBLICAR she goes on to publishing; otherwise she stays.
  function onSignUpConfirmed() {
    const errand = contact ? { at: Date.now() } : publishing || saving ? null : pendingContactErrand()
    logContactMilestone(CONTACT_GATE_STEPS.emailVerified, errand)
    const fromPublish = publishRef.current
    closeEntrar('signed-in')
    if (fromPublish && landingAfterSignUp(fromPublish) === 'publish') navigate(fromPublish.returnTo)
  }

  // ONB-02: «Crear cuenta» leaves for creating an account, with this page as
  // the way back. The address typed travels in the page state, never in the
  // address bar. ONB-03: with webEmailSignUp on, it opens in this window.
  function onCreateAccount(email: string | null) {
    if (signUpInWindow) {
      openSignUp(email ?? '')
      return
    }
    setReturnUrl(here)
    closeEntrar('left')
    navigate('/app/register', email ? { state: { email } } : undefined)
  }

  function onEmail() {
    if (page?.inline) {
      // The Tú card: the email steps are their own page, with Tú as the way back.
      navigate(`/entrar?volver=${encodeURIComponent(page.returnTo)}&correo=1`)
      return
    }
    if (emailInWindow) {
      openEmail('')
      return
    }
    setReturnUrl(here)
    closeEntrar('left')
    navigate('/app/login?correo=1')
  }

  const signUpNumber = signUpStep === 'form' ? 1 : signUpStep === 'name' ? 2 : 3
  const onBack =
    view === 'email' ? () => emailPanel.current?.back()
      : view === 'signup' && signUpStep !== 'verify' ? () => signUpPanel.current?.back()
      : undefined

  const content = (
view === 'signup' ? (
          <SignUpPanel
            key={signUpStart.key}
            ref={signUpPanel}
            initialEmail={signUpStart.email}
            startOn={signUpStart.startOn}
            gate={signUpStart.gate}
            onStepChange={setSignUpStep}
            onBack={() => openEmail('')}
            onSignIn={(email) => openEmail(email ?? '')}
            onForgot={(email) => openEmail(email, { startOn: 'forgot' })}
            onConfirmed={onSignUpConfirmed}
            onNotNow={() => closeEntrar()}
            onSessionEnded={(newEmail) => openEmail(newEmail ?? '', { notice: newEmail ? EMAIL_CHANGE_COPY.changedSignIn : null })}
          />
        ) : view === 'email' ? (
          <EmailSignInPanel
            key={emailStart.key}
            ref={emailPanel}
            initialEmail={emailStart.email}
            notice={emailStart.notice}
            startOn={emailStart.startOn}
            onSignedIn={onEmailSignedIn}
            onCreateAccount={onCreateAccount}
            onBack={() => setView('providers')}
          />
        ) : (
        <>
        {/* Concept C1: the multicolour logo heads the window; the phone gate is drawn without it (m-w-gate). */}
        {!phoneGate && !page && <img src={logo} alt="Oqupa" className="mb-3 h-7 w-auto" />}
        {!phoneGate && <h2 className={`font-serif font-normal leading-tight text-text-primary ${page?.inline ? 'text-[20px]' : 'text-[28px]'}`}>{opener?.title ?? 'Entra a Oqupa'}</h2>}
        {opener ? (
          // Concept B7 / D16: the gate's one line, nothing more.
          <p className={`${phoneGate ? 'mt-0' : 'mt-1.5'} font-sans text-base text-text-secondary`}>{opener.body}</p>
        ) : (
          <p className="mt-1.5 font-sans text-base text-text-secondary">
            Para guardar, seguir, contactar y publicar. Mirar el mapa no necesita cuenta.
          </p>
        )}
        <div className="mt-6 space-y-3">
          <button
            type="button"
            onClick={() => onProvider('google')}
            disabled={busy !== null || declining}
            className={`${PROVIDER_SHAPE}${phoneGate || page ? PHONE_GATE_LABEL : PROVIDER_LABEL} bg-white text-ink inset-ring-[1.5px] inset-ring-separator hover:bg-cream-strong`}
          >
            <GoogleMark />
            {busy === 'google' ? 'Entrando…' : 'Continuar con Google'}
          </button>
          <button
            type="button"
            onClick={() => onProvider('apple')}
            disabled={busy !== null || declining}
            className={`${PROVIDER_SHAPE}${phoneGate || page ? PHONE_GATE_LABEL : PROVIDER_LABEL} bg-ink text-white hover:bg-[color-mix(in_srgb,var(--color-ink)_85%,white)]`}
          >
            <AppleMark />
            {busy === 'apple' ? 'Entrando…' : 'Continuar con Apple'}
          </button>
          <button
            type="button"
            onClick={onEmail}
            disabled={busy !== null || declining}
            className="flex min-h-12 w-full items-center justify-center font-sans text-base font-medium text-secondary hover:text-secondary-hover focus:outline-none focus-visible:underline disabled:opacity-60"
          >
            {emailInWindow ? 'Usar mi correo' : 'Continuar con correo'}
          </button>
        </div>
        {error && <p role="alert" className="mt-3 text-sm text-error-strong">{error}</p>}
        {/* D16 draws the publishing gate with no terms line; C61 the saving one. */}
        {!publishing && !saving && !phoneGate && !page && <TermsLine />}
        </>
        )
  )
  const frameTitle = view === 'email' ? 'Entrar' : view === 'signup' ? 'Crear cuenta' : undefined

  return (
    <>
      {page && !page.inline ? (
        <PhoneFrame
          ariaLabel={view === 'email' ? 'Entra con tu correo' : view === 'signup' ? SIGNUP_COPY.title : 'Entra a Oqupa'}
          title={frameTitle}
          bare={view === 'providers'}
          tabs={view === 'providers'}
          // ← on the email page and the first two steps; step 3 has × (= «Ahora no», the account stays).
          onBack={onBack}
          onClose={view === 'signup' && signUpStep === 'verify' ? () => closeEntrar() : undefined}
          step={view === 'signup' && !gate ? { n: signUpNumber, total: SIGNUP_TOTAL_STEPS } : undefined}
        >
          {content}
        </PhoneFrame>
      ) : page ? content : (
      <Modal
        isOpen={isOpen}
        // ONB-03: on step 3 the (x) is «Ahora no» — the account stays. Never while it is being created.
        onClose={() => { if (!busy && !finishing && !declining && !signUpPanel.current?.busy()) closeEntrar() }}
        ariaLabel={view === 'email' ? 'Entra con tu correo' : gate ? CONTACT_STATES_COPY.gateTitle : view === 'signup' ? SIGNUP_COPY.title : opener?.title ?? 'Entra a Oqupa'}
        onBack={onBack}
        // The gate (C61) is drawn with no step count.
        step={view === 'signup' && !gate ? { n: signUpNumber, total: SIGNUP_TOTAL_STEPS } : undefined}
        // Step 2's four fields sit two by two, as drawn.
        size={view === 'signup' && signUpStep === 'name' ? 'lg' : 'md'}
        placement="sheet"
        // m-w-gate: the title sits on the close row, under the grab bar.
        title={phoneGate && view === 'providers' ? contact?.title : undefined}
        grabber={phoneGate && view === 'providers'}
        dataAttributes={{ 'data-sheet': 'entrar' }}
      >
        {content}
      </Modal>
      )}
      <NewAccountTermsSheet
        open={termsFor !== null}
        email={termsFor?.email ?? null}
        busy={finishing}
        onContinue={onTermsAccepted}
        onCancel={onTermsDeclined}
      />
    </>
  )
}

function GoogleMark() {
  return (
    <svg className="h-5 w-5 shrink-0" viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2A12 12 0 0 1 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3a12 12 0 0 1-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  )
}

function AppleMark() {
  return (
    <svg className="h-5 w-[17px] shrink-0" viewBox="0 0 17 20" fill="currentColor" aria-hidden="true">
      <path d="M14 10.6c0-2.6 2.1-3.8 2.2-3.9-1.2-1.8-3.1-2-3.7-2-1.6-.2-3.1.9-3.9.9s-2-.9-3.4-.9C3.5 4.8 1.9 5.8 1 7.4c-1.9 3.2-.5 8 1.3 10.6.9 1.3 1.9 2.7 3.3 2.6 1.3-.1 1.8-.8 3.4-.8s2 .8 3.4.8 2.3-1.3 3.2-2.6c1-1.5 1.4-2.9 1.4-3-.1 0-2.9-1.1-3-4.4zM11.4 3c.7-.9 1.2-2 1.1-3.2-1 0-2.3.7-3 1.6-.7.8-1.3 2-1.1 3.1 1.1.1 2.3-.6 3-1.5z" />
    </svg>
  )
}
