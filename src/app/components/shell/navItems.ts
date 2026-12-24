/**
 * Nav items shown in the dashboard sidebar, grouped for dual-role users.
 * Routing: `to` is the actual route path.
 */
import {
  Home, Briefcase, CreditCard, User, Compass, FileBadge, ClipboardList, BarChart3, Heart,
  KanbanSquare,
  LineChart,
  CalendarDays,
  History,
  CalendarCheck,
  Sparkles,
  Users,
  BookOpen,
  QrCode,
  IdCard,
  Sun,
  Folder,
  type LucideIcon,
} from 'lucide-react'
import type { Capabilities } from './capabilities'

export type NavItem = {
  id: string
  label: string
  to: string
  icon: LucideIcon
  /** Shows a small raised BETA beside the label (Analítica, Jerson 2026-11-14). */
  beta?: boolean
  /** Highlighted on every page under this path (default: under `to`). */
  section?: string
  /** H4 (batch 4): her Negocio plan ended — shown with a lock. */
  locked?: boolean
  /**
   * PRO-14: a page the plan adds, shown greyed with a lock but not a link —
   * until PRO-15's locked page exists to open (w-resumen-indep).
   */
  inert?: boolean
  /**
   * PRO-15 (F57/F58): a page the Negocio plan adds, opened by a Gratis
   * inmobiliaria — greyed with its lock, still a link (it opens the locked page).
   */
  planLock?: boolean
}

export type NavGroup = {
  label?: string  // undefined = no section header (used for single-role flat nav)
  items: NavItem[]
}

const ITEMS = {
  dashboard:          { id: 'dashboard',          label: 'Mi panel',      to: '/app',                          icon: Home } as NavItem,
  misAnuncios:        { id: 'misAnuncios',        label: 'Mis propiedades', to: '/app/listings',               icon: Briefcase } as NavItem,
  actividad:          { id: 'actividad',          label: 'Actividad',     to: '/app/actividad',                icon: History } as NavItem,
  analitica:          { id: 'analitica',          label: 'Analítica',     to: '/app/analitica',                icon: LineChart, beta: true } as NavItem,
  visitas:            { id: 'visitas',            label: 'Visitas',       to: '/app/visitas',                  icon: CalendarCheck } as NavItem,
  asistente:          { id: 'asistente',          label: 'Asistente',     to: '/app/asistente',                icon: Sparkles, section: '/app/asistente' } as NavItem,
  misListas:          { id: 'misListas',          label: 'Guardados',     to: '/app/lists',                    icon: Heart } as NavItem,
  pagos:              { id: 'pagos',              label: 'Pagos',         to: '/app/payments',                 icon: CreditCard } as NavItem,
  miPerfil:           { id: 'miPerfil',           label: 'Mi perfil',     to: '/app/profile',                  icon: User } as NavItem,
  oportunidades:      { id: 'oportunidades',      label: 'Oportunidades', to: '/app/leads',                    icon: Compass } as NavItem,
  miRegistroAgente:   { id: 'miRegistroAgente',   label: 'Mi registro',   to: '/app/realtor-registration',     icon: FileBadge } as NavItem,
  aplicaciones:       { id: 'aplicaciones',       label: 'Aplicaciones',  to: '/app/admin/applications',       icon: ClipboardList } as NavItem,
  numeros:            { id: 'numeros',            label: 'Números',       to: '/app/numbers',                  icon: BarChart3 } as NavItem,
  equipo:             { id: 'equipo',             label: 'Ing. de Software', to: '/app/equipo',                icon: KanbanSquare } as NavItem,
  // PUB-05: the Libro de Reclamaciones' bandeja, for the Reclamos area.
  reclamos:           { id: 'reclamos',           label: 'Reclamos',      to: '/app/reclamos',                 icon: BookOpen } as NavItem,
  // PUB-28: the team home (Hoy), for anyone holding a team tools area, while opsQueues is on.
  equipoOqupa:        { id: 'equipoOqupa',        label: 'Equipo Oqupa',  to: '/app/equipo-oqupa',             icon: Sun, section: '/app/equipo-oqupa' } as NavItem,
  contenido:          { id: 'contenido',          label: 'Contenido',     to: '/app/contenido',                icon: CalendarDays } as NavItem,
  // NEG-20: a member's business pages, at the same addresses as Mi panel and Mis propiedades.
  resumen:            { id: 'resumen',            label: 'Resumen',       to: '/app',                          icon: Home } as NavItem,
  propiedades:        { id: 'propiedades',        label: 'Propiedades',   to: '/app/listings',                 icon: Briefcase } as NavItem,
  // NEG-37: an admin's groups, after Propiedades (concept sidebar), while listingGroups is on.
  grupos:             { id: 'grupos',             label: 'Grupos',        to: '/app/grupos',                   icon: Folder } as NavItem,
  // NEG-17: an inmobiliaria's admin manages her team here.
  equipoInm:          { id: 'equipoInm',          label: 'Equipo',        to: '/app/inmobiliaria/equipo',      icon: Users } as NavItem,
  // NEG-22: an inmobiliaria's admin — her page's link and QR, Modo vitrina, Editar página.
  // PRO-16: an independent asesor's profile page and QR (concept w-editagent, after Oportunidades).
  tuPerfil:           { id: 'tuPerfil',           label: 'Tu perfil y QR', to: '/app/perfil',                  icon: IdCard } as NavItem,
  tuPagina:           { id: 'tuPagina',           label: 'Tu página y QR', to: '/app/pagina',                  icon: QrCode } as NavItem,
  // STU-WEB-REQ: Estudio IA (concept w-ea-crear: after Analítica, before Equipo), while its switches are on.
  estudio:            { id: 'estudio',            label: 'Estudio IA',    to: '/app/estudio',                  icon: Sparkles, section: '/app/estudio' } as NavItem,
  // PLN-01: an admin's Plan (the Negocio subscription), last in the side menu (concept F66).
  plan:               { id: 'plan',               label: 'Plan',          to: '/app/plan',                     icon: CreditCard } as NavItem,
}

