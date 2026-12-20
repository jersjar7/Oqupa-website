// RATE-03 — asesor ratings on the website (ADR-084, platform spec 04 §6), as
// drawn: B11 (his stars), B12 and B13 (the rating window), B14 («Tu
// calificación»). The twin of the app's RATE-02 (lib/models/.../ratings.dart):
// the same words, the same readings. The server side is RATE-01.

export const RATERS_MINIMUM = 5

export interface PublicRating { avg: number; count: number }
export interface RatingInvite {
  kind: 'visit' | 'chat'
  /** When the visit was (its start); null for a chat. */
  at: Date | null
  /** The asesor cancelled in the last hour: the ask skips «¿Fuiste?». */
  lateCancel: boolean
  usedAt: Date | null
  expiresAt: Date
  /** «¿Fuiste a la visita…?» comes first only for a visit that was held. */
  asksAttendance: boolean
}
export interface MyRating { stars: number }

const isPlain = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
const when = (v: unknown): Date | null => {
  if (v instanceof Date) return v
  if (isPlain(v) && typeof v.toDate === 'function') {
    const d = (v as { toDate: () => unknown }).toDate()
    return d instanceof Date ? d : null
  }
  return null
}

/** `asesorProfiles/{uid}.rating`: null unless a sane average from at least 5 people. */
export function parsePublicRating(raw: unknown): PublicRating | null {
  if (!isPlain(raw)) return null
  const { avg, count } = raw
  if (typeof avg !== 'number' || typeof count !== 'number' || !Number.isFinite(avg) || !Number.isFinite(count)) return null
  const n = Math.floor(count)
  if (n < RATERS_MINIMUM || avg < 1 || avg > 5) return null
  return { avg, count: n }
}

export const avgText = (avg: number): string => avg.toFixed(1)

/** `ratingInvites/{rater}_{asesor}`: the right to rate, written by the server. */
export function parseInvite(me: string, asesorUid: string, d: unknown): RatingInvite | null {
  if (!isPlain(d) || d.raterUid !== me || d.asesorUid !== asesorUid) return null
  const expiresAt = when(d.expiresAt)
  const basis = d.basis
  if (!expiresAt || !isPlain(basis)) return null
  const kind = basis.kind === 'chat' ? 'chat' : 'visit'
  const lateCancel = basis.lateCancel === true
  return { kind, at: when(basis.at), lateCancel, usedAt: when(d.usedAt), expiresAt, asksAttendance: kind === 'visit' && !lateCancel }
}

export const isInviteOpen = (i: RatingInvite, now: Date): boolean => i.usedAt === null && i.expiresAt.getTime() > now.getTime()

/** `asesorRatings/{asesor}_{rater}`: her own, unless she deleted it. */
export function parseMine(me: string, d: unknown): MyRating | null {
  if (!isPlain(d) || d.raterUid !== me || (d.deletedAt !== undefined && d.deletedAt !== null)) return null
  const s = d.stars
  return typeof s === 'number' && Number.isInteger(s) && s >= 1 && s <= 5 ? { stars: s } : null
}

const DAYS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado']
const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']

/** The words of the drawn screens, exactly as the app says them. */
export const RatingWords = {
  askTitle: (name: string) => `¿Fuiste a la visita con ${name}?`,
  starsTitle: (name: string) => `¿Cómo te fue con ${name}?`,
  yesWent: 'Sí, fui',
  noWent: 'No fui',
  otherPerson: 'Fui, pero me atendió otra persona',
  notNow: 'Ahora no',
  send: 'Enviar',
  privacy: 'Nadie ve tu nombre. Su perfil muestra solo el promedio, cuando tenga 5 calificaciones.',
  /** Drawn for 4 stars only («Muy bien»); the others follow the same scale (missing-designs.md). */
  starWord: (n: number) => ['', 'Muy mal', 'Mal', 'Regular', 'Muy bien', 'Excelente'][n] ?? '',
  chatLine: 'Por tu conversación por WhatsApp',
  /** «Tu visita del miércoles 9 de diciembre», the day as it was in Lima. */
  visitLine: (at: Date | null): string => {
    if (!at) return 'Tu visita'
    const lima = new Date(at.getTime() - 5 * 3600 * 1000)
    return `Tu visita del ${DAYS[lima.getUTCDay()]} ${lima.getUTCDate()} de ${MONTHS[lima.getUTCMonth()]}`
  },
  publicLine: (r: PublicRating) => `${avgText(r.avg)} · ${r.count} calificaciones`,
  updatedMondays: 'Se actualiza cada lunes',
  mineTitle: 'Tu calificación',
  delete: 'Borrar',
  change: 'Cambiar',
  mineNote: 'Solo tú la ves. Podrás cambiarla después de otra visita o conversación con ella.',
  mineNoteCanChange: 'Solo tú la ves.',
  deleteQuestion: '¿Borrar tu calificación?',
  deleteMessage: 'Se borrará el lunes, cuando se actualizan sus números.',
  /** Said when a command did not answer; never a raw server message. */
  failed: 'No pudimos completar el pedido. Intenta de nuevo.',
} as const

export type Attendance = 'noFui' | 'otraPersona'
