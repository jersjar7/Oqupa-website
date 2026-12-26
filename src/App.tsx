import { lazy, Suspense, useEffect } from 'react'
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom'
import { useAuthStore } from '@/stores/authStore'
import Layout from '@/components/layout/Layout'
import HomeRoute from '@/app/features/mapFirst/HomeRoute'
import PrivacyPage from '@/pages/PrivacyPage'
import TermsPage from '@/pages/TermsPage'
import BugReportPage from '@/pages/BugReportPage'
import PropertyPage from '@/pages/PropertyPage'
import ConsentPage from '@/app/features/aiConsent/ConsentPage'
import NotFoundPage from '@/pages/NotFoundPage'
import ExplorePage from '@/pages/ExplorePage'
import AjustesPage from '@/app/features/ajustes/AjustesPage'
import CuentaEliminadaPage from '@/app/features/ajustes/CuentaEliminadaPage'
import NombreYFotoPage from '@/app/features/profilePhoto/NombreYFotoPage'
import BloqueadosPage from '@/app/features/blocking/BloqueadosPage'
import BlockedOwnersInitializer from '@/app/features/blocking/BlockedOwnersInitializer'
import AiPrivacyPage from '@/app/features/aiHelp/AiPrivacyPage'
import AiConnectionsPage from '@/app/features/aiConnections/AiConnectionsPage'
import ConnectionDetailPage from '@/app/features/aiConnections/ConnectionDetailPage'
import EditPermissionsPage from '@/app/features/aiConnections/EditPermissionsPage'
import EditPropertiesPage from '@/app/features/aiConnections/EditPropertiesPage'
// MetricsPage is lazy-loaded — it pulls in recharts (~120KB gzipped) and is
// only used by the team-internal /app/numbers dashboard tab. No reason to
// ship it in the main bundle for every visitor.
const PlanesPage = lazy(() => import('@/app/features/planes/PlanesPage'))
const NegocioActivarPage = lazy(() => import('@/app/features/negocioActivar/NegocioActivarPage'))
const NegocioListoPage = lazy(() => import('@/app/features/negocioActivar/NegocioListoPage'))
// NEG-44: «Verificar la inmobiliaria» on a computer (switch identityCheck; the page checks it and the titular).
const VerifyInmobiliariaPage = lazy(() => import('@/app/features/identityCheck/VerifyInmobiliariaPage'))
const OwnerAuthorisationPage = lazy(() => import('@/app/features/ownerAuthorisation/OwnerAuthorisationPage'))
const AgregarAsistentePage = lazy(() => import('@/app/features/negocioAsistente/AgregarAsistentePage'))
// PLN-01: «Plan» for an admin with Negocio (switch negocioBilling; the page checks it).
const PlanPage = lazy(() => import('@/app/features/plan/PlanPage'))
const BuscarPage = lazy(() => import('@/app/features/phoneDirectory/BuscarPage'))
const TuPerfilPage = lazy(() => import('@/app/features/asesorProfile/pages/TuPerfilPage'))
const MetricsPage = lazy(() => import('@/app/features/metrics/pages/MetricsPage'))
// Owner Analítica (ADR-058): charts and the district map load only when opened.
const AnalyticsPage = lazy(() => import('@/app/features/analytics/pages/AnalyticsPage'))
// NEG-05: the owner report page, opened from a link on WhatsApp (no account).
const OwnerReportPage = lazy(() => import('@/app/features/ownerReport/OwnerReportPage'))
// NEG-05, the sender's half: Informe para el dueño (behind the ownerReports switch; the page checks it).
const OwnerReportsPage = lazy(() => import('@/app/features/ownerReport/OwnerReportsPage'))
// PUB-05: the Libro de Reclamaciones' bandeja — the team's Reclamos area only (the server checks and logs every call).
const LibroBandejaPage = lazy(() => import('@/app/features/reclamos/pages/LibroBandejaPage'))
const LibroHojaPage = lazy(() => import('@/app/features/reclamos/pages/LibroHojaPage'))
// PUB-28: the team home — Hoy, Accesos and one case (the server checks and logs every call).
const HoyPage = lazy(() => import('@/app/features/equipoOqupa/pages/HoyPage'))
const AccesosPage = lazy(() => import('@/app/features/equipoOqupa/pages/AccesosPage'))
const CasoPage = lazy(() => import('@/app/features/equipoOqupa/pages/CasoPage'))
const RucQueuePage = lazy(() => import('@/app/features/equipoOqupa/pages/RucQueuePage'))
const RucCasePage = lazy(() => import('@/app/features/equipoOqupa/pages/RucCasePage'))
// PUB-32: WhatsApp de asesores · salud (WhatsApp area) and the Registro (Supervisión).
const WhatsappHealthPage = lazy(() => import('@/app/features/equipoOqupa/pages/WhatsappHealthPage'))
const ParaContactarPage = lazy(() => import('@/app/features/equipoOqupa/pages/ParaContactarPage'))
const RegistroPage = lazy(() => import('@/app/features/equipoOqupa/pages/RegistroPage'))
const DatosQueuePage = lazy(() => import('@/app/features/equipoOqupa/pages/DatosQueuePage'))
const DatosCasePage = lazy(() => import('@/app/features/equipoOqupa/pages/DatosCasePage'))
const IdentityCasePage = lazy(() => import('@/app/features/equipoOqupa/pages/IdentityCasePage'))
const MvcsCasePage = lazy(() => import('@/app/features/equipoOqupa/pages/MvcsCasePage'))
const ReportQueuePage = lazy(() => import('@/app/features/equipoOqupa/pages/ReportQueuePage'))
const ReportCasePage = lazy(() => import('@/app/features/equipoOqupa/pages/ReportCasePage'))
// DISC-25: an inmobiliaria's page, an asesor's profile and Modo vitrina (switches companyPages / asesorProfiles; each page checks).
const CompanyBySlugPage = lazy(() => import('@/app/features/companyPages/pages/CompanyPage').then((m) => ({ default: m.CompanyBySlugPage })))
const DirectoryRoute = lazy(() => import('@/app/features/directory/DirectoryRoute'))
const CompanyByIdPage = lazy(() => import('@/app/features/companyPages/pages/CompanyPage').then((m) => ({ default: m.CompanyByIdPage })))
const AsesorProfilePage = lazy(() => import('@/app/features/companyPages/pages/AsesorProfilePage'))
const VitrinaPage = lazy(() => import('@/app/features/companyPages/pages/VitrinaPage'))
// NEG-22: «Tu página y QR» and «Editar página» for an inmobiliaria's admin (switches inmobiliarias / accountContext / companyPages; each page checks).
const TuPaginaRoutes = lazy(() => import('@/app/features/tuPagina/TuPaginaRoutes'))
// Design tokens page (UI-01): staging and local development only. MODE is
// replaced at build time, so the production build has neither the route nor
// the chunk.
const TokensPage = import.meta.env.MODE !== 'production'
  ? lazy(() => import('@/pages/TokensPage'))
  : null
