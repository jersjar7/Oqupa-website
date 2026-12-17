import { useLocation, useNavigate, Outlet } from 'react-router-dom'
import { useSignOutConfirm } from '@/app/components/SignOutConfirm'
import { useAuthStore } from '@/stores/authStore'
import { authService } from '@/services/authService'
import VerificationBanner from '@/app/components/VerificationBanner'
import Sidebar from './Sidebar'
import Topbar from './Topbar'
import BottomTabs from './BottomTabs'
import { capabilitiesFor, effectiveCapabilities } from './capabilities'
import { useViewAs, ViewAsProvider } from './viewAsContext'
import { PageMetaProvider, usePageMeta } from './pageMetaContext'
import { useCapabilitySwitch } from '@/lib/capabilitySwitches'
import { ACTIVITY_SWITCH } from '@/app/features/activity/activitySwitch'
import { LEADS_SWITCH } from '@/app/features/contactos/leadsSwitch'
import { ASISTENTE_SWITCH } from '@/app/features/asistenteReportes/reportesWords'
import { profilePhoto } from '@/lib/imageUrl'
import { accountHeader, useAccountContext } from '@/app/features/account/accountContext'
import { useNegocioPages } from '@/app/features/negocio/negocioSwitches'
import { useTuPaginaAccess } from '@/app/features/tuPagina/hooks/useTuPaginaAccess'
import { useMembershipJoinOn } from '@/app/features/inmobiliaria/inmobiliariaSwitches'
import { LIBRO_SWITCH } from '@/app/features/reclamos/libroSwitch'
import { OPS_SWITCH } from '@/app/features/equipoOqupa/opsSwitch'

// Default title/subtitle per route — pages can override via useSetPageMeta().
function defaultMetaForPath(pathname: string): { title: string; subtitle?: string } {
  if (pathname === '/app')                              return { title: 'Mi panel' }
  if (pathname.startsWith('/app/listings'))             return { title: 'Mis propiedades', subtitle: 'Gestiona tus propiedades publicadas.' }
  if (pathname === '/app/payments')                     return { title: 'Pagos',         subtitle: 'Historial de compras y reembolsos.' }
  if (pathname === '/app/profile')                      return { title: 'Mi perfil',     subtitle: 'Información personal y configuración de cuenta.' }
  if (pathname === '/app/leads')                        return { title: 'Oportunidades', subtitle: 'Propiedades que buscan un agente.' }
  if (pathname.startsWith('/app/leads/'))               return { title: 'Detalle de oportunidad' }
  if (pathname === '/app/realtor-registration')         return { title: 'Mi registro de agente' }
  if (pathname === '/app/admin/applications')           return { title: 'Aplicaciones de agentes', subtitle: 'Revisa y aprueba solicitudes pendientes.' }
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
  const rawCaps = capabilitiesFor(user)
  const { viewAs } = useViewAs()
  // F-03b: the Actividad tab follows its website switch (off on production).
  const activityOn = useCapabilitySwitch(ACTIVITY_SWITCH)
  // LEAD-07: Visitas follows the `leads` server switch.
  const visitasOn = useCapabilitySwitch(LEADS_SWITCH)
  // ASI-04: Asistente (Reportes) follows the `asistente` server switch, for asesores.
  const asistenteOn = useCapabilitySwitch(ASISTENTE_SWITCH)
  // NEG-13 (ADR-086): who her Negocio is comes from membership; no switcher.
  const { ctx: account } = useAccountContext()
  // NEG-20: her business pages (Resumen, Propiedades), when their switches are on.
  const negocio = useNegocioPages()
  // NEG-17: Equipo for an admin, while joining is on.
  const joinOn = useMembershipJoinOn()
  // PUB-05: Reclamos (the Libro's bandeja) for the Reclamos area, while the Libro is on.
  const libroOn = useCapabilitySwitch(LIBRO_SWITCH)
  // PUB-28: Equipo Oqupa (Hoy) for anyone with a team area, while the queues are on.
  const opsOn = useCapabilitySwitch(OPS_SWITCH)
  // NEG-22: Tu página y QR for an admin, while her page's switches are on.
  const tuPagina = useTuPaginaAccess()
  const base = effectiveCapabilities(rawCaps, viewAs)
  const effective = {
    ...base, showActivity: activityOn, showVisitas: visitasOn, showAsistente: asistenteOn && base.isRealtor,
    // View-as previews another kind of person: then she is not a member either.
    isMember: account?.kind === 'member' && viewAs === 'self',
    negocioPages: negocio.status === 'on' && viewAs === 'self' ? { resumen: negocio.resumen, groups: negocio.groups && negocio.role === 'admin' } : null,
    showEquipo: joinOn && viewAs === 'self' && account?.kind === 'member' && account.role === 'admin',
    showReclamos: libroOn && base.hasReclamosArea === true,
    showEquipoOqupa: opsOn && base.hasTeamArea === true,
    showTuPagina: tuPagina.status === 'on' && viewAs === 'self',
  }

  const meta = usePageMeta()

  async function handleLogout() {
    await authService.logout()
    navigate('/app/login')
  }
  // Asks first, as the app does (audit 2026-11-02).
  const signOut = useSignOutConfirm(handleLogout)

  const userName = user?.name?.trim() || user?.email || 'Invitado'
  // NEG-13: once her Negocio is known, the footer says the same role as the side menu's header.
  const header = account && viewAs === 'self' ? accountHeader(account, { name: userName, photoUrl: user?.photoUrl ? profilePhoto(user.photoUrl) : undefined }) : null
  const legacyRoleLabel =
    rawCaps.isAdmin && rawCaps.isRealtor ? 'Admin · Agente' :
    rawCaps.isAdmin                      ? 'Admin' :
    rawCaps.isRealtor                    ? 'Agente' :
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
        <div className="flex-1 flex flex-col min-w-0 min-h-0">
          <Topbar
            title={meta.title}
            subtitle={meta.subtitle}
            accessArea={meta.accessArea}
            caps={rawCaps}
          />
          <VerificationBanner />
          {/* Room for the cookie banner too, so the publish wizard's buttons can
              always scroll clear of it (--consent-banner-space is 0 when it is closed). */}
          <main className="flex-1 overflow-y-auto pb-[calc(5rem+env(safe-area-inset-bottom,0px)+var(--consent-banner-space,0px))] md:pb-[var(--consent-banner-space,0px)] print:overflow-visible print:pb-0">
            <Outlet />
          </main>
        </div>
      </div>
      <BottomTabs caps={effective} />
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