/**
 * Team-internal tabs (board + metrics) the user is allowed to see, in the order
 * they should appear. Both are allowlist-gated, so most users get an empty list.
 */
function internalItems(caps: Capabilities): NavItem[] {
  const items: NavItem[] = []
  if (caps.isTeamMember) items.push(ITEMS.equipo)
  if (caps.isMarketingMember) items.push(ITEMS.contenido)
  if (caps.isMetricsViewer) items.push(ITEMS.numeros)
  if (caps.showReclamos) items.push(ITEMS.reclamos)
  if (caps.showEquipoOqupa) items.push(ITEMS.equipoOqupa)
  return items
}

/**
 * Returns nav groups based on the user's effective capabilities.
 * Single-role users get a flat list (no section headers); dual-role users get grouped.
 */
export function getNavGroups(caps: Capabilities): NavGroup[] {
  let groups = navGroupsByRole(caps)
  // LEAD-07: Visitas just before Guardados, only while the `leads` switch is on.
  if (caps.showVisitas) {
    groups = groups.map((g) => {
      const i = g.items.findIndex((it) => it.id === 'misListas')
      return i === -1 ? g : { ...g, items: [...g.items.slice(0, i), ITEMS.visitas, ...g.items.slice(i)] }
    })
  }
  // ASI-04: Asistente right after Oportunidades (concept w-ai-*), for asesores while the `asistente` switch is on.
  if (caps.showAsistente) {
    groups = groups.map((g) => {
      const i = g.items.findIndex((it) => it.id === 'oportunidades')
      return i === -1 ? g : { ...g, items: [...g.items.slice(0, i + 1), ITEMS.asistente, ...g.items.slice(i + 1)] }
    })
  }
  // F-03b: Actividad right after Mis propiedades, only while its switch is on.
  if (caps.showActivity) {
    groups = groups.map((g) => {
      const i = g.items.findIndex((it) => it.id === 'misAnuncios')
      return i === -1 ? g : { ...g, items: [...g.items.slice(0, i + 1), ITEMS.actividad, ...g.items.slice(i + 1)] }
    })
  }
  // Last, so a member keeps Actividad where Mis propiedades was.
  groups = withoutOwnListingsForMember(groups, caps)
  // PRO-14 (F45): an independent asesor's Negocio — the drawn pages first.
  if (caps.indepNegocio && !caps.isMember) groups = groups.map((g) => ({ ...g, items: indepOrder(g.items.flatMap(indepSwap)) }))
  // PRO-16: Tu perfil y QR for an independent asesor, right after Oportunidades (concept w-editagent).
  if (caps.showTuPerfil && !caps.isMember) {
    groups = groups.map((g) => {
      const i = g.items.findIndex((it) => it.id === 'oportunidades')
      return i === -1 ? g : { ...g, items: [...g.items.slice(0, i + 1), ITEMS.tuPerfil, ...g.items.slice(i + 1)] }
    })
  }
  // NEG-17: Equipo for an inmobiliaria's admin, after Propiedades (or Actividad), while membershipJoin is on.
  if (caps.showEquipo && caps.isMember) {
    let placed = false
    groups = groups.map((g) => {
      if (placed) return g
      const at = ['actividad', 'grupos', 'propiedades', 'dashboard'].map((id) => g.items.findIndex((it) => it.id === id)).find((i) => i !== -1)
      if (at === undefined) return g
      placed = true
      return { ...g, items: [...g.items.slice(0, at + 1), ITEMS.equipoInm, ...g.items.slice(at + 1)] }
    })
  }
  // NEG-22: Tu página y QR for an admin, after Oportunidades (concept F27), else after Equipo or her pages.
  if (caps.showTuPagina && caps.isMember) {
    let placed = false
    groups = groups.map((g) => {
      if (placed) return g
      const at = ['oportunidades', 'equipoInm', 'actividad', 'grupos', 'propiedades', 'dashboard'].map((id) => g.items.findIndex((it) => it.id === id)).find((i) => i !== -1)
      if (at === undefined) return g
      placed = true
      return { ...g, items: [...g.items.slice(0, at + 1), ITEMS.tuPagina, ...g.items.slice(at + 1)] }
    })
  }
  // ASI-18 (J42): an admin who is not an asesor — Asistente after Oportunidades (else Equipo), locked until the team has her.
  if (caps.asistenteAdmin && !caps.showAsistente) {
    const item = caps.asistenteAdmin === 'locked' ? { ...ITEMS.asistente, locked: true, planLock: true } : ITEMS.asistente
    groups = groups.map((g) => {
      let i = g.items.findIndex((it) => it.id === 'oportunidades')
      if (i === -1) i = g.items.findIndex((it) => it.id === 'equipoInm')
      return i === -1 ? g : { ...g, items: [...g.items.slice(0, i + 1), item, ...g.items.slice(i + 1)] }
    })
  }
  // PLN-01: Plan for an admin with Negocio, right after Tu página y QR (concept F66), while negocioBilling is on.
  if (caps.showPlan && caps.isMember) {
    let placed = false
    groups = groups.map((g) => {
      if (placed) return g
      const at = ['tuPagina', 'oportunidades', 'equipoInm', 'actividad', 'grupos', 'propiedades', 'dashboard'].map((id) => g.items.findIndex((it) => it.id === id)).find((i) => i !== -1)
      if (at === undefined) return g
      placed = true
      return { ...g, items: [...g.items.slice(0, at + 1), ITEMS.plan, ...g.items.slice(at + 1)] }
    })
  }
  // PRO-15 (F57): a Gratis inmobiliaria's administradora — the drawn order, Grupos and Analítica locked.
  if (caps.gratisNegocio && caps.isMember) groups = groups.map((g) => ({ ...g, items: gratisOrder(g.items.flatMap(gratisLock)) }))
  // H4 (batch 4): her Negocio plan ended — Grupos, Analítica and Equipo show a lock (concept w-props-lapsed).
  if (caps.isMember && caps.negocioPages?.lapsed) {
    groups = groups.map((g) => ({ ...g, items: g.items.map((it) => (LAPSED_LOCKS.has(it.id) ? { ...it, locked: true } : it)) }))
  }
  // STU-WEB-REQ: Estudio IA after Analítica (concept w-ea-crear), else before Equipo or Oportunidades, else after her pages.
  if (caps.showEstudio) {
    let placed = false
    groups = groups.map((g) => {
      if (placed) return g
      const at = g.items.findIndex((it) => it.id === 'analitica')
      if (at !== -1) { placed = true; return { ...g, items: [...g.items.slice(0, at + 1), ITEMS.estudio, ...g.items.slice(at + 1)] } }
      const before = ['equipoInm', 'oportunidades'].map((id) => g.items.findIndex((it) => it.id === id)).find((i) => i !== undefined && i !== -1)
      if (before !== undefined) { placed = true; return { ...g, items: [...g.items.slice(0, before), ITEMS.estudio, ...g.items.slice(before)] } }
      return g
    })
  }
  return groups
}

