import { Fragment, useState } from 'react'
import { useLocation, useNavigate, Outlet } from 'react-router-dom'
import { useSignOutConfirm } from '@/app/components/SignOutConfirm'
import { useAuthStore } from '@/stores/authStore'
import { useOwnPhotoRef } from '@/app/features/profilePhoto/profilePhotoSwitch'
import { authService } from '@/services/authService'
import VerificationBanner from '@/app/components/VerificationBanner'
import Sidebar from './Sidebar'
import Topbar from './Topbar'
import BottomTabs from './BottomTabs'
import { capabilitiesFor } from './capabilities'
import { useShellCapabilities } from './useShellCapabilities'
import { useViewAs, ViewAsProvider } from './viewAsContext'
import { PageMetaProvider, usePageMeta } from './pageMetaContext'
import { profilePhoto } from '@/lib/imageUrl'
import { accountHeader, useAccountContext } from '@/app/features/account/accountContext'
import { useCapabilitySwitch } from '@/lib/capabilitySwitches'
import { useLostConnection } from './OfflineScreen'
import { FIRST_VISIT_SWITCH } from '@/app/features/firstVisit/firstVisit'
import OfflineBar from '@/app/features/firstVisit/OfflineBar'
import { usePhoneWidth, usePhoneShellRoot } from './phoneShell'
import { PhoneProHeader, PhoneProSlotProvider, PhoneProTitle, phoneProFrame, usePhonePro } from './phonePro'
import PublicTabBar from './PublicTabBar'
import { useConceptAlign } from '@/lib/conceptAlign'

// Default title/subtitle per route — pages can override via useSetPageMeta().
function defaultMetaForPath(pathname: string): { title: string; subtitle?: string } {
  if (pathname === '/app')                              return { title: 'Mi panel' }
  if (pathname.startsWith('/app/listings'))             return { title: 'Mis propiedades', subtitle: 'Gestiona tus propiedades publicadas.' }
  if (pathname === '/app/payments')                     return { title: 'Pagos',         subtitle: 'Historial de compras y reembolsos.' }
  if (pathname === '/app/profile')                      return { title: 'Mi perfil',     subtitle: 'Información personal y configuración de cuenta.' }
  if (pathname === '/app/leads')                        return { title: 'Oportunidades', subtitle: 'Propiedades que buscan un asesor.' }
  if (pathname.startsWith('/app/leads/'))               return { title: 'Detalle de oportunidad' }
  if (pathname === '/app/realtor-registration')         return { title: 'Mi registro de asesor' }
  if (pathname === '/app/admin/applications')           return { title: 'Aplicaciones de asesores', subtitle: 'Revisa y aprueba solicitudes pendientes.' }
  if (pathname === '/app/numbers')                      return { title: 'Números',       subtitle: 'Métricas internas de la plataforma.' }
  if (pathname.startsWith('/app/reclamos'))             return { title: 'Libro de Reclamaciones' }
  if (pathname === '/app/equipo-oqupa')                 return { title: 'Hoy' }
  if (pathname === '/app/equipo-oqupa/accesos')         return { title: 'Accesos' }
  if (pathname.startsWith('/app/equipo-oqupa/caso/'))   return { title: 'Caso' }
  if (pathname.startsWith('/app/equipo-oqupa/verificar-ruc')) return { title: 'Verificar RUC' }
  if (pathname === '/app/equipo')                       return { title: 'Ing. de Software', subtitle: 'Tareas del equipo y en qué trabaja cada quien.' }
  if (pathname === '/app/verify')                       return { title: 'Verificación',  subtitle: 'Completa la verificación de tu cuenta.' }
  if (pathname === '/app/lists')                        return { title: 'Guardados' }
  if (pathname.startsWith('/app/grupos'))               return { title: 'Grupos' }
  if (pathname === '/app/negocio')                      return { title: 'Negocio' }
  if (pathname === '/app/analitica')                    return { title: 'Analítica' }
  if (pathname === '/app/analitica/informes')           return { title: 'Informe para el dueño' }
  if (pathname === '/app/actividad')                    return { title: 'Actividad',     subtitle: 'Los cambios en tus publicaciones.' }
  if (pathname === '/app/papelera')                     return { title: 'Papelera' }
  if (pathname === '/app/visitas')                      return { title: 'Visitas' }
  if (pathname === '/app/asistente')                    return { title: 'Asistente' }
  if (pathname === '/app/asistente/reportes')           return { title: 'Asistente' }
  if (pathname.startsWith('/app/asistente/equipo'))     return { title: 'Asistente' }
  if (pathname === '/app/asistente/uso')                return { title: 'Asistente' }
  if (pathname.startsWith('/app/asistente/conversaciones')) return { title: 'Asistente' }
  if (pathname === '/app/asistente/configurar')         return { title: 'Tu asistente' }
  if (pathname.startsWith('/app/estudio'))              return { title: 'Estudio IA' }
  if (pathname === '/app/notificaciones')               return { title: 'Notificaciones' }
  if (pathname === '/app/notificaciones/ajustes')       return { title: 'Qué avisos y cuándo' }
  return { title: 'Oqupa' }
}

