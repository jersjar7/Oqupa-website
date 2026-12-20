// PRO-16 — the pure rules of «Tu perfil y QR» for an independent asesor
// (concept F49 w-editagent, F54/F55 w-editagent-error, L94/L99/L100 on the
// phone): every word as drawn, how «Sobre mí» is counted and cleaned, how the
// saved name is split into the four fields and joined back, and what a
// refusal of the server means. Same words and rules as the app (PRO-01,
// PRO-01b; asesor_profile.dart) so the same text reads the same on both.
import { fullNameFrom, nameFieldErrors, type NameParts } from '@/app/features/entrar/emailSignUp'

/** The server's switches and this page's own, in config/capabilities. */
export const ASESOR_PROFILE_SWITCH = 'webAsesorProfile'
export const ASESOR_ABOUT_SWITCH = 'asesorAbout'

export const W = {
  title: 'Tu perfil y QR',
  back: 'Negocio',
  viewMine: 'Ver mi perfil',
  save: 'Guardar',
  saving: 'Guardando…',
  seenAs: 'Así te verán',
  nameLabel: 'Tu nombre, como en tu DNI',
  first: 'Primer nombre',
  others: 'Otros nombres',
  optional: 'opcional',
  paternal: 'Apellido paterno',
  maternal: 'Apellido materno',
  noMaternal: 'No tengo apellido materno',
  seenAsLead: 'Los compradores te ven como ',
  seenAsTail: '. Si cambias tu nombre, revisamos de nuevo tu registro MVCS.',
  aboutLabel: 'Sobre mí',
  aboutHelper: 'Se ve en tu perfil',
  aboutRefused: 'Sin teléfonos, correos, enlaces ni @. Los compradores te escriben desde tu perfil.',
  districtsLabel: 'Distritos donde trabajas',
  districtsLine: 'Desde aquí te llegan las Oportunidades.',
  districtsEmpty: 'Elige los distritos',
  mvcsLabel: 'Registro MVCS',
  mvcsLine: 'Confirmado. Si cambió, ',
  mvcsWrite: 'escríbenos',
  contactLine: (masked: string) => `Quien entra para contactarte te escribe a tu celular confirmado, ${masked}. Tu perfil no lo muestra.`,
  whatsapp: 'WhatsApp',
  follow: 'Seguir',
  independent: 'Asesor independiente',
  worksIn: (places: string[]) => (places.length === 0 ? '' : places.length === 1 ? `Trabaja en ${places[0]}` : `Trabaja en ${places.slice(0, -1).join(', ')} y ${places[places.length - 1]}`),
  mvcs: (n: string) => `Registro MVCS N.º ${n}`,
  copy: 'Copiar',
  copied: 'Enlace copiado',
  copyFailed: 'No se pudo copiar el enlace.',
  downloadFailed: 'No se pudo descargar el QR.',
  download: 'Descargar QR',
  saved: 'Guardamos tu perfil',
  failed: 'No pudimos guardar tu perfil. Revisa tu conexión.',
  loadFailed: 'No pudimos abrir tu perfil.',
  retry: 'Reintentar',
  needDistrict: 'Elige al menos un distrito.',
} as const

/** The drawn «N / 300»; the server refuses more. */
export const ABOUT_MAX = 300

type Segmenter = { segment: (t: string) => Iterable<{ segment: string }> }
const SegmenterCtor = (Intl as unknown as { Segmenter?: new (l: string, o: { granularity: 'grapheme' }) => Segmenter }).Segmenter
const segmenter = SegmenterCtor ? new SegmenterCtor('es', { granularity: 'grapheme' }) : null
const letters = (text: string): string[] => (segmenter ? Array.from(segmenter.segment(text), (s) => s.segment) : Array.from(text))

/** Letters as a person counts them (one emoji = 1), like the server. */
export function aboutLength(text: string): number {
  return letters(text).length
}

/** Typing stops at 300 letters. */
export function clampAbout(text: string): string {
  const parts = letters(text)
  return parts.length <= ABOUT_MAX ? text : parts.slice(0, ABOUT_MAX).join('')
}