// Components page (UI-03): every component of the concept library in every
// state. Staging and local development only, gated exactly like /tokens.
const ComponentsPage = import.meta.env.MODE !== 'production'
  ? lazy(() => import('@/pages/ComponentsPage'))
  : null
// NEG-22/23: the same rule — the screens and the printed QR from example data, for review and screenshots.
const TuPaginaPreviewPage = import.meta.env.MODE !== 'production'
  ? lazy(() => import('@/pages/TuPaginaPreviewPage'))
  : null
import ErrorBoundary from '@/app/components/ErrorBoundary'
import AppLayout from '@/app/layouts/AppLayout'
import DashboardShell from '@/app/components/shell/DashboardShell'
import PasswordLoginPage from '@/app/features/auth/pages/PasswordLoginPage'
import RegisterPage from '@/app/features/auth/pages/RegisterPage'
import CompleteSignInPage from '@/app/features/auth/pages/CompleteSignInPage'
import ForgotPasswordPage from '@/app/features/auth/pages/ForgotPasswordPage'
import SetPasswordPage from '@/app/features/auth/pages/SetPasswordPage'
import AuthPipelinePage from '@/app/features/auth/pages/AuthPipelinePage'
import AuthGuard from '@/app/components/guards/AuthGuard'
import GuestGuard from '@/app/components/guards/GuestGuard'
import VerifiedGuard from '@/app/components/guards/VerifiedGuard'
import WizardBackButton from '@/app/features/listings/components/WizardBackButton'
import { NegocioAnalytics, NegocioGroup, NegocioGroups, NegocioHome, NegocioListings } from '@/app/features/negocio/NegocioRoutes'
import ShellSkeleton from '@/app/components/shell/ShellSkeleton'
import { EstudioComprar, EstudioMovimientos } from '@/app/features/studioCredits/StudioRoutes'
import { EstudioProyectos, EstudioProyecto } from '@/app/features/studioVideo/projects/ProjectsRoutes'
import { EstudioCrear, EstudioFotos, EstudioOpciones, EstudioProgreso } from '@/app/features/studioVideo/StudioVideoRoutes'
import NegocioMenuPage from '@/app/features/negocio/pages/NegocioMenuPage'
import CreateListingPage from '@/app/features/listings/pages/CreateListingPage'
import { EditarGate, OldWizardGate, PublicarGate } from '@/app/features/publicar/PublicarGate'
import { PublicarSignedOutDoor } from '@/app/features/publicar/PublicarSignedOutDoor'
// VAR-04: the account at phone width (switch phoneAccount; off, each address goes to the page that existed before).
const TuRoute = lazy(() => import('@/app/features/phoneAccount/TuRoute'))
const EntrarPage = lazy(() => import('@/app/features/phoneAccount/EntrarPage'))
const EliminarCuentaPage = lazy(() => import('@/app/features/phoneAccount/EliminarCuentaPage'))
const PublicarPage = lazy(() => import('@/app/features/publicar/PublicarPage'))
const PublicadaPage = lazy(() => import('@/app/features/publicar/PublicadaPage'))
const EditarPage = lazy(() => import('@/app/features/publicar/EditarPage'))
import EditListingPage from '@/app/features/listings/pages/EditListingPage'
import AgentEditListingPage from '@/app/features/listings/pages/AgentEditListingPage'
import ProfilePage from '@/app/features/profile/pages/ProfilePage'
import CalendarReturnPage from '@/app/features/calendar/CalendarReturnPage'
import VisitasPage from '@/app/features/contactos/pages/VisitasPage'
import VisitHoursPage from '@/app/features/visitas/pages/VisitHoursPage'
import RealtorRegistrationPage from '@/app/features/realtor/pages/RealtorRegistrationPage'
import AdminGuard from '@/app/components/guards/AdminGuard'
import RealtorGuard from '@/app/components/guards/RealtorGuard'
import MetricsGuard from '@/app/components/guards/MetricsGuard'
import TeamGuard from '@/app/components/guards/TeamGuard'
import AsistenteSimulatorPage from '@/app/features/asistenteSimulator/AsistenteSimulatorPage'
import AsistentePrivacyPage from '@/app/features/asistentePrivacy/AsistentePrivacyPage'
import WhatsAppConnectPage from '@/app/features/whatsapp/WhatsAppConnectPage'
import ReportesPage from '@/app/features/asistenteReportes/pages/ReportesPage'
import AsistenteSetupPage from '@/app/features/asistenteSetup/AsistenteSetupPage'
import AsistenteEntry from '@/app/features/plan/asistente/AsistenteSinActivarPage'
import ConversacionesPage from '@/app/features/asistenteConversations/ConversacionesPage'
import EquipoPage from '@/app/features/asistenteTeam/EquipoPage'
import AsesorPage from '@/app/features/asistenteTeam/AsesorPage'
import UsoPage from '@/app/features/asistenteTeam/UsoPage'
import CanalesPage from '@/app/features/asistenteTeam/CanalesPage'
import ContentGuard from '@/app/components/guards/ContentGuard'
import ReclamosGuard from '@/app/features/reclamos/ReclamosGuard'
import TeamAreaGuard from '@/app/features/equipoOqupa/TeamAreaGuard'
import TeamBoardPage from '@/app/features/team/pages/TeamBoardPage'
import ContentCalendarPage from '@/app/features/content/pages/ContentCalendarPage'
import AdminApplicationsPage from '@/app/features/admin/pages/AdminApplicationsPage'
import LeadsPage from '@/app/features/leads/pages/LeadsPage'
import LeadDetailPage from '@/app/features/leads/pages/LeadDetailPage'
import InterestedAgentsPage from '@/app/features/leads/pages/InterestedAgentsPage'
import GuidelinesPage from '@/app/features/realtor/pages/GuidelinesPage'
import HelpPage from '@/app/features/help/HelpPage'
import HelpCentrePage from '@/app/features/help/HelpCentrePage'
const SharedHelpPage = lazy(() => import('@/app/features/sharedHouses/SharedHelpPage'))
import LibroPage from '@/pages/LibroPage'
import PagosPage from '@/app/features/boost/pages/PagosPage'
import PaymentsReturn from '@/app/features/negocioActivar/PaymentsReturn'
import AccountGuardadosPage from '@/app/features/guardados/pages/AccountGuardadosPage'
import ActivityPage from '@/app/features/activity/pages/ActivityPage'
import NotificationsPage from '@/app/features/notifications/pages/NotificationsPage'
import NotificationSettingsPage from '@/app/features/notifications/pages/NotificationSettingsPage'
import PapeleraPage from '@/app/features/papelera/pages/PapeleraPage'
import CreateInmobiliariaPage from '@/app/features/inmobiliaria/pages/CreateInmobiliariaPage'
import InvitacionPage from '@/app/features/inmobiliaria/pages/InvitacionPage'
import EquipoInmobiliariaPage from '@/app/features/inmobiliaria/pages/EquipoInmobiliariaPage'
import AiActivityPage from '@/app/features/aiActivity/AiActivityPage'
import AiActivityDetailPage from '@/app/features/aiActivity/AiActivityDetailPage'
import ApprovalsPage from '@/app/features/aiApprovals/ApprovalsPage'
import ApprovalDetailPage from '@/app/features/aiApprovals/ApprovalDetailPage'
import SpendDetailPage from '@/app/features/studioVideo/spend/SpendDetailPage'
import ApprovalBulkPage from '@/app/features/aiApprovals/ApprovalBulkPage'
import AiTeamPage from '@/app/features/aiTeam/AiTeamPage'
import AiTeamDetailPage from '@/app/features/aiTeam/AiTeamDetailPage'
import AiPolicyPage from '@/app/features/aiTeam/AiPolicyPage'
import SumarAsesorPage from '@/app/features/inmobiliaria/pages/SumarAsesorPage'
import InstagramPreviewPage from '@/app/features/channelPreviews/pages/InstagramPreviewPage'
import AccountsPreviewPage from '@/app/features/channelPreviews/pages/AccountsPreviewPage'
import ConsentPreviewPage from '@/app/features/channelPreviews/pages/ConsentPreviewPage'
import { CHANNEL_PREVIEW_ROUTES } from '@/app/features/channelPreviews/channelPreviewWords'
import GuardadosInitializer from '@/components/lists/GuardadosInitializer'
import AnalyticsLabelsInitializer from '@/components/analytics/AnalyticsLabelsInitializer'
import SaveNudge from '@/components/lists/SaveNudge'
import SaveGuestHost from '@/app/features/saveGuest/SaveGuestHost'
import ContactFollowUpHost from '@/components/followUp/ContactFollowUpHost'
import GuardadosPage from '@/pages/GuardadosPage'
import TitularHandoverPage from '@/app/features/titular/TitularHandoverPage'
import CookieBanner from '@/components/consent/CookieBanner'

