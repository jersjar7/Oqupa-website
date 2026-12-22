// VAR-04 — the Tú tab: the phone website's menu, signed out (L41, m-w-tu) and
// signed in (L42, m-w-tu-in). The tab always opens this page, /tu; /entrar is
// only for protected links. Signed out it is the sign-in card plus the pages
// everyone may open; signed in, her own pages first, the Negocio card on top
// when she has one, Cookies always there, Cerrar sesión last and quiet.
import { Link } from 'react-router-dom'
import { Bell, BookOpen, ChevronRight, CircleHelp, CreditCard, FileText, Cookie, House, LogOut, Settings, type LucideIcon } from 'lucide-react'
import { useAuthStore } from '@/stores/authStore'
import { Spinner } from '@/app/components/ui'
import Avatar from '@/app/components/ui/Avatar'
import AppStoreBadges from '@/components/AppStoreBadges'
import { openCookieSettings } from '@/lib/cookieSettings'
import { profilePhoto } from '@/lib/imageUrl'
import { FOCUS_RING } from '@/app/components/ui/states'
import { useCapabilitySwitch } from '@/lib/capabilitySwitches'
import { LIBRO_SWITCH_NAME } from '@/app/components/shell/PhoneFooter'
import { HELP_CENTRE_SWITCH } from '@/app/features/help/helpModel'
import { accountHeader, personSubtitle, useAccountContext } from '@/app/features/account/accountContext'
import { useOwnPhotoRef } from '@/app/features/profilePhoto/profilePhotoSwitch'
import { useNotificationFeed } from '@/app/features/notifications/useNotificationFeed'
import { useSignOutToMap } from '@/app/features/ajustes/useSignOutToMap'
import EntrarModal from '@/app/features/entrar/EntrarModal'
import { authService } from '@/services/authService'
import { tuRows, type TuRow } from './phoneAccount'

const ICONS: Record<TuRow['id'], LucideIcon> = {
  propiedades: House, notificaciones: Bell, pagos: CreditCard, ajustes: Settings,
  ayuda: CircleHelp, libro: BookOpen, terminos: FileText, cookies: Cookie,
}

const ROW = `flex min-h-[48px] w-full items-center gap-3 border-b border-border py-3 text-left font-sans text-[15px] leading-5 text-ink ${FOCUS_RING}`

export default function TuPage() {
  const { firebaseUser, user, isInitialized } = useAuthStore()
  // A Google sign-in coming back lands here: the card finishes it even when it
  // turns out the person is already an account (then the page is hers at once).
  const returning = authService.redirectReturning()
  const signedIn = Boolean(firebaseUser && user)
  // The first read only: signing in on the card reads a profile, and the card must stay while it does.
  if (!isInitialized && !returning) {
    return <div className="flex min-h-[50vh] items-center justify-center"><Spinner size="lg" /></div>
  }
  return signedIn && !returning ? <SignedIn /> : <SignedOut finishing={returning} />
}

function Rows({ signedIn }: { signedIn: boolean }) {
  const libroOn = useCapabilitySwitch(LIBRO_SWITCH_NAME)
  const helpOn = useCapabilitySwitch(HELP_CENTRE_SWITCH)
  const { unread } = useNotificationFeed()
  // Rows for pages that do not exist yet stay out, as the footer's do.
  const rows = tuRows(signedIn).filter((r) => (r.id === 'libro' ? libroOn : r.id === 'ayuda' ? helpOn || signedIn : true))
  return (
    <ul className="mt-2">
      {rows.map((r) => {
        const Icon = ICONS[r.id]
        const inner = (
          <>
            <Icon aria-hidden="true" className="h-5 w-5 shrink-0 text-ink" strokeWidth={1.75} />
            <span className="flex-1">{r.label}</span>
            {r.id === 'notificaciones' && unread > 0 && (
              <span aria-label={`${unread} sin leer`} className="flex h-5 min-w-5 items-center justify-center rounded-full bg-secondary px-1.5 font-sans text-xs font-medium text-white">{unread}</span>
            )}
            <ChevronRight aria-hidden="true" className="h-4 w-4 shrink-0 text-ink-secondary" />
          </>
        )
        return (
          <li key={r.id}>
            {r.to ? (
              <Link to={r.id === 'ayuda' && !helpOn ? '/app/ayuda' : r.to} className={ROW}>{inner}</Link>
            ) : (
              <button type="button" onClick={openCookieSettings} className={ROW}>{inner}</button>
            )}
          </li>
        )
      })}
    </ul>
  )
}

function SignedOut({ finishing }: { finishing: boolean }) {
  return (
    <div data-testid="tu-page" className="mx-auto w-full max-w-[480px] px-5 pb-10 pt-24 md:pt-28">
      <h1 className="font-serif text-[28px] font-normal leading-tight text-ink">Tú</h1>
      <section aria-label="Entra a Oqupa" className="mt-4 rounded-2xl bg-white p-4 shadow-card">
        <EntrarModal page={{ returnTo: '/tu', dismissTo: '/tu', inline: true }} />
        {finishing && <p role="status" className="mt-3 text-center font-sans text-sm text-ink-secondary">Entrando…</p>}
      </section>
      <Rows signedIn={false} />
      <AppStoreBadges className="mt-5" />
    </div>
  )
}

function SignedIn() {
  const { user } = useAuthStore()
  const { ctx } = useAccountContext()
  const ownPhoto = useOwnPhotoRef(user)
  const photoUrl = ownPhoto ? profilePhoto(ownPhoto) : undefined
  const name = user?.name?.trim() || user?.email || ''
  const sub = ctx ? personSubtitle(ctx) : undefined
  const negocio = ctx && ctx.kind === 'member' ? accountHeader(ctx, { name, photoUrl }) : null
  const signOut = useSignOutToMap()
  return (
    <div data-testid="tu-page" className="mx-auto w-full max-w-[480px] px-5 pb-10 pt-24 md:pt-28">
      <div className="flex items-center gap-3">
        <Avatar name={name} photoUrl={photoUrl} size={48} />
        <div className="min-w-0">
          <h1 className="truncate font-serif text-[22px] font-normal leading-tight text-ink">{name}</h1>
          {sub && <p className="truncate font-sans text-[13px] text-ink-secondary">{sub}</p>}
        </div>
      </div>
      {negocio && ctx?.kind === 'member' && (
        <Link to="/app/negocio" className={`mt-4 flex items-center gap-3 rounded-2xl bg-white p-3 shadow-card ${FOCUS_RING}`}>
          <Avatar name={negocio.name} photoUrl={negocio.logoUrl} size={40} square />
          <span className="min-w-0 flex-1">
            <span className="block truncate font-sans text-[15px] font-medium text-ink">{negocio.name}</span>
            <span className="block truncate font-sans text-[13px] text-ink-secondary">Oqupa Negocio · Panel del equipo</span>
          </span>
          <ChevronRight aria-hidden="true" className="h-4 w-4 shrink-0 text-ink-secondary" />
        </Link>
      )}
      <Rows signedIn />
      <button type="button" onClick={signOut.ask} className={`mt-2 ${ROW} border-b-0 text-ink-secondary`}>
        <LogOut aria-hidden="true" className="h-5 w-5 shrink-0" strokeWidth={1.75} />
        Cerrar sesión
      </button>
      {signOut.dialog}
    </div>
  )
}