const LAPSED_LOCKS = new Set(['grupos', 'analitica', 'equipoInm'])

/**
 * PRO-15 (F57 w-resumen-gratis): Grupos and Analítica are pages Negocio adds —
 * shown locked, and still links, because they open the locked page (F58).
 * Grupos is added when the groups switch left it out.
 */
function gratisLock(it: NavItem): NavItem[] {
  if (it.id === 'propiedades') return [it, { ...ITEMS.grupos, locked: true, planLock: true }]
  if (it.id === 'grupos') return []
  if (it.id === 'analitica') return [{ ...it, beta: false, locked: true, planLock: true }]
  return [it]
}

/** The drawn order of a Gratis inmobiliaria's menu; everything else keeps its place after it. */
const GRATIS_ORDER = ['resumen', 'propiedades', 'grupos', 'analitica', 'equipoInm', 'oportunidades', 'tuPagina', 'plan']
function gratisOrder(items: NavItem[]): NavItem[] {
  if (!items.some((it) => it.id === 'propiedades')) return items
  const first = GRATIS_ORDER.flatMap((id) => items.filter((it) => it.id === id))
  return [...first, ...items.filter((it) => !GRATIS_ORDER.includes(it.id))]
}

/**
 * PRO-14 (F45 w-resumen-indep): an independent asesor without Negocio —
 * Mi panel is his Resumen, Mis propiedades is Propiedades, and Grupos and
 * Analítica (pages the plan adds) are shown locked. No Equipo: a team is an
 * inmobiliaria.
 */