/** Modo vitrina runs on a TV nobody touches: no cookie question there (no answer = no trackers). */
function CookieBannerOutsideVitrina() {
  const { pathname } = useLocation()
  return /^\/inmobiliaria\/[^/]+\/vitrina\/?$/.test(pathname) ? null : <CookieBanner />
}

export default function App() {
  const initialize = useAuthStore((s) => s.initialize)
  useEffect(() => { initialize() }, [initialize])

  return (
    <BrowserRouter>
      <GuardadosInitializer />
      {/* BLK-01: the account's blocked list, the app's too (accountBlocks switch). */}
      <BlockedOwnersInitializer />
      <AnalyticsLabelsInitializer />
      <SaveNudge />
      {/* ONB-02b: a guest's ♡ is saved here once she has signed in. */}
      <SaveGuestHost />
      {/* A11b: "¿Pudiste contactar al dueño?" on coming back from WhatsApp. */}
      <ContactFollowUpHost />
      {/* The cookie choice comes before Meta and Google Analytics (2026-12-07). */}
      <CookieBannerOutsideVitrina />
      {import.meta.env.DEV && (
        <div className="print:hidden" style={{
          position: 'fixed', bottom: 8, right: 8, zIndex: 9999,
          background: '#f59e0b', color: '#fff', padding: '2px 8px',
          borderRadius: 4, fontSize: 11, fontWeight: 700, opacity: 0.85,
          pointerEvents: 'none',
        }}>
          STAGING
        </div>
      )}
      <Routes>
        {/* Landing page routes (with Header + Footer) */}
        <Route element={<ErrorBoundary><Layout /></ErrorBoundary>}>
          <Route path="/" element={<HomeRoute />} />
          <Route path="/privacy" element={<PrivacyPage />} />
          <Route path="/terms" element={<TermsPage />} />
          <Route path="/reportar" element={<BugReportPage />} />
          {/* DISC-10: the Libro de Reclamaciones — open to anyone, no account. */}
          <Route path="/libro-de-reclamaciones" element={<LibroPage />} />
          {/* DISC-12: Ayuda, the help centre — open to anyone, behind the helpCentre switch (the page checks it). */}
          <Route path="/ayuda" element={<HelpCentrePage />} />
          {/* PUB-21b: «Cómo funciona una casa compartida» (C39), behind helpCentre + sharedHouses. */}
          <Route path="/ayuda/casas-compartidas" element={<Suspense fallback={null}><SharedHelpPage /></Suspense>} />
          <Route path="/property/:id" element={<PropertyPage />} />
          {/* NEG-27: Planes (switch negocioBilling; off, Página no encontrada). */}
          <Route path="/planes" element={<Suspense fallback={null}><PlanesPage /></Suspense>} />
          <Route path="/explorar" element={<ExplorePage />} />
          <Route path="/guardados" element={<GuardadosPage />} />
          {/* VAR-16: Buscar as its own page on a phone (switch phoneDirectory; off, or on a computer, it goes to Explorar). */}
          <Route path="/buscar" element={<Suspense fallback={null}><BuscarPage /></Suspense>} />
          {/* DISC-11: Ajustes with its left menu, and Cuenta eliminada (webAccount switch; off, Mi perfil / the map). */}
          <Route path="/ajustes" element={<AjustesPage />} />
          {/* PRO-12: Ajustes · Nombre y foto, the profile photo (profilePhoto switch; off, back to Ajustes). */}
          <Route path="/ajustes/nombre-y-foto" element={<NombreYFotoPage />} />
          {/* BLK-01: Ajustes · Usuarios bloqueados (accountBlocks switch; off, back to Ajustes). */}
          <Route path="/ajustes/bloqueados" element={<BloqueadosPage />} />
          {/* DISC-36: Ajustes · Pagos in US$ (destacarCheckout + webAccount; /app/payments sends here when both are on). */}
          <Route path="/ajustes/pagos" element={<PagosPage />} />
          <Route path="/cuenta-eliminada" element={<CuentaEliminadaPage />} />
          {/* VAR-04: the Tú tab's page, signed out and signed in. */}
          <Route path="/tu" element={<Suspense fallback={null}><TuRoute /></Suspense>} />
          {/* IA-26: Ajustes → Conexiones de IA → Privacidad y ayuda, behind aiConnections (off: Página no encontrada). */}
          <Route path="/ajustes/conexiones-ia/privacidad" element={<AiPrivacyPage />} />
          {/* IA-22: Ajustes → Conexiones de IA: the list, one connection, Cambiar permisos, Cambiar las propiedades (aiConnections; off: Página no encontrada).
              STU-S1's monthly limit card sits on the list while estudioSettings is on. */}
          <Route path="/ajustes/conexiones-ia" element={<AiConnectionsPage />} />
          <Route path="/ajustes/conexiones-ia/aprobaciones" element={<ApprovalsPage />} />
          <Route path="/ajustes/conexiones-ia/aprobaciones/juntos" element={<ApprovalBulkPage />} />
          <Route path="/ajustes/conexiones-ia/aprobaciones/video/:quoteId" element={<SpendDetailPage />} />
          <Route path="/ajustes/conexiones-ia/aprobaciones/:id" element={<ApprovalDetailPage />} />
          <Route path="/ajustes/conexiones-ia/actividad" element={<AiActivityPage />} />
          <Route path="/ajustes/conexiones-ia/actividad/:id" element={<AiActivityDetailPage />} />
          <Route path="/ajustes/conexiones-ia/:id" element={<ConnectionDetailPage />} />
          <Route path="/ajustes/conexiones-ia/:id/permisos" element={<EditPermissionsPage />} />
          <Route path="/ajustes/conexiones-ia/:id/propiedades" element={<EditPropertiesPage />} />
          {/* Legacy public /numbers URL — moved into the gated dashboard tab
              at /app/numbers. Redirect old bookmarks through AuthGuard +
              MetricsGuard so only allowlisted teammates can reach it. */}
          <Route path="/numbers" element={<Navigate to="/app/numbers" replace />} />
          {/* DISC-25: oqupa.com/<slug>, /inmobiliaria/<id> and /a/<slug>. A one-word address no page holds shows Página no encontrada. */}
          <Route path="/inmobiliarias" element={<Suspense fallback={null}><DirectoryRoute /></Suspense>} />
          <Route path="/inmobiliaria/:inmId" element={<Suspense fallback={null}><CompanyByIdPage /></Suspense>} />
          <Route path="/a/:slug" element={<Suspense fallback={null}><AsesorProfilePage /></Suspense>} />
          <Route path="/:slug" element={<Suspense fallback={null}><CompanyBySlugPage /></Suspense>} />
        </Route>

        {/* NEG-28: «Activar Negocio» (review, then Stripe) and «Negocio activo» — their own thin header (switch negocioBilling; each page checks). */}
        <Route path="/negocio/activar" element={<ErrorBoundary><AuthGuard><VerifiedGuard><Suspense fallback={null}><NegocioActivarPage /></Suspense></VerifiedGuard></AuthGuard></ErrorBoundary>} />
        {/* NEG-44: Verificar la inmobiliaria — its own thin header (switch identityCheck; the page checks it and that she is the titular). */}
        <Route path="/negocio/verificar" element={<ErrorBoundary><AuthGuard><VerifiedGuard><Suspense fallback={null}><VerifyInmobiliariaPage /></Suspense></VerifiedGuard></AuthGuard></ErrorBoundary>} />
        {/* LST-10b: the page the «Necesitamos la autorización del dueño» email opens — the publisher sends the owner's paper (switch ownerAuthorisation; the server answers «No encontramos esto» for anyone else). */}
        <Route path="/autorizacion/:listingId" element={<ErrorBoundary><AuthGuard><Suspense fallback={null}><OwnerAuthorisationPage /></Suspense></AuthGuard></ErrorBoundary>} />
        <Route path="/negocio/listo" element={<ErrorBoundary><AuthGuard><VerifiedGuard><Suspense fallback={null}><NegocioListoPage /></Suspense></VerifiedGuard></AuthGuard></ErrorBoundary>} />
        {/* NEG-29: «Agregar la asistente» (who gets her, then the summary) — switches negocioBilling + asistenteBilling; the page checks both. */}
        <Route path="/negocio/asistente" element={<ErrorBoundary><AuthGuard><VerifiedGuard><Suspense fallback={null}><AgregarAsistentePage /></Suspense></VerifiedGuard></AuthGuard></ErrorBoundary>} />

        {/* FIX-Q-w-joinpay: the email's SUMAR button — «Sumar a un asesor» (switch cedePlace; off, the map). */}
        <Route path="/negocio/equipo/sumar" element={<ErrorBoundary><SumarAsesorPage /></ErrorBoundary>} />

        {/* DISC-25: Modo vitrina for the office TV — the whole screen, no site header. */}
        <Route path="/inmobiliaria/:inmId/vitrina" element={<ErrorBoundary><Suspense fallback={null}><VitrinaPage /></Suspense></ErrorBoundary>} />

        {/* NEG-05: its own page (logo, report, footer), outside the site header. */}
        <Route path="/informe/:reportId" element={<ErrorBoundary><Suspense fallback={null}><OwnerReportPage /></Suspense></ErrorBoundary>} />

        {TokensPage && (
          <Route path="/tokens" element={<Suspense fallback={null}><TokensPage /></Suspense>} />
        )}
        {ComponentsPage && (
          <Route path="/components" element={<Suspense fallback={null}><ComponentsPage /></Suspense>} />
        )}
        {TuPaginaPreviewPage && (
          <Route path="/components/tu-pagina" element={<Suspense fallback={null}><TuPaginaPreviewPage /></Suspense>} />
        )}

        {/* PUB-11: "Confirma tu correo en Oqupa" links here. The same link page
            as /app/auth/set-password, fixed to confirming an email. */}
        <Route element={<ErrorBoundary><AppLayout /></ErrorBoundary>}>
          <Route path="/confirmar" element={<SetPasswordPage mode="verifyEmail" />} />
          {/* ACC-05: the invitation link an admin sends from her own WhatsApp (the page checks membershipJoin). */}
          <Route path="/invitacion/:token" element={<InvitacionPage />} />
        </Route>

        {/* VAR-04: the sign-in as a page (only for protected links), creating an account, and Eliminar la cuenta (the link Google Play asks for). */}
        <Route path="/entrar" element={<ErrorBoundary><Suspense fallback={null}><EntrarPage /></Suspense></ErrorBoundary>} />
        <Route path="/crear-cuenta" element={<ErrorBoundary><Suspense fallback={null}><EntrarPage /></Suspense></ErrorBoundary>} />
        <Route path="/eliminar-cuenta" element={<ErrorBoundary><Suspense fallback={null}><EliminarCuentaPage /></Suspense></ErrorBoundary>} />

        {/* PUB-08: Publicar, its own page outside the site's menus (switch publishWizard). */}
        {/* GAP-03: signed out, the map with «Entra para publicar» over it (publishWizard + webAccount). */}
        <Route path="/publicar" element={<ErrorBoundary><PublicarSignedOutDoor><AuthGuard><VerifiedGuard><PublicarGate><Suspense fallback={null}><PublicarPage /><WizardBackButton /></Suspense></PublicarGate></VerifiedGuard></AuthGuard></PublicarSignedOutDoor></ErrorBoundary>} />
        <Route path="/publicar/listo/:id" element={<ErrorBoundary><AuthGuard><VerifiedGuard><PublicarGate><Suspense fallback={null}><PublicadaPage /></Suspense></PublicarGate></VerifiedGuard></AuthGuard></ErrorBoundary>} />

        {/* Publisher app routes */}
        <Route path="/app">
          {/* Public auth pages + verification pipeline — minimal AppLayout chrome. */}
          {/* Magic-link UI was retired as part of the auth migration campaign; */}
          {/* see docs/AUTH-MIGRATION-PLAN.md. /auth/complete is kept alive */}
          {/* until Firebase email-link sign-in is disabled at T+35 so aged */}
          {/* magic-link emails already in inboxes can still complete. */}
          <Route element={<ErrorBoundary><AppLayout /></ErrorBoundary>}>
            <Route path="login" element={<GuestGuard><PasswordLoginPage /></GuestGuard>} />
            <Route path="login/password" element={<Navigate to="/app/login" replace />} />
            <Route path="auth/complete" element={<CompleteSignInPage />} />
            <Route path="auth/set-password" element={<SetPasswordPage />} />
            <Route path="register" element={<GuestGuard><RegisterPage /></GuestGuard>} />
            <Route path="forgot-password" element={<GuestGuard><ForgotPasswordPage /></GuestGuard>} />
            <Route path="verify" element={<AuthGuard><AuthPipelinePage /></AuthGuard>} />
          </Route>
          {/* IA-20: the consent pages Claude or ChatGPT opens (its own header, not the app's), behind aiConnections. */}
          <Route path="conectar-ia" element={<ErrorBoundary><ConsentPage /></ErrorBoundary>} />

          {/* Authenticated app — sidebar + topbar dashboard shell. */}
          {/* AuthGuard wraps once; per-page guards (VerifiedGuard, AdminGuard, etc.) */}
          {/* still apply inside. */}
          <Route element={
            <ErrorBoundary>
              <AuthGuard waiting={<ShellSkeleton />}>
                <DashboardShell />
              </AuthGuard>
            </ErrorBoundary>
          }>
            {/* NEG-20: an inmobiliaria's member gets Resumen and Propiedades here (switched off on production). */}
            <Route index element={<VerifiedGuard><NegocioHome /></VerifiedGuard>} />
            <Route path="listings" element={<VerifiedGuard><NegocioListings /></VerifiedGuard>} />
            {/* NEG-37: Grupos and a group's numbers, an admin's, behind listingGroups (off on production). */}
            <Route path="grupos" element={<VerifiedGuard><NegocioGroups /></VerifiedGuard>} />
            <Route path="grupos/:groupId" element={<VerifiedGuard><NegocioGroup /></VerifiedGuard>} />
            {/* STU-L2: buying Estudio IA credits and their movements, behind estudioIA + estudioCredits (off on production). */}
            {/* STU-WEB-REQ: asking for the automatic video (Crear, Revisamos tus fotos, Revisa tu video, Creando tu video), behind estudioIA + estudioAutoVideo. */}
            <Route path="estudio" element={<VerifiedGuard><EstudioCrear /></VerifiedGuard>} />
            <Route path="estudio/video/:requestId" element={<VerifiedGuard><EstudioFotos /></VerifiedGuard>} />
            <Route path="estudio/video/:requestId/opciones" element={<VerifiedGuard><EstudioOpciones /></VerifiedGuard>} />
            <Route path="estudio/creando/:projectId/:jobId" element={<VerifiedGuard><EstudioProgreso /></VerifiedGuard>} />
            <Route path="estudio/comprar" element={<VerifiedGuard><EstudioComprar /></VerifiedGuard>} />
            <Route path="estudio/movimientos" element={<VerifiedGuard><EstudioMovimientos /></VerifiedGuard>} />
            {/* STU-WEB-PROJ: Mis proyectos and the video page (a notification and the ready email open it), behind estudioIA + estudioAutoVideo. */}
            <Route path="estudio/proyectos" element={<VerifiedGuard><EstudioProyectos /></VerifiedGuard>} />
            <Route path="estudio/proyectos/:projectId" element={<VerifiedGuard><EstudioProyecto /></VerifiedGuard>} />
            {/* Batch 4 (L78): on a phone, her inmobiliaria's business pages as a list (from Mi perfil). */}
            <Route path="negocio" element={<VerifiedGuard><NegocioMenuPage /></VerifiedGuard>} />
            {/* ACC-12: the heir a titular named accepts here (switch titularExit; the server refuses otherwise). */}
            <Route path="titular" element={<VerifiedGuard><TitularHandoverPage /></VerifiedGuard>} />
            {/* WizardBackButton: the browser's back button moves one wizard page (ADR-043 step 3). */}
            <Route path="listings/new" element={<VerifiedGuard><OldWizardGate><CreateListingPage /><WizardBackButton /></OldWizardGate></VerifiedGuard>} />
            {/* PUB-04b: Editar in the concept's look when publishWizard is on; the older edit otherwise. */}
            <Route path="listings/:id/edit" element={<VerifiedGuard><EditarGate newPage={<Suspense fallback={null}><EditarPage /></Suspense>} oldPage={<><EditListingPage /><WizardBackButton forEdit /></>} /></VerifiedGuard>} />
            <Route path="listings/:id/agent-edit" element={<VerifiedGuard><AgentEditListingPage /></VerifiedGuard>} />
            <Route path="listings/:id/agents" element={<VerifiedGuard><InterestedAgentsPage /></VerifiedGuard>} />
            {/* PUB-10: one listing's numbers — the same Analítica page, opened on that listing. */}
            <Route
              path="listings/:id/numeros"
              element={(
                <Suspense fallback={(
                  <div className="flex min-h-[60vh] items-center justify-center">
                    <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
                  </div>
                )}>
                  <AnalyticsPage />
                </Suspense>
              )}
            />
            <Route
              path="analitica"
              element={(
                <Suspense fallback={(
                  <div className="flex min-h-[60vh] items-center justify-center">
                    <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
                  </div>
                )}>
                  {/* NEG-24: an inmobiliaria's member gets its Analítica (switched off on production). */}
                  <NegocioAnalytics />
                </Suspense>
              )}
            />
            <Route
              path="analitica/informes"
              element={(
                <Suspense fallback={(
                  <div className="flex min-h-[60vh] items-center justify-center">
                    <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
                  </div>
                )}>
                  <OwnerReportsPage />
                </Suspense>
              )}
            />
            <Route path="profile" element={<ProfilePage />} />
            {/* LEAD-05: Google sends the browser back here after its consent screen. */}
            <Route path="calendario" element={<CalendarReturnPage />} />
            {/* LEAD-07: Visitas → Contactos, behind the leads switch (the page checks it). */}
            <Route path="visitas" element={<VisitasPage />} />
            {/* ASI-02: Horario de visitas, behind the leads switch; the visits switch off sends it back to Visitas. */}
            <Route path="visitas/horario" element={<VisitHoursPage />} />
            {/* NEG-28: Pagos, and the way back from Stripe for Negocio (?negocio=ok|cancelado). */}
            <Route path="payments" element={<PaymentsReturn />} />
            <Route path="lists" element={<AccountGuardadosPage />} />
            {/* F-03b: the plain Actividad list, behind the activityList switch (the page checks it). */}
            <Route path="actividad" element={<ActivityPage />} />
            {/* DISC-19: Todas las notificaciones and Ajustes de notificaciones. */}
            <Route path="notificaciones" element={<NotificationsPage />} />
            <Route path="notificaciones/ajustes" element={<NotificationSettingsPage />} />
            {/* F-06: Papelera, behind the papelera switch (the page checks it). */}
            <Route path="papelera" element={<PapeleraPage />} />
            {/* ACC-03: Crear mi inmobiliaria, behind three switches (the page checks them). */}
            <Route path="inmobiliaria/crear" element={<VerifiedGuard><CreateInmobiliariaPage /></VerifiedGuard>} />
            {/* ACC-05: Equipo — places, invitations, requests, roles (membershipJoin; the server checks admin). */}
            <Route path="inmobiliaria/equipo" element={<VerifiedGuard><EquipoInmobiliariaPage /></VerifiedGuard>} />
            {/* IA-24: the administradora's Conexiones de IA and Política (behind aiConnections; the pages check it). */}
            <Route path="inmobiliaria/equipo/ia" element={<VerifiedGuard><AiTeamPage /></VerifiedGuard>} />
            <Route path="inmobiliaria/equipo/ia/politica" element={<VerifiedGuard><AiPolicyPage /></VerifiedGuard>} />
            <Route path="inmobiliaria/equipo/ia/:id" element={<VerifiedGuard><AiTeamDetailPage /></VerifiedGuard>} />
            {/* PLN-01: Plan — the total, places, card and cancelling, behind negocioBilling (the page checks it and the admin). */}
            <Route path="plan" element={<VerifiedGuard><Suspense fallback={null}><PlanPage /></Suspense></VerifiedGuard>} />
            {/* NEG-22: Tu página y QR, Editar página (NEG-23's Imprimir QR opens from it, behind qrPrint). */}
            {/* PRO-16: an independent asesor's Tu perfil y QR (concept w-editagent), behind webAsesorProfile. */}
            <Route path="perfil" element={<VerifiedGuard><RealtorGuard><Suspense fallback={null}><TuPerfilPage /></Suspense></RealtorGuard></VerifiedGuard>} />
            <Route path="pagina/*" element={<VerifiedGuard><Suspense fallback={null}><TuPaginaRoutes /></Suspense></VerifiedGuard>} />
            {/* IA-17: Instagram and Facebook "Próximamente" previews in Canales, behind the channelPreviews switch (off); each page checks it. */}
            <Route path={CHANNEL_PREVIEW_ROUTES.instagram} element={<VerifiedGuard><InstagramPreviewPage /></VerifiedGuard>} />
            <Route path={CHANNEL_PREVIEW_ROUTES.accounts} element={<VerifiedGuard><AccountsPreviewPage /></VerifiedGuard>} />
            <Route path={CHANNEL_PREVIEW_ROUTES.consentInstagram} element={<VerifiedGuard><ConsentPreviewPage channel="instagram" /></VerifiedGuard>} />
            <Route path={CHANNEL_PREVIEW_ROUTES.consentFacebook} element={<VerifiedGuard><ConsentPreviewPage channel="facebook" /></VerifiedGuard>} />
            {/* Named lists are gone: one Guardados (ADR-046 #1). Old links land on it. */}
            <Route path="lists/:listId" element={<Navigate to="/app/lists" replace />} />
            <Route path="buenas-practicas" element={<GuidelinesPage />} />
            <Route path="ayuda" element={<HelpPage />} />
            <Route path="realtor-registration" element={<VerifiedGuard><RealtorRegistrationPage /></VerifiedGuard>} />
            <Route path="leads" element={<VerifiedGuard><RealtorGuard><LeadsPage /></RealtorGuard></VerifiedGuard>} />
            <Route path="leads/:id" element={<VerifiedGuard><RealtorGuard><LeadDetailPage /></RealtorGuard></VerifiedGuard>} />
            <Route path="admin/applications" element={<AdminGuard><AdminApplicationsPage /></AdminGuard>} />
            <Route path="equipo" element={<TeamGuard><TeamBoardPage /></TeamGuard>} />
            {/* AS-01: the buyer simulator for la asistente — team only, behind the asistenteSimulator switch (off). */}
            <Route path="asistente-simulador" element={<TeamGuard><AsistenteSimulatorPage /></TeamGuard>} />
            {/* AS-12: la asistente's processor terms (provisional) and the copy of his data. */}
            <Route path="asistente/datos" element={<AsistentePrivacyPage />} />
            {/* WA-01: connect his WhatsApp Business (coexistence) through Meta's Embedded Signup; behind the whatsappConnect switch (the server says). */}
            <Route path="whatsapp" element={<VerifiedGuard><WhatsAppConnectPage /></VerifiedGuard>} />
            {/* ASI-12 / ASI-18: Mi asistente for an asesor; «Asistente sin activar» (J42) for an admin whose team has not added her. */}
            <Route path="asistente" element={<VerifiedGuard><AsistenteEntry /></VerifiedGuard>} />
            {/* ASI-13: Conversaciones — his own chats, Oqupa's read-only copy, no reply box (DEC-5); behind the asistente switch (the page checks it). */}
            <Route path="asistente/conversaciones/:convId?" element={<VerifiedGuard><ConversacionesPage /></VerifiedGuard>} />
            {/* ASI-15: Asistente · el equipo, Uso — for an admin of an inmobiliaria (the page asks; the server checks on every call, AS-11). */}
            <Route path="asistente/equipo" element={<EquipoPage />} />
            <Route path="asistente/equipo/:uid" element={<AsesorPage />} />
            <Route path="asistente/uso" element={<UsoPage />} />
            {/* IA-12: Canales for the administradora — WhatsApp Business across the team. Each page checks she is an admin; the server decides. */}
            <Route path="asistente/canales" element={<CanalesPage view="home" />} />
            <Route path="asistente/canales/whatsapp" element={<CanalesPage view="whatsapp" />} />
            <Route path="asistente/canales/chats" element={<CanalesPage view="chats" />} />
            <Route path="asistente/canales/horario" element={<CanalesPage view="hours" />} />
            <Route path="asistente/canales/uso" element={<CanalesPage view="usage" />} />
            {/* ASI-04: la asistente's reports, behind the asistente switch (the page checks it; the server checks her plan). */}
            <Route path="asistente/reportes" element={<VerifiedGuard><ReportesPage /></VerifiedGuard>} />
            {/* ASI-11: la asistente's set-up, behind the asistente switch (the page checks it; the server checks her plan). */}
            <Route path="asistente/configurar" element={<VerifiedGuard><AsistenteSetupPage /></VerifiedGuard>} />
            <Route path="contenido" element={<ContentGuard><ContentCalendarPage /></ContentGuard>} />
            {/* PUB-05: the Libro de Reclamaciones' bandeja and one Hoja, for the Reclamos area. */}
            <Route path="reclamos" element={<ReclamosGuard><Suspense fallback={null}><LibroBandejaPage /></Suspense></ReclamosGuard>} />
            <Route path="reclamos/:number" element={<ReclamosGuard><Suspense fallback={null}><LibroHojaPage /></Suspense></ReclamosGuard>} />
            {/* PUB-28: the team home. The case page has no client gate: the server refuses and logs another area's case. */}
            <Route path="equipo-oqupa" element={<TeamAreaGuard><Suspense fallback={null}><HoyPage /></Suspense></TeamAreaGuard>} />
            <Route path="equipo-oqupa/accesos" element={<TeamAreaGuard area="supervision"><Suspense fallback={null}><AccesosPage /></Suspense></TeamAreaGuard>} />
            <Route path="equipo-oqupa/caso/:caseId" element={<Suspense fallback={null}><CasoPage /></Suspense>} />
            {/* PUB-29: the RUC queue (Verificar only) and one RUC case — no client gate: getRucCase checks and logs. */}
            <Route path="equipo-oqupa/verificar-ruc" element={<TeamAreaGuard area="verification"><Suspense fallback={null}><RucQueuePage /></Suspense></TeamAreaGuard>} />
            <Route path="equipo-oqupa/verificar-ruc/:caseId" element={<Suspense fallback={null}><RucCasePage /></Suspense>} />
            {/* PUB-32: the server checks the area again on every call and logs it. */}
            <Route path="equipo-oqupa/whatsapp" element={<TeamAreaGuard area="whatsapp"><Suspense fallback={null}><WhatsappHealthPage /></Suspense></TeamAreaGuard>} />
            <Route path="equipo-oqupa/para-contactar" element={<TeamAreaGuard area="sales"><Suspense fallback={null}><ParaContactarPage /></Suspense></TeamAreaGuard>} />
            <Route path="equipo-oqupa/registro" element={<TeamAreaGuard area="supervision"><Suspense fallback={null}><RegistroPage /></Suspense></TeamAreaGuard>} />
            {/* PUB-31: no client gate, as every case page — the server checks Verificar and logs the try */}
            {/* PUB-30: one identity review — no client gate: getIdentityReviewCase checks and logs. */}
            <Route path="equipo-oqupa/identidad/:caseId" element={<Suspense fallback={null}><IdentityCasePage /></Suspense>} />
            <Route path="equipo-oqupa/registro-asesores/:caseId" element={<Suspense fallback={null}><MvcsCasePage /></Suspense>} />
            {/* PUB-36: personal-data requests (Privacidad). The case page has no client gate: the server checks the area and logs. */}
            <Route path="equipo-oqupa/datos" element={<TeamAreaGuard area="privacy"><Suspense fallback={null}><DatosQueuePage /></Suspense></TeamAreaGuard>} />
            <Route path="equipo-oqupa/datos/:caseId" element={<Suspense fallback={null}><DatosCasePage /></Suspense>} />
            {/* PUB-35: Reportes y retiros (Moderar). The case page has no client gate: the server checks and logs. */}
            <Route path="equipo-oqupa/reportes" element={<TeamAreaGuard area="moderation"><Suspense fallback={null}><ReportQueuePage /></Suspense></TeamAreaGuard>} />
            <Route path="equipo-oqupa/reportes/:caseId" element={<Suspense fallback={null}><ReportCasePage /></Suspense>} />
            <Route
              path="numbers"
              element={
                <MetricsGuard>
                  <Suspense fallback={
                    <div className="flex min-h-[60vh] items-center justify-center">
                      <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
                    </div>
                  }>
                    <MetricsPage />
                  </Suspense>
                </MetricsGuard>
              }
            />
          </Route>
        </Route>

        {/* Catch-all */}
        <Route path="*" element={<Layout />}>
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </BrowserRouter>
  )
}
