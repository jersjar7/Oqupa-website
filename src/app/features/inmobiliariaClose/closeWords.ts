// PLN-03 — the words of closing an inmobiliaria (concept w-close-confirm,
// w-close-others, w-close-done: F69–F71) and of an inmobiliaria without
// titular (w-resumen-notitular, w-resumen-heir: F79–F80). The server decides
// (PLN-00, inmobiliaria.close / .reopen); these only say it.

const DAY_MS = 24 * 3600e3
const LIMA_OFFSET_MS = 5 * 3600e3 // Peru has no daylight saving
const REOPEN_DAYS = 30
const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre',
  'noviembre', 'diciembre']

/** The end of the reopen window for a close made now — the server's own rule (inmobiliaria-close.js). */
export function reopenUntilOf(closedMs: number): number {
  const limaMidnight = Math.floor((closedMs - LIMA_OFFSET_MS) / DAY_MS) * DAY_MS + LIMA_OFFSET_MS
  return limaMidnight + (REOPEN_DAYS + 1) * DAY_MS
}

/** «16 de enero»: the last Lima day the window is open. */
export function reopenDayWords(untilMs: number): string {
  const d = new Date(untilMs - 1 - LIMA_OFFSET_MS)
  return `${d.getUTCDate()} de ${MONTHS[d.getUTCMonth()]}`
}

/** «18 de diciembre», a Lima day. */
function limaDay(ms: number): string {
  const d = new Date(ms - LIMA_OFFSET_MS)
  // A no-break space: «18» never ends a line alone (design review).
  return `${d.getUTCDate()}\u00a0de ${MONTHS[d.getUTCMonth()]}`
}

/** F69's first line, its count in bold; null when there is nothing to give back. */
export function listingsBackLine(n: number | null): { lead: string; count: string; rest: string } | null {
  if (n === 0) return null
  if (n === 1) return { lead: 'Tu ', count: 'propiedad', rest: ' vuelve a ti, a tu nombre, como está ahora, con sus números.' }
  return { lead: 'Tus ', count: n === null ? 'propiedades' : `${n} propiedades`, rest: ' vuelven a ti, a tu nombre, como están ahora, con sus números.' }
}

export function pageLine(slug: string | null, name: string): string {
  const page = slug ? `La página oqupa.com/${slug} y su QR dejan` : 'Su página y su QR dejan'
  return `${page} de abrir. Quien los abra verá que ${name} cerró su página.`
}

/** He stays an asesor (ADR-087 Q14); someone who never was one keeps his profile. */
export function profileLine(verifiedRealtor: boolean): string {
  return verifiedRealtor
    ? 'Sigues siendo asesor independiente, con tu perfil y tus calificaciones.'
    : 'Tu perfil sigue contigo.'
}

export const reopenLine = (day: string): string => `Puedes reabrirla hasta el ${day}.`

/** F70: members counted, never an invitation. */
export function othersLine(people: number | null): string {
  const rest = 'Si quieres dejarla tú, pásale la administración a alguien del equipo.'
  return people !== null && people > 1 ? `Hoy son ${people} personas. ${rest}` : rest
}

/** F71, from the server's answer. */
export function doneLine(returned: number, name: string, day: string): string {
  const parts: string[] = []
  if (returned === 1) parts.push('Tu propiedad ya está en Mis propiedades, a tu nombre.')
  else if (returned > 1) parts.push(`Tus ${returned} propiedades ya están en Mis propiedades, a tu nombre.`)
  if (day) parts.push(`Puedes reabrir ${name} hasta el ${day}.`)
  return parts.join(' ')
}

// ---- Without titular (03 §2.2 "Sin titular — the one definition") ----

export const notitularTitle = (name: string): string => `${name} no tiene titular`
export const NOTITULAR_BODY = 'Su titular eliminó su cuenta. Todo sigue funcionando, pero nadie puede unirse y el plan no se renovará. Oqupa le escribió al equipo.'
export const NOTITULAR_NEXT = 'Oqupa revisa tus documentos y te escribe.'

/**
 * The heir's banner. Until she accepts (or day 7) the titular is still the
 * titular (03 §2.2, "the one rule for the 7 days"), so the title says when her
 * account goes — the words the team's own notice uses — never that it went.
 */
export function heirTitle(fromName: string, deleteAt: number | null): string {
  return deleteAt === null ? `${fromName} eliminará su cuenta` : `${fromName} eliminará su cuenta el ${limaDay(deleteAt)}`
}

export const heirLine = (fromFirstName: string): string => `${fromFirstName} te eligió como titular.`
