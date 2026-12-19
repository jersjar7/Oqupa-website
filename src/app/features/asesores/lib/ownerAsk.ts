// NEG-15c — the owner whose asesor joined an inmobiliaria, on the website
// (concept E10 over Mis propiedades, L87 on a phone, E11 the toast after
// SEGUIR; ADR-086 #7, ADR-099 #9). Her house is never moved; she is asked:
// SEGUIR CON MIGUEL / ELEGIR OTRO ASESOR / Ya no quiero ayuda. With the
// server's `ownerAskLapse` on, day 30 without an answer gives the house back
// to her, so the window says until when.
//
// The words are the app's (oqupa lib/models/1_domain/features/inmobiliarias/
// owner_ask.dart OwnerAskWords) word for word: his name, never «él» (his
// gender is unknown). The dates are the server's (functions/lib/
// owner-ask-words.js): her last day is the Lima day before day 30.

export interface OwnerAsk {
  listingId: string
  asesorName: string | null
  photoKey: string | null
  inmName: string
  district: string | null
  propertyType: string | null
  /** When the question stops being asked (ms); null unknown. */
  expiresAt: number | null
}

export type OwnerAskAnswer = 'keep' | 'other' | 'none'

// The stored type → [the noun, feminine?]. "propiedad" when unknown.
const NOUNS: Record<string, [string, boolean]> = {
  casa: ['casa', true],
  departamento: ['departamento', false],
  terreno: ['terreno', false],
  oficina: ['oficina', true],
  local: ['local', false],
  hospedaje: ['alojamiento', false],
  habitacion: ['habitación', true], // stored-value
}
const nounOf = (a: OwnerAsk): [string, boolean] => NOUNS[a.propertyType ?? ''] ?? ['propiedad', true]
const firstOf = (a: OwnerAsk): string | null => {
  const n = a.asesorName?.trim()
  return n ? n.split(/\s+/)[0]! : null
}

const HOUR = 3600e3
const DAY = 24 * HOUR
const LIMA_OFFSET = 5 * HOUR // Peru has no daylight saving
const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto',
  'septiembre', 'octubre', 'noviembre', 'diciembre']

const limaDayStart = (ms: number) => Math.floor((ms - LIMA_OFFSET) / DAY) * DAY + LIMA_OFFSET

/** «2 de enero»: her last day to answer (the Lima day before day 30). */
export function deadlineLabel(expiresAtMs: number): string {
  const d = new Date(limaDayStart(expiresAtMs) - DAY - LIMA_OFFSET)
  return `${d.getUTCDate()} de ${MONTHS[d.getUTCMonth()]}`
}

/**
 * "Asked once" on this browser, per reminder: before the 7-day reminder, after
 * it, and after the last-day one (each from 09:00 Lima), as the app.
 */
export function seenIdAt(a: OwnerAsk, nowMs: number): string {
  const base = `ownerAsk:${a.listingId}:${a.expiresAt ?? 0}`
  if (a.expiresAt == null) return base
  const last = limaDayStart(a.expiresAt) - DAY + 9 * HOUR
  if (nowMs >= last) return `${base}:l`
  if (nowMs >= last - 6 * DAY) return `${base}:w`
  return base
}

export const OWNER_ASK_COPY = {
  label: 'Tu asesor',
  title: (a: OwnerAsk) => `${a.asesorName?.trim() || 'Tu asesor'} ahora trabaja en ${a.inmName}`,
  helps: (a: OwnerAsk) => {
    const [noun] = nounOf(a)
    return a.district ? `Te ayuda con tu ${noun} en ${a.district}` : `Te ayuda con tu ${noun}`
  },
  /** `lapse`: the server's ownerAskLapse — day 30 gives the house back to her. */
  body: (a: OwnerAsk, lapse: boolean) => {
    const who = firstOf(a) ?? 'tu asesor'
    const [noun, fem] = nounOf(a)
    const until = lapse && a.expiresAt != null
      ? `Si no respondes hasta el ${deadlineLabel(a.expiresAt)}, los compradores te escribirán a ti. `
      : ''
    return `Si sigues con ${who}, ${a.inmName} también verá los mensajes de compradores de tu ${noun}. `
      + `Mientras decides, solo los ve ${who}. ${until}${fem ? 'La' : 'El'} ${noun} sigue siendo ${fem ? 'tuya' : 'tuyo'}.`
  },
  keep: (a: OwnerAsk) => `Seguir con ${firstOf(a) ?? 'tu asesor'}`,
  other: 'Elegir otro asesor',
  none: 'Ya no quiero ayuda',
  /** E11: the toast after SEGUIR. */
  kept: (a: OwnerAsk) => {
    const [noun] = nounOf(a)
    return `Sigues con ${firstOf(a) ?? 'tu asesor'}. ${a.inmName} también verá los mensajes de tu ${noun}.`
  },
  failed: 'No pudimos guardar tu respuesta. Vuelve a intentarlo.',
} as const

const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : null)

/** `ownerAsk.mine`'s answer → her open questions; null when it was refused or malformed. */
export function parseAsks(data: unknown): OwnerAsk[] | null {
  const d = data as { status?: unknown; asks?: unknown } | null | undefined
  if (!d || d.status !== 'ok' || !Array.isArray(d.asks)) return null
  const out: OwnerAsk[] = []
  for (const raw of d.asks) {
    if (!raw || typeof raw !== 'object') continue
    const m = raw as Record<string, unknown>
    const listingId = str(m.listingId)
    const inmName = str(m.inmName)
    if (!listingId || !inmName) continue
    out.push({
      listingId,
      asesorName: str(m.asesorName),
      photoKey: str(m.photoKey),
      inmName,
      district: str(m.district),
      propertyType: str(m.propertyType),
      expiresAt: typeof m.expiresAt === 'number' ? m.expiresAt : null,
    })
  }
  return out
}

const SEEN_KEY = (uid: string) => `oqupa.ownerAsk.seen.${uid}`

/** Whether this browser already showed `id` to `uid`. Storage off: never seen. */
export function wasSeen(uid: string, id: string): boolean {
  try {
    const raw = localStorage.getItem(SEEN_KEY(uid))
    return raw ? (JSON.parse(raw) as unknown[]).includes(id) : false
  } catch {
    return false
  }
}

export function markSeen(uid: string, id: string): void {
  try {
    const raw = localStorage.getItem(SEEN_KEY(uid))
    const list = raw ? (JSON.parse(raw) as unknown[]).filter((x): x is string => typeof x === 'string') : []
    if (!list.includes(id)) list.push(id)
    localStorage.setItem(SEEN_KEY(uid), JSON.stringify(list.slice(-50)))
  } catch {
    /* a private window: she may be asked again, never wrongly answered */
  }
}
