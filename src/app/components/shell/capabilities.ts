/**
 * Derives the authenticated user's capabilities from the authStore user + admin email allowlist.
 * Separate from the "view-as" concept (see ViewAsContext) — capabilities are what the user
 * TRULY has; view-as is what they're CURRENTLY rendering.
 */
import type { User } from '@/types/user'
import { isAdminEmail } from '@/app/components/guards/AdminGuard'
import { isMetricsAllowedEmail } from '@/app/components/guards/MetricsGuard'
import { isMarketingMemberEmail, isTeamMemberEmail } from '@/app/features/team/teamRoster'
import { canAccess } from '@/app/features/access/people'
import { teamAreasOf } from '@/app/features/equipoOqupa/opsWords'

export type Capabilities = {
  isAdmin: boolean
  isRealtor: boolean
  isMetricsViewer: boolean
  isTeamMember: boolean
  isMarketingMember: boolean
  /**
   * PUB-05: the Reclamos area of people.ts (the Libro de Reclamaciones'
   * bandeja). Not the tab by itself: see showReclamos.
   */
  hasReclamosArea?: boolean
  /**
   * PUB-05: the Reclamos tab is shown — the area AND the Libro's server switch
   * `libroReclamaciones` (read in DashboardShell). Not a permission: every
   * call to the bandeja is checked and logged on the server.
   */
  showReclamos?: boolean
  /**
   * PUB-28: any team tools area of people.ts (identity … sales). Not the tab
   * by itself: see showEquipoOqupa.
   */
  hasTeamArea?: boolean
  /**
   * PUB-28: the Equipo Oqupa tab (Hoy) is shown — a team area AND the server
   * switch `opsQueues` (read in DashboardShell). Not a permission: every
   * queue call is checked and logged on the server.
   */
  showEquipoOqupa?: boolean
  /**
   * F-03b: the plain Actividad list is shown (website switch `activityList`,
   * read in DashboardShell; off on production). Not a permission — the rows
   * are protected by the `activityRead` rules flag.
   */
  showActivity?: boolean
  /**
   * LEAD-07: Visitas (Contactos) is shown — the server switch `leads`, read in
   * DashboardShell. The page and the server check it again.
   */
  showVisitas?: boolean
  /**
   * ASI-04: Asistente → Reportes is shown — the server switch `asistente`
   * and a verified asesor, as the app's «Tu asistente». The page and the
   * server check again (her plan).
   */
  showAsistente?: boolean
  /**
   * ASI-18 (J42): an admin who is not an asesor sees Asistente in the menu while her Negocio team can buy her: `locked`
   * (a lock, the page is «Asistente sin activar») when nobody holds her yet, `open` (Asistente · el equipo) once someone does.
   * Read in useShellCapabilities. Not a permission.
   */
  asistenteAdmin?: 'locked' | 'open' | null
  /**
   * NEG-13 (ADR-086, ADR-082): an active member of an inmobiliaria — she
   * publishes only under it, so she has no Mis propiedades. Read in
   * DashboardShell (the `inmobiliarias` switch). Not a permission.
   */
  isMember?: boolean
  /**
   * NEG-20: the member's business pages are on — Propiedades (her
   * inmobiliaria's listings) takes Mis propiedades' place, and for an admin
   * with team numbers on, Resumen takes Mi panel's. Read in DashboardShell
   * (useNegocioPages: server switches, all off on production). Not a permission.
   * `lapsed` (batch 4, H4): an admin's Negocio plan ended — locks in the menu.
   */
  negocioPages?: { resumen: boolean; groups?: boolean; lapsed?: boolean } | null
  /**
   * NEG-17: Equipo is shown — an active admin of an inmobiliaria while the
   * membershipJoin switches are on. Read in DashboardShell. Not a permission:
   * the page asks the server (membership.mine, membership.team) again.
   */
  showEquipo?: boolean
  /**
   * NEG-22: «Tu página y QR» is shown — an active admin of an inmobiliaria
   * while the page's switches are on (inmobiliarias, accountContext,
   * companyPages). Read in DashboardShell. Not a permission: every change is
   * checked by the server (inmobiliaria.updateProfile).
   */
  showTuPagina?: boolean
  /**
   * PLN-01: «Plan» is shown — an active admin whose inmobiliaria has Oqupa Negocio, while the
   * `negocioBilling` switch is on (read in useShellCapabilities). Not a permission: the page and
   * every money call are checked again on the server.
   */
  showPlan?: boolean
  /**
   * STU-WEB-REQ: Estudio IA is shown in the side menu while the server switches `estudioIA` and `estudioAutoVideo` are on
   * (read in useShellCapabilities), for a member or an asesor. Not a permission: the pages and the server check again.
   */
  showEstudio?: boolean
  /**
   * PRO-14 (F45): an independent asesor's Negocio is shown — his Resumen, the
   * menu with Grupos and Analítica locked. A verified asesor who is not a
   * member, while `webNegocioFree` is on (read in useShellCapabilities).
   * `join`: «Unirme a una inmobiliaria» has a page to open (the join
   * switches). Not a permission.
   */
  indepNegocio?: { join: boolean } | null
  /**
   * PRO-16: «Tu perfil y QR» is shown — an independent asesor while
   * `webAsesorProfile` and the profile switches are on (read in
   * useShellCapabilities). Not a permission.
   */
  showTuPerfil?: boolean
  /**
   * PRO-15 (F57): the administradora of a Gratis inmobiliaria while `webNegocioFree`
   * is on — Grupos and Analítica show a lock and open the locked Negocio page,
   * Plan is listed. Read in useShellCapabilities. Not a permission.
   */
  gratisNegocio?: boolean
  // everyone is implicitly a property owner
}

