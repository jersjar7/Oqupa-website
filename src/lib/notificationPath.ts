// Where a notification opens on the website (NOT-01) — the website half of the
// app's notification_router.dart. The bell and the list that use it come with
// DISC-19, which also builds the page at NOTIFICATIONS_PAGE_PATH.
//
// The types and their targets come from notification-catalogue.json, a copy of
// the app repo's functions/lib/notification-catalogue.json (the one list). Copy
// the file again whenever a type is added there; a test compares the two when
// the app repo sits beside this one.
import catalogue from './notification-catalogue.json'

/** Every type whose screen is not built yet, and any unknown type, opens here. */
export const NOTIFICATIONS_PAGE_PATH = '/app/notificaciones'

type WebTarget =
  | 'propertyDetail'
  | 'userProperties'
  | 'agentAssignments'
  | 'leads'
  | 'profile'
  | 'paymentHistory'
  | 'home'
  | 'notifications'
  | 'activity'
  | 'contactos'

const TARGETS: ReadonlyMap<string, WebTarget> = new Map(
  catalogue.types.map((t) => [t.type, t.web as WebTarget]),
)

export const KNOWN_NOTIFICATION_TYPES: ReadonlySet<string> = new Set(TARGETS.keys())

const FIXED: Record<Exclude<WebTarget, 'propertyDetail'>, string> = {
  userProperties: '/app/listings',
  agentAssignments: '/app/leads',
  leads: '/app/leads',
  profile: '/app/profile',
  paymentHistory: '/app/payments',
  home: '/explorar',
  notifications: NOTIFICATIONS_PAGE_PATH,
  activity: '/app/actividad',
  // LEAD-07: a new lead opens Visitas, whose one section today is Contactos.
  contactos: '/app/visitas',
}

const property = (id: string) => `/property/${encodeURIComponent(id)}`

/**
 * The path a notification of `type` opens. `data` is the record's data map
 * (string ids, as the server writes them).
 */
export function notificationPath(type: string, data: Record<string, unknown>): string {
  const target = TARGETS.get(type)
  if (!target) return NOTIFICATIONS_PAGE_PATH
  // IA-32: what your AI sends opens the screen it is about (b-ia-act-notif). An id that is not a plain id opens nothing special.
  const ai = aiNotificationPath(type, data)
  if (ai) return ai
  // STU-WEB-PROJ: «Tu video está listo» and «No pudimos hacer tu video» open that project's page.
  if (type === 'studioProjectReady' || type === 'studioProjectFailed') {
    const id = typeof data.projectId === 'string' && PLAIN_ID.test(data.projectId) ? data.projectId : null
    if (id) return `/app/estudio/proyectos/${id}`
  }
  // NEG-15c: her reminders about her asesor open that question (E10).
  if (type === 'ownerAsk' && typeof data.listingId === 'string' && data.listingId) {
    return `${FIXED.userProperties}?tuAsesor=${encodeURIComponent(data.listingId)}`
  }
  if (target !== 'propertyDetail') return FIXED[target]

  if (type === 'newListingsDigest') {
    // One listing (single / returned / resurfaced) opens it; a group opens the
    // map — the website has no page for just that batch.
    const ids = String(data.listingIds ?? '')
      .split(',')
      .map((id) => id.trim())
      .filter(Boolean)
    const [only] = ids
    return data.kind !== 'group' && ids.length === 1 && only ? property(only) : FIXED.home
  }

  const listingId = typeof data.listingId === 'string' ? data.listingId : ''
  if (listingId) return property(listingId)
  // Same fallback as the app for a lost boost; any other listing notice
  // without its id is still readable in the list.
  return type === 'boostLost' ? FIXED.userProperties : NOTIFICATIONS_PAGE_PATH
}

const PLAIN_ID = /^[A-Za-z0-9_-]{1,128}$/
const AI_BASE = '/ajustes/conexiones-ia'

/** «Tu IA espera tu aprobación» → that approval; a permission asked, denied access or an ending connection → that connection; a bulk change done → Actividad de tu IA. */
function aiNotificationPath(type: string, data: Record<string, unknown>): string | null {
  const id = (k: string) => (typeof data[k] === 'string' && PLAIN_ID.test(data[k] as string) ? (data[k] as string) : null)
  switch (type) {
    case 'approvalWaiting': {
      // STU-SPEND-APPROVAL: a member asked to create a video with the company's credits. The administrator's notice opens that request;
      // the member's answer opens «Creando tu video» (approved) or her «Revisa tu video» again (rejected).
      if (data.kind === 'studioSpend') {
        const q = id('quoteId'); const p = id('projectId'); const j = id('jobId'); const r = id('requestId')
        if (data.outcome === 'approved') return p && j ? `/app/estudio/creando/${p}/${j}` : '/app/estudio/proyectos'
        if (data.outcome === 'rejected') return r ? `/app/estudio/video/${r}/opciones` : '/app/estudio'
        return q ? `${AI_BASE}/aprobaciones/video/${q}` : `${AI_BASE}/aprobaciones`
      }
      const a = id('approvalId'); return a ? `${AI_BASE}/aprobaciones/${a}` : `${AI_BASE}/aprobaciones`
    }
    case 'aiPermissionRequested': case 'aiAccessDenied': case 'aiConnectionExpiring': case 'aiConnectionByAdmin': case 'aiConnectionRoleChanged': {
      const c = id('connectionId'); return c ? `${AI_BASE}/${c}` : AI_BASE
    }
    case 'aiChangesDone': return `${AI_BASE}/actividad`
    default: return null
  }
}