/** What is sent: line breaks made plain, the ends trimmed. */
export function normalizeAbout(text: string): string {
  return text.replace(/\r\n?/g, '\n').trim()
}

/** The profile's `about` when it is what the server publishes; anything else is not shown. */
export function publishedAbout(v: unknown): string | null {
  if (typeof v !== 'string' || v.length > 2400) return null
  const t = v.trim()
  return t && aboutLength(t) <= ABOUT_MAX ? t : null
}

export type AboutOutcome = { kind: 'saved'; about: string | null } | { kind: 'refused'; reason: 'contact' | 'too_long' } | { kind: 'failed' }

/** What `saveAsesorAbout` answered or threw, as the screen needs it. Never the SDK's words, never the text. */
export function aboutOutcome(answer: unknown, error: unknown): AboutOutcome {
  if (error) {
    const e = error as { code?: unknown; details?: { reason?: unknown } | null }
    const reason = e.details && typeof e.details === 'object' ? e.details.reason : undefined
    const code = typeof e.code === 'string' ? e.code.replace(/^functions\//, '') : ''
    if (code === 'invalid-argument' && (reason === 'contact' || reason === 'too_long')) return { kind: 'refused', reason }
    return { kind: 'failed' }
  }
  const a = answer as { ok?: unknown; about?: unknown } | null
  if (a && a.ok === true) return { kind: 'saved', about: typeof a.about === 'string' && a.about.trim() ? a.about : null }
  return { kind: 'failed' }
}

const PARTICLES = new Set(['de', 'del', 'la', 'las', 'los', 'y', 'e', 'da', 'di', 'van', 'von'])

/**
 * The saved name split as Peru writes it: the first word, then other given
 * names, then two surnames (a joining word — «de la Cruz» — stays with the
 * surname it starts). He checks and fixes it before saving.
 */
export function splitName(name: string | null | undefined): NameParts {
  const words = (name ?? '').trim().split(/\s+/).filter(Boolean)
  if (words.length === 0) return { first: '', others: '', paternal: '', maternal: '' }
  const groups: string[] = []
  let pending: string[] = []
  words.forEach((w, i) => {
    if (i > 0 && i < words.length - 1 && PARTICLES.has(w.toLowerCase())) { pending.push(w); return }
    groups.push([...pending, w].join(' '))
    pending = []
  })
  if (pending.length) groups.push(pending.join(' '))
  const [first = '', ...rest] = groups
  if (rest.length === 0) return { first, others: '', paternal: '', maternal: '' }
  if (rest.length === 1) return { first, others: '', paternal: rest[0]!, maternal: '' }
  return { first, others: rest.slice(0, -2).join(' '), paternal: rest[rest.length - 2]!, maternal: rest[rest.length - 1]! }
}

/** The four fields' errors; «No tengo apellido materno» leaves the maternal one out. */
export function profileNameErrors(parts: NameParts, noMaternal: boolean) {
  const errs = nameFieldErrors(noMaternal ? { ...parts, maternal: '' } : parts)
  if (noMaternal) delete errs.maternal
  return errs
}

export function joinName(parts: NameParts, noMaternal: boolean): string {
  return fullNameFrom(noMaternal ? { ...parts, maternal: '' } : parts)
}

/** «+51 9** *** 377» from his confirmed phone; null when it is not a Peruvian mobile. */
export function maskedPhone(phone: string | null | undefined, countryCode?: string | null): string | null {
  // Only a Peruvian number is masked as +51 (the account may hold another country's).
  if (countryCode && !/^(\+?51|peru|perú)$/i.test(countryCode.trim())) return null
  const digits = (phone ?? '').replace(/\D/g, '')
  const mobile = digits.length === 11 && digits.startsWith('51') ? digits.slice(2) : digits.length === 9 ? digits : ''
  return /^9\d{8}$/.test(mobile) ? `+51 9** *** ${mobile.slice(-3)}` : null
}