function indepSwap(it: NavItem): NavItem[] {
  if (it.id === 'dashboard') return [ITEMS.resumen]
  if (it.id === 'misAnuncios') return [ITEMS.propiedades, { ...ITEMS.grupos, locked: true, inert: true }]
  if (it.id === 'analitica') return [{ ...it, beta: false, locked: true, inert: true }]
  return [it]
}

/** The drawn order of an independent asesor's Negocio pages; everything else keeps its place after them. */
const INDEP_ORDER = ['resumen', 'propiedades', 'grupos', 'analitica', 'oportunidades']
function indepOrder(items: NavItem[]): NavItem[] {
  if (!items.some((it) => it.id === 'resumen')) return items
  const first = INDEP_ORDER.flatMap((id) => items.filter((it) => it.id === id))
  return [...first, ...items.filter((it) => !INDEP_ORDER.includes(it.id))]
}

/** The business pages of the side menu, in the order the phone list of L78 (m-w-negocio) draws them. */
const NEGOCIO_ORDER = ['resumen', 'propiedades', 'grupos', 'analitica', 'estudio', 'equipoInm', 'oportunidades', 'tuPagina']

/**
 * Batch 4 (L78 m-w-negocio): on a phone there is no side menu, so the
 * inmobiliaria's row in Tú opens a list of her business pages — the side
 * menu's (only those she sees there, locks included), in the drawn order.
 * Empty for anyone not a member.
 */
export function negocioMenuItems(caps: Capabilities): NavItem[] {
  if (!caps.isMember) return []
  const side = new Map(getNavGroups(caps).flatMap((g) => g.items).map((it) => [it.id, it]))
  return NEGOCIO_ORDER.flatMap((id) => side.get(id) ?? [])
}

/**
 * NEG-13 (ADR-082, ADR-086): a member publishes only under her inmobiliaria — no Mis propiedades.
 * NEG-20: with her business pages on, Propiedades (the inmobiliaria's) takes its place, and
 * Resumen takes Mi panel's for an admin.
 */
function withoutOwnListingsForMember(groups: NavGroup[], caps: Capabilities): NavGroup[] {
  if (!caps.isMember) return groups
  return groups.map((g) => ({ ...g, items: g.items.flatMap((it) => negocioSwap(it, caps)) }))
}

/** One nav item as a member sees it: Mis propiedades gone or Propiedades, Mi panel or Resumen. */
function negocioSwap(it: NavItem, caps: Capabilities, withGroups = true): NavItem[] {
  const biz = caps.isMember ? caps.negocioPages : null
  // NEG-37: Grupos follows Propiedades in the sidebar; the five phone tabs keep their slots.
  if (it.id === 'misAnuncios') return biz ? (biz.groups && withGroups ? [ITEMS.propiedades, ITEMS.grupos] : [ITEMS.propiedades]) : caps.isMember ? [] : [it]
  if (it.id === 'dashboard' && biz?.resumen) return [ITEMS.resumen]
  return [it]
}

