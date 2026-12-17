import { useEffect, useState } from 'react'
import { Link, Navigate, NavLink, useLocation, useNavigate } from 'react-router-dom'
import { useAuthStore } from '@/stores/authStore'
import { Spinner } from '@/app/components/ui'
import Avatar from '@/app/components/ui/Avatar'
import { profilePhoto } from '@/lib/imageUrl'
import { useAccountContext } from '@/app/features/account/accountContext'
import { useWebAccountState } from '@/app/features/entrar/webAccount'
import { useSignOutToMap } from './useSignOutToMap'
import { ACCOUNT_MENU } from './accountMenu'
import { accountExit } from './accountExit'
import { useIsTitular } from './titular'
import ChangePhoneModal, { RECAPTCHA_CONTAINER } from './ChangePhoneModal'
import DeleteAccountModal from './DeleteAccountModal'
import { pendingPhoneSave, type PendingPhoneSave } from './pendingPhoneSave'
import { authService } from '@/services/authService'
import { useEmailSignIn } from '@/app/features/entrar/emailSignIn'
import ChangeEmailModal from './ChangeEmailModal'
import ChangePasswordModal from './ChangePasswordModal'

/** "+51900000101" → "+51 900 *** 101": never the whole number on screen. */
export function maskedPhone(e164: string | undefined): string | null {
  const n = e164?.replace(/\s/g, '') ?? ''
  const m = n.match(/^\+(51|1)(\d{3})\d+(\d{3})$/)
  if (m) return `+${m[1]} ${m[2]} *** ${m[3]}`
  // Another country (review round 2): still masked, never "Sin confirmar".
  return /^\+\d{8,15}$/.test(n) ? `${n.slice(0, -6)} *** ${n.slice(-3)}` : null
}

/**
 * DISC-11 (W-C3) — Ajustes: cuenta, under the site's own header (no dashboard
 * sidebar), with the account pages in a left menu. Name, email and password
 * are changed where they always were (Mi perfil); the phone in its own window
 * (W-C4); Cerrar sesión back to the map; Eliminar cuenta (W-I9).
 * Behind `webAccount`: off, this address is Mi perfil, as before.
 */
