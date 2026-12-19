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