function navGroupsByRole(caps: Capabilities): NavGroup[] {
  const { dashboard, misAnuncios, analitica, misListas, pagos, miPerfil, oportunidades, miRegistroAgente, aplicaciones } = ITEMS

  // "Ing. de Software" (the internal dev board) and "Números" (internal metrics) are
  // both allowlist-gated staff tools and are placed identically: inside the
  // Admin section for dual-role admins, appended as final entries for everyone
  // else who's allowed. Most users get neither.
  const internal = internalItems(caps)

  if (caps.isAdmin && caps.isRealtor) {
    return [
      { label: 'Principal', items: [dashboard, misAnuncios, analitica, misListas, pagos, miPerfil] },
      { label: 'Asesor',    items: [oportunidades, miRegistroAgente] },
      { label: 'Admin',     items: [aplicaciones, ...internal] },
    ]
  }
  if (caps.isRealtor) {
    return [{ items: [dashboard, oportunidades, misAnuncios, analitica, misListas, pagos, miRegistroAgente, miPerfil, ...internal] }]
  }
  if (caps.isAdmin) {
    return [{ items: [dashboard, aplicaciones, misAnuncios, analitica, misListas, pagos, miPerfil, ...internal] }]
  }
  return [{ items: [dashboard, misAnuncios, analitica, misListas, pagos, miPerfil, ...internal] }]
}

/**
 * Mobile bottom tab bar has space for ~5 items only. Returns the top-5
 * most important items by role, using a different priority order than the
 * sidebar to ensure every role's primary action fits within the limit.
 *
 * For admin+realtor (dual role) the sidebar's flattened order would push
 * Aplicaciones to position 7 (beyond the tab limit). Here we promote it.
 */
export function getMobileNavItems(caps: Capabilities): NavItem[] {
  const { dashboard, misAnuncios, misListas, pagos, miPerfil, oportunidades, aplicaciones } = ITEMS

  // Each role's tabs in priority order, "Mi perfil" always last.
  const base =
    caps.isAdmin && caps.isRealtor ? [dashboard, oportunidades, aplicaciones, misAnuncios, miPerfil] :
    caps.isRealtor                 ? [dashboard, oportunidades, misAnuncios, misListas, miPerfil] :
    caps.isAdmin                   ? [dashboard, aplicaciones, misAnuncios, pagos, miPerfil] :
                                     [dashboard, misAnuncios, misListas, pagos, miPerfil]

  // NEG-13: a member has no Mis propiedades; Guardados, else Pagos, else Analítica takes its tab.
  // NEG-20: with her business pages on, Propiedades takes it (and Resumen Mi panel's, for an admin).
  const roleTabs = caps.isMember && caps.negocioPages
    ? base.flatMap((t) => negocioSwap(t, caps, false))
    : caps.isMember
    ? (() => {
        const kept = base.filter((t) => t.id !== 'misAnuncios')
        const fill = [misListas, pagos, ITEMS.analitica].find((t) => !kept.includes(t))
        return fill ? [...kept.slice(0, -1), fill, ...kept.slice(-1)] : kept
      })()
    : base
  // PRO-14: an independent asesor's Resumen and Propiedades take their tabs (no locks on a phone tab).
  const indepTabs = caps.indepNegocio && !caps.isMember
    ? roleTabs.flatMap((t) => (t.id === 'dashboard' ? [ITEMS.resumen] : t.id === 'misAnuncios' ? [ITEMS.propiedades] : [t]))
    : roleTabs
  const tabs = withInternalTabs(indepTabs, internalItems(caps))
  // LEAD-07: while the `leads` switch is on, Visitas takes the tab just before
  // Mi perfil; what it squeezes out stays in the desktop sidebar.
  if (!caps.showVisitas) return tabs
  return [...tabs.slice(0, -2), ITEMS.visitas, ...tabs.slice(-1)]
}

/**
 * The bottom-tab bar only fits 5 items. Internal staff tabs slot in right after
 * the role's two headline tabs and the slate is trimmed back to 5, keeping
 * "Mi perfil" pinned to the end. Whatever gets squeezed out is still reachable
 * from the desktop sidebar.
 */
function withInternalTabs(base: NavItem[], internal: NavItem[]): NavItem[] {
  if (internal.length === 0) return base
  const profile = base.slice(-1)
  const rest = base.slice(0, -1)
  const merged = [...rest.slice(0, 2), ...internal, ...rest.slice(2)]
  return [...merged.slice(0, 4), ...profile]
}
