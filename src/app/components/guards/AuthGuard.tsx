import { Navigate, useLocation } from 'react-router-dom'
import { useAuthStore } from '@/stores/authStore'
import { Spinner } from '@/app/components/ui'
import { loginUrlAfterEmailChange, pendingEmailChange } from '@/lib/emailChange'
import { usePhoneAccountState, entrarUrl } from '@/app/features/phoneAccount/phoneAccount'
import { usePhoneWidth } from '@/app/components/shell/phoneShell'

interface AuthGuardProps {
  children: React.ReactNode
  /** STU-UX-NAV: what shows while the session is read (the app shell's shape, so it paints at once); the bare spinner by default. */
  waiting?: React.ReactNode
}

export default function AuthGuard({ children, waiting }: AuthGuardProps) {
  const { firebaseUser, isLoading, isInitialized } = useAuthStore()
  const location = useLocation()
  // VAR-04 (switch phoneAccount): at phone width the protected link goes to /entrar and back.
  const phoneAccount = usePhoneAccountState()
  const phoneWidth = usePhoneWidth()
  const entrarPage = phoneAccount === true && phoneWidth

  // A signed-out person is not sent anywhere until the switch has been read: deciding
  // early sent phones to the old sign-in, which did not bring them back (QA 2026-12-23).
  const waitingForSwitch = !firebaseUser && phoneAccount === 'loading'

  if (!isInitialized || isLoading || waitingForSwitch) {
    if (waiting !== undefined) return <>{waiting}</>
    return (
      <div className="flex flex-1 items-center justify-center">
        <Spinner size="lg" />
      </div>
    )
  }

  if (!firebaseUser) {
    // Someone waiting on the email step who just confirmed a corrected address
    // ("Cámbialo"): that confirmation ended the session. Say so, with the new
    // email filled in, instead of a bare sign-in screen.
    const changedTo = location.pathname === '/app/verify' ? pendingEmailChange() : null
    if (changedTo) return <Navigate to={loginUrlAfterEmailChange(changedTo)} replace />
    if (entrarPage && location.pathname !== '/app/verify') return <Navigate to={entrarUrl(location.pathname + location.search)} replace />
    return <Navigate to="/app/login" state={{ from: location }} replace />
  }

  return <>{children}</>
}