export function capabilitiesFor(user: User | null | undefined): Capabilities {
  return {
    isAdmin: isAdminEmail(user?.email),
    isRealtor: !!user?.isVerifiedRealtor,
    isMetricsViewer: isMetricsAllowedEmail(user?.email),
    isTeamMember: isTeamMemberEmail(user?.email),
    isMarketingMember: isMarketingMemberEmail(user?.email),
    hasReclamosArea: canAccess(user?.email, 'reclamos'),
    hasTeamArea: teamAreasOf(user?.email).length > 0,
  }
}

/** View-as affects which sections render. Admins can "view as" other roles for debugging. */
export type ViewAs = 'self' | 'asRealtor' | 'asOwner'

/**
 * What the user effectively has access to (UI-rendering-wise) given their
 * caps + current view-as. NB: view-as is purely visual — real permissions
 * are enforced by route guards + Firestore rules, which always consult the
 * RAW user record, never this effective value.
 *
 * Semantics:
 *   - 'self':       render everything the user actually has
 *   - 'asRealtor':  hide admin chrome; show realtor chrome (always, even if
 *                   the real user isn't a realtor — that's the whole point
 *                   of debug view-as; route guards still block them)
 *   - 'asOwner':    hide both admin AND realtor chrome → render pure owner
 */
export function effectiveCapabilities(caps: Capabilities, viewAs: ViewAs): Capabilities {
  return {
    isAdmin:   caps.isAdmin && viewAs === 'self',
    isRealtor: viewAs === 'asOwner' ? false : (caps.isRealtor || viewAs === 'asRealtor'),
    // Metrics access stays tied to the real user — view-as is just chrome
    // simulation, but the metrics tab leaks aggregate revenue numbers we
    // don't want to render for someone who shouldn't see them.
    isMetricsViewer: caps.isMetricsViewer && viewAs === 'self',
    // Same reasoning for the internal team board.
    isTeamMember: caps.isTeamMember && viewAs === 'self',
    isMarketingMember: caps.isMarketingMember && viewAs === 'self',
    hasReclamosArea: caps.hasReclamosArea === true && viewAs === 'self',
    hasTeamArea: caps.hasTeamArea === true && viewAs === 'self',
  }
}