export default function AjustesPage() {
  const on = useWebAccountState()
  const { firebaseUser, user, isInitialized, isLoading } = useAuthStore()
  const location = useLocation()
  const navigate = useNavigate()
  const { on: inmOn, ctx, ready } = useAccountContext()
  const isTitular = useIsTitular(ctx)
  // Her inmobiliaria, for the deletion window: not known yet, could not be
  // read (said as a condition, never as "none"), or known. With the
  // inmobiliarias switch off there are none to hand over.
  const deleteCtx = inmOn && ready && ctx === null ? 'unknown' as const : ctx
  const deleteFactsLoading = !ready || isTitular === 'loading'
  const signOut = useSignOutToMap()
  const [phoneOpen, setPhoneOpen] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  // ONB-02 (switch webEmailSignIn): Cambiar correo and Cambiar contraseña in
  // their own windows over Ajustes (w-x-emailchange, w-x-password).
  const editorsHere = useEmailSignIn()
  const [emailOpen, setEmailOpen] = useState(false)
  const [passwordOpen, setPasswordOpen] = useState(false)
  // A confirmed number whose save was left for later (review round 2).
  const [resume, setResume] = useState<PendingPhoneSave | null>(null)
  const uid = firebaseUser?.uid
  const profileNumber = user?.contactInfo?.whatsappPhoneNumber
  const profileReady = Boolean(user) && !isLoading
  useEffect(() => {
    // Only once the profile is here, or a number already saved looks unsaved (review round 3, #2).
    if (on !== true || !uid || !profileReady) return
    const p = pendingPhoneSave(uid, authService.linkedPhone(), profileNumber)
    if (p) { setResume(p); setPhoneOpen(true) } else { setResume((r) => { if (r) setPhoneOpen(false); return null }) }
  }, [on, uid, profileNumber, profileReady])

  if (on === false) return <Navigate to="/app/profile" replace />
  if (on === 'loading' || !isInitialized || isLoading) {
    return <div className="flex min-h-[50vh] items-center justify-center"><Spinner size="lg" /></div>
  }
  if (!firebaseUser) {
    // Leaving on purpose (signing out, deleting): that page takes over.
    if (accountExit.active()) return null
    return <Navigate to="/app/login" state={{ from: location }} replace />
  }
  if (!user) return <Navigate to="/app/verify" replace />
  // An unfinished account (email not confirmed, no name) finishes its steps
  // first, as every signed-in page: never a phone confirmed around them
  // (review round 1, M1).
  if (!firebaseUser.emailVerified || !user.name?.trim()) return <Navigate to="/app/verify" replace />

  const hasPassword = firebaseUser.providerData.some((p) => p.providerId === 'password')
  const phone = user.isPhoneVerified ? maskedPhone(user.contactInfo?.whatsappPhoneNumber) : null
  const name = user.name?.trim() || user.email

  return (
    <div className="mx-auto w-full max-w-6xl px-4 pb-16 pt-28 sm:px-6 md:pt-32 lg:px-8">
      <h1 className="font-serif text-[28px] font-normal text-text-primary md:text-[32px]">Ajustes</h1>
      <div className="mt-6 flex flex-col gap-6 md:flex-row md:items-start md:gap-8">
        <nav aria-label="Ajustes" className="-mx-1 flex flex-wrap gap-0.5 md:mx-0 md:gap-1 md:flex-nowrap md:w-[240px] md:flex-none md:flex-col">
          {ACCOUNT_MENU.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end
              className={({ isActive }) =>
                `flex min-h-11 shrink-0 items-center gap-2 whitespace-nowrap rounded-xl px-2.5 font-sans md:gap-3 md:px-3.5 text-[15px] font-medium transition-colors ${
                  isActive ? 'bg-green-soft text-green-d' : 'text-ink-secondary hover:bg-cream-strong hover:text-ink'
                }`
              }
            >
              <Icon className="h-[19px] w-[19px]" aria-hidden="true" />
              {label}
            </NavLink>
          ))}
        </nav>

        <section className="min-w-0 flex-1 md:max-w-[720px]">
          <div className="flex items-center gap-4">
            <Avatar name={name} photoUrl={user.photoUrl ? profilePhoto(user.photoUrl) : undefined} size={64} />
            <div className="min-w-0">
              <div className="truncate font-serif text-[22px] font-normal text-ink">{name}</div>
              <Link to="/app/profile" className="font-sans text-[15px] font-medium text-secondary hover:text-secondary-hover">Cambiar foto</Link>
            </div>
          </div>

          <dl className="mt-5 divide-y divide-border rounded-2xl border border-border bg-white px-4 sm:px-5">
            <Row label="Nombre" value={user.name?.trim() || '—'} action={<Link to="/app/profile" aria-label="Cambiar nombre" className={ACTION}>Cambiar</Link>} />
            <Row
              label="Celular"
              value={phone ?? 'Sin confirmar'}
              action={<button type="button" aria-label="Cambiar celular" onClick={() => setPhoneOpen(true)} className={ACTION}>{phone ? 'Cambiar' : 'Confirmar'}</button>}
            />
            {editorsHere ? (
              <>
                {/* A Google or Apple account's email comes from that provider: nothing to change here. */}
                <Row
                  label="Correo"
                  value={user.email}
                  action={hasPassword ? <button type="button" aria-label="Cambiar correo" onClick={() => setEmailOpen(true)} className={ACTION}>Cambiar</button> : null}
                />
                {hasPassword && (
                  <Row label="Contraseña" value="••••••••" action={<button type="button" aria-label="Cambiar contraseña" onClick={() => setPasswordOpen(true)} className={ACTION}>Cambiar</button>} />
                )}
              </>
            ) : (
              <>
                <Row label="Correo" value={user.email} action={<Link to="/app/profile" aria-label="Cambiar correo" className={ACTION}>Cambiar</Link>} />
                {hasPassword && (
                  <Row label="Contraseña" value="••••••••" action={<Link to="/app/profile" aria-label="Cambiar contraseña" className={ACTION}>Cambiar</Link>} />
                )}
              </>
            )}
          </dl>

          <div className="mt-6 flex flex-wrap gap-x-8 gap-y-2">
            <button type="button" onClick={signOut.ask} className="min-h-11 font-sans text-base font-medium text-secondary hover:text-secondary-hover">
              Cerrar sesión
            </button>
            <button type="button" onClick={() => setDeleteOpen(true)} className="min-h-11 font-sans text-base font-medium text-error-strong hover:text-error">
              Eliminar cuenta
            </button>
          </div>
        </section>
      </div>

      {signOut.dialog}
      {editorsHere && hasPassword && (
        <>
          <ChangeEmailModal open={emailOpen} onClose={() => setEmailOpen(false)} currentEmail={firebaseUser.email ?? user.email} />
          <ChangePasswordModal open={passwordOpen} onClose={() => setPasswordOpen(false)} email={firebaseUser.email ?? user.email} />
        </>
      )}
      <ChangePhoneModal open={phoneOpen} resume={resume} onClose={() => { setPhoneOpen(false); setResume(null) }} />
      <DeleteAccountModal
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        ctx={deleteCtx}
        isTitular={isTitular === 'loading' ? false : isTitular}
        loading={deleteFactsLoading}
        onDeleted={(whatsapp) => navigate('/cuenta-eliminada', { replace: true, state: { whatsapp } })}
      />
      {/* The invisible reCAPTCHA for the SMS, outside every window. */}
      <div id={RECAPTCHA_CONTAINER} />
    </div>
  )
}

const ACTION = 'inline-flex min-h-11 shrink-0 items-center px-1 font-sans text-[15px] font-medium text-secondary hover:text-secondary-hover'

function Row({ label, value, action }: { label: string; value: string; action: React.ReactNode | null }) {
  return (
    <div className="flex min-h-[64px] items-center gap-3 py-2.5">
      <div className="min-w-0 flex-1">
        <dt className="font-sans text-sm font-medium uppercase tracking-wide text-ink-secondary">{label}</dt>
        <dd className="mt-0.5 break-words font-sans text-base text-ink">{value}</dd>
      </div>
      {action}
    </div>
  )
}
