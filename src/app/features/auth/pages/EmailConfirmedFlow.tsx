import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { CircleCheck, Link2Off } from 'lucide-react'
import { authService } from '@/services/authService'
import { useAuthStore } from '@/stores/authStore'
import Button from '@/app/components/ui/Button'
import { SIGNUP_COPY as C, firstNameOf } from '@/app/features/entrar/emailSignUp'
import { useEntrarStore } from '@/app/features/entrar/entrarStore'
import { usePhoneAccount } from '@/app/features/phoneAccount/phoneAccount'
import { usePhoneWidth } from '@/app/components/shell/phoneShell'
import { getPlatform } from '@/lib/utils'
import { APP_STORE_URL } from '@/lib/appStoreLinks'

type State = { kind: 'checking' } | { kind: 'ok'; email: string } | { kind: 'expired' }

const MAP = '/explorar'

/**
 * ONB-03 — the page the confirmation link opens (oqupa.com/confirmar) as batch
 * A draws it: «Correo confirmado», greeting her by the first name when this
 * browser is signed in as her, IR AL MAPA and the two small lines (w-emailok);
 * a used, replaced or expired link reads «Este enlace ya no sirve» with
 * ENTRAR (w-emailok-expired).
 *
 * Only an email-confirmation code is applied here (checkEmailVerificationCode
 * refuses any other kind, PUB-11 review r2 #4). The window that asked for the
 * link — in this tab, another tab or on the phone — moves on by itself.
 */
export default function EmailConfirmedFlow({ oobCode }: { oobCode: string | null }) {
  const navigate = useNavigate()
  const { firebaseUser, user, refreshFirebaseUser } = useAuthStore()
  const [state, setState] = useState<State>({ kind: 'checking' })
  // VAR-04 (m-w-emailok-ios): an iPhone that opens the link after the account was made in the app.
  const phoneAccount = usePhoneAccount()
  const phoneWidth = usePhoneWidth()
  const iosApp = phoneAccount && phoneWidth && getPlatform() === 'ios'

  useEffect(() => {
    let cancelled = false
    async function confirm() {
      if (!oobCode) {
        setState({ kind: 'expired' })
        return
      }
      try {
        const email = await authService.checkEmailVerificationCode(oobCode)
        await authService.applyEmailVerificationCode(oobCode)
        if (!cancelled) setState({ kind: 'ok', email })
      } catch {
        // A used link reads the same as an expired one: the likeliest reason
        // it is used is that she already opened it.
        if (!cancelled) setState({ kind: 'expired' })
      }
    }
    void confirm()
    return () => {
      cancelled = true
    }
  }, [oobCode])

  // Signed in here as the account just confirmed: this browser learns it at
  // once (the rules read the token's claim). Nobody else's session is touched.
  const mine = state.kind === 'ok' && Boolean(firebaseUser?.email) &&
    firebaseUser!.email!.toLowerCase() === state.email.toLowerCase()
  const refreshed = useRef(false)
  useEffect(() => {
    if (!mine || refreshed.current) return
    refreshed.current = true
    void (async () => {
      try {
        await refreshFirebaseUser()
        await authService.refreshSession()
      } catch {
        // The next request refreshes it anyway.
      }
    })()
  }, [mine, refreshFirebaseUser])

  function onEnter() {
    navigate(MAP)
    if (!firebaseUser) {
      useEntrarStore.getState().openEntrar()
    } else if (!firebaseUser.emailVerified) {
      // Signed in, not confirmed: straight to «Revisa tu correo», where REENVIAR is.
      useEntrarStore.getState().openEntrarAt({ view: 'verify-email' })
    }
  }

  if (state.kind === 'checking') {
    return (
      <div className="flex flex-1 items-center justify-center px-4 py-12">
        <p className="text-base text-text-secondary">{C.checking}</p>
      </div>
    )
  }

  return (
    <div className="flex flex-1 justify-center px-4 py-8 sm:py-16">
      <div className="w-full max-w-[500px] self-start sm:rounded-2xl sm:bg-white sm:p-9 sm:shadow-large">
        {state.kind === 'ok' ? (
          <div>
            <div className="flex flex-col items-center gap-2.5 text-center">
              <div className="flex h-[76px] w-[76px] items-center justify-center rounded-full bg-green-soft">
                <CircleCheck className="h-10 w-10 text-secondary" strokeWidth={1.8} aria-hidden="true" />
              </div>
              <h1 className="font-serif text-[32px] font-normal leading-tight text-ink">{C.okTitle}</h1>
              <p className="text-pretty font-sans text-base text-ink-secondary">{iosApp && !mine ? C.okBodyApp : C.okBody(mine ? firstNameOf(user?.name) : null)}</p>
            </div>
            {iosApp && !mine ? (
              <>
                <a
                  href={APP_STORE_URL}
                  className="mt-6 inline-flex h-12 w-full items-center justify-center rounded-full bg-secondary font-sans text-base font-bold uppercase tracking-[1px] text-white transition-colors hover:bg-green-d focus:outline-none focus-visible:ring-2 focus-visible:ring-secondary focus-visible:ring-offset-2"
                >
                  {C.openApp}
                </a>
                <button type="button" onClick={() => navigate(MAP)} className="mt-3 flex min-h-12 w-full items-center justify-center font-sans text-base font-medium text-secondary hover:text-secondary-hover focus:outline-none focus-visible:underline">
                  {C.stayOnWeb}
                </button>
              </>
            ) : (
              <>
                <Button type="button" variant="main" className="mt-6 w-full" onClick={() => navigate(MAP)}>{C.toMap}</Button>
                <p className="mt-4 text-balance text-center font-sans text-sm text-ink-secondary">{C.okApp}</p>
                <p className="mt-1.5 text-balance text-center font-sans text-sm text-ink-secondary">{C.okPhone}</p>
              </>
            )}
          </div>
        ) : (
          <div>
            <div className="flex flex-col items-center gap-2.5 text-center">
              <div className="flex h-[76px] w-[76px] items-center justify-center rounded-full bg-surface-muted">
                <Link2Off className="h-[38px] w-[38px] text-ink-secondary" strokeWidth={1.8} aria-hidden="true" />
              </div>
              <h1 className="font-serif text-[32px] font-normal leading-tight text-ink">{C.expiredTitle}</h1>
              <p className="text-pretty font-sans text-base text-ink-secondary">{C.expiredBody}</p>
            </div>
            <Button type="button" variant="main" className="mt-6 w-full" onClick={onEnter}>{C.expiredEnter}</Button>
          </div>
        )}
      </div>
    </div>
  )
}