/**
 * Chrome for the authenticated /app area: persistent sidebar (desktop) /
 * bottom tabs (mobile) + sticky topbar. Content renders via <Outlet />.
 *
 * Children pages call `useSetPageMeta` to override the topbar title.
 */
function DashboardShellInner() {
  const navigate = useNavigate()
  const { user } = useAuthStore()
  const ownPhoto = useOwnPhotoRef(user)
  const rawCaps = capabilitiesFor(user)
  const { viewAs } = useViewAs()
  const { ctx: account } = useAccountContext()
  const effective = useShellCapabilities()

  const meta = usePageMeta()
  // COV-07: on a phone a long greeting wraps instead of losing the name (behind webConceptAlign).
  const conceptAlign = useConceptAlign()
  const phoneWidth = usePhoneWidth()
  const phoneShell = conceptAlign && phoneWidth
  // VAR-60: the drawn phone frame (header, large title, the app's tabs), behind `phonePro`.
  const location = useLocation()
  const pro = usePhonePro()
  const frame = pro ? phoneProFrame(location.pathname, account ?? null) : null
  const [proSlot, setProSlot] = useState<HTMLElement | null>(null)
  usePhoneShellRoot(Boolean(frame?.tabs), Boolean(frame?.tabs))

  // GAP-01 (w-offline): offline on a computer, the page stays with the dark
  // bar on top; REINTENTAR with the connection back draws the page again.
  const firstVisitOn = useCapabilitySwitch(FIRST_VISIT_SWITCH)
  const { lost, retry } = useLostConnection()
  const [attempt, setAttempt] = useState(0)

  async function handleLogout() {
    await authService.logout()
    navigate('/app/login')
  }
  // Asks first, as the app does (audit 2026-11-02).
  const signOut = useSignOutConfirm(handleLogout)

  const userName = user?.name?.trim() || user?.email || 'Invitado'
  // NEG-13: once her Negocio is known, the footer says the same role as the side menu's header.
  const header = account && viewAs === 'self' ? accountHeader(account, { name: userName, photoUrl: ownPhoto ? profilePhoto(ownPhoto) : undefined }) : null
  const legacyRoleLabel =
    rawCaps.isAdmin && rawCaps.isRealtor ? 'Admin · Asesor' :
    rawCaps.isAdmin                      ? 'Admin' :
    rawCaps.isRealtor                    ? 'Asesor' :
                                            'Usuario'
  const roleLabel = header && !rawCaps.isAdmin ? header.role : legacyRoleLabel

  // Layout locks the viewport to exactly 100vh so the sidebar stays fixed
  // while only the content area scrolls. `min-h-0` on flex children is the
  // standard fix for allowing them to shrink below their intrinsic size so
  // `overflow-y-auto` kicks in instead of the outer document scrolling.
  // --app-sidebar-w: the sidebar's width from md up, so toasts start after it.
  return (
    <div className="h-screen flex flex-col overflow-hidden md:[--app-sidebar-w:220px] print:h-auto print:overflow-visible">
      <div className="flex-1 flex bg-background min-h-0 print:block">
        <Sidebar
          caps={effective}
          userName={userName}
          roleLabel={roleLabel}
          onLogout={signOut.ask}
          header={header}
        />
        {signOut.dialog}
        {/* WEB-AN: the finish ground (cream to light mint) behind the page content, as the boards draw it. */}
        <div className="oq-page-bg flex-1 flex flex-col min-w-0 min-h-0">
          {frame ? (
            <PhoneProHeader back={frame.back} name={userName} photoUrl={ownPhoto ? profilePhoto(ownPhoto) : undefined} />
          ) : (
            <Topbar
              title={meta.title}
              subtitle={meta.subtitle}
              accessArea={meta.accessArea}
              caps={rawCaps}
              wrapTitle={phoneShell}
            />
          )}
          <VerificationBanner />
          {/* Room for the cookie banner too, so the publish wizard's buttons can
              always scroll clear of it (--consent-banner-space is 0 when it is closed). */}
          <main className="flex-1 overflow-y-auto pb-[calc(5rem+env(safe-area-inset-bottom,0px)+var(--consent-banner-space,0px))] md:pb-[var(--consent-banner-space,0px)] print:overflow-visible print:pb-0">
            {firstVisitOn && lost && (
              <div className="hidden px-6 pt-5 md:block lg:px-9">
                <OfflineBar onRetry={() => { if (retry()) setAttempt((n) => n + 1) }} />
              </div>
            )}
            {frame?.title && <PhoneProTitle title={meta.title} subtitle={meta.subtitle} onSlot={setProSlot} />}
            <PhoneProSlotProvider value={frame?.title ? proSlot : null}>
              <Fragment key={attempt}><Outlet /></Fragment>
            </PhoneProSlotProvider>
          </main>
        </div>
      </div>
      {frame ? (frame.tabs && <PublicTabBar tuActive={frame.tuActive} />) : <BottomTabs caps={effective} />}
    </div>
  )
}

export default function DashboardShell() {
  const location = useLocation()
  return (
    <ViewAsProvider>
      <PageMetaProvider pathname={location.pathname} fallback={defaultMetaForPath(location.pathname)}>
        <DashboardShellInner />
      </PageMetaProvider>
    </ViewAsProvider>
  )
}
