// PUB-41 — the owner of a shared house, as pure rules and words (concept
// batch 3: w-pubdup-owner D12, w-pubdup-owner-dni D13, w-owner-waiting E22,
// w-status-reserved E20, w-stillreserved E21). No Firebase, no React.
//
// The screens take their data and their actions as props; the server's `ownerHouse`
// (spec 02 §2.3, 20 §10b) and the DNI check are called by the pages that use them, and
// nothing here is reached while the `sharedHouseOwner` switch is off.
import type { Gender } from '@/app/components/ui/StatusChip'

/** The server switch for the owner of a shared house; off on production. */
export const SHARED_HOUSE_OWNER_SWITCH = 'sharedHouseOwner'

/** The days an owner has to confirm with her DNI before the listing is turned off. */
export const OWNER_CONFIRM_DAYS = 7

const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']

/** «23 de diciembre» — the day in Lima (UTC−5, no summer time). */
export function limaDayWords(at: Date): string {
  const lima = new Date(at.getTime() - 5 * 3600 * 1000)
  return `${lima.getUTCDate()} de ${MONTHS[lima.getUTCMonth()]}`
}

export function validDate(d: unknown): d is Date {
  return d instanceof Date && !Number.isNaN(d.getTime()) && d.getTime() > 0
}

// --- D12 / D13 ---------------------------------------------------------------

export const OWNER_QUESTION_WORDS = {
  title: '¿Eres el dueño de esta casa?',
  info: [
    'Cuando confirmemos con tu DNI que eres el dueño, decides el estado de tu casa.',
    'No se publica hasta que confirmes tu DNI.',
  ],
  yes: 'Sí, soy el dueño',
  other: 'No, es otra casa',
  otherNote: 'lo revisamos',
  back: 'Atrás',
  youSub: 'Se verá como Dueño directo al confirmar tu DNI',
} as const

/** «Ya la ofrecen 2 asesores en Oqupa.» — the number agrees with the word. */
export function offeredBySubtitle(count: number): string {
  if (!Number.isInteger(count) || count < 1) return 'Ya la ofrecen en Oqupa.'
  return count === 1 ? 'Ya la ofrece 1 asesor en Oqupa.' : `Ya la ofrecen ${count} asesores en Oqupa.`
}

export const CONFIRM_IDENTITY_WORDS = {
  title: 'Confirma que eres tú',
  lead: 'Así decides el estado de tu casa. Toma 2 minutos.',
  steps: [
    { title: '1. Foto del frente de tu DNI', note: 'Dentro del marco, sin reflejos.' },
    { title: '2. Una selfie en vivo', note: 'La comparamos con la foto de tu DNI.' },
  ],
  privacy: 'Borramos tus fotos cuando termina la verificación, incluida la revisión de una persona si la pides.',
  waits: `Tu publicación espera tu DNI y no se ve en el mapa. Sin confirmar en ${OWNER_CONFIRM_DAYS} días, se desactiva.`,
  later: 'Ahora no',
  go: 'Continuar',
} as const

// --- CONFIRMAR CON MI DNI: what follows the consent (the results reuse NEG-44's words) ---------

export const OWNER_DNI_WORDS = {
  doneTitle: 'Confirmamos que eres tú',
  doneBody: 'Tu publicación ya se ve en el mapa y decides el estado de toda la casa. Ya borramos tus fotos.',
  lateTitle: 'Lo revisa una persona',
  lateBody: 'Confirmamos tu identidad, pero esta casa necesita que una persona del equipo la revise. Te escribimos.',
  timeout: 'No pudimos confirmar que eres tú. Inténtalo de nuevo.',
  done: 'Listo',
} as const

// --- E22 «Esperando tu DNI» ---------------------------------------------------

export const WAITING_DNI_WORDS = {
  chip: 'Esperando tu DNI',
  line: 'No se ve en el mapa hasta que confirmes que eres el dueño.',
  action: 'Confirmar con mi DNI',
} as const

/** «Si no confirmas antes del 23 de diciembre, se desactiva.»; null when the date is unknown. */
export function deadlineLine(deadline: Date | null | undefined): string | null {
  return validDate(deadline) ? `Si no confirmas antes del ${limaDayWords(deadline)}, se desactiva.` : null
}

// --- E20 / E21 the confirmed owner's house-wide Reservada ----------------------

/** «el departamento» / «la casa» — the noun with its article. */
export function houseNoun(propertyWord: string, gender: Gender): string {
  return `${gender === 'm' ? 'el' : 'la'} ${propertyWord.toLowerCase()}`
}

/** «Todo el departamento» / «Toda la casa». */
export function wholeHouse(propertyWord: string, gender: Gender): string {
  return `${gender === 'm' ? 'Todo' : 'Toda'} ${houseNoun(propertyWord, gender)}`
}

/** Under the chip, in her own row: «Todo el departamento: nadie recibe contactos nuevos». */
export function wholeHouseReservedLine(propertyWord: string, gender: Gender): string {
  return `${wholeHouse(propertyWord, gender)}: nadie recibe contactos nuevos`
}

/** «Te preguntamos de nuevo el 30 de diciembre»; null when the date is unknown. */
export function askAgainLine(at: Date | null | undefined): string | null {
  return validDate(at) ? `Te preguntamos de nuevo el ${limaDayWords(at)}` : null
}

/** The toast after reserving: «Reservaste todo el departamento. Le avisamos a Rosa.» */
export function reservedWholeToast(propertyWord: string, gender: Gender, othersShort: string[]): string {
  const head = `Reservaste ${wholeHouse(propertyWord, gender).toLowerCase()}.`
  if (othersShort.length === 0) return head
  if (othersShort.length === 1) return `${head} Le avisamos a ${othersShort[0]}.`
  if (othersShort.length === 2) return `${head} Les avisamos a ${othersShort[0]} y ${othersShort[1]}.`
  return `${head} Les avisamos a los demás.`
}

export const STILL_RESERVED_WORDS = {
  title: '¿Sigue reservado?',
  body: 'Sin respuesta dos veces seguidas, la reserva termina.',
  available: 'Ya está disponible',
  closed: (rental: boolean) => (rental ? 'Ya se alquiló' : 'Ya se vendió'),
  yes: 'Sigue reservado',
} as const

/** «Vale para todo el departamento. Sin respuesta dos veces seguidas, la reserva termina.» */
export function stillReservedBody(propertyWord: string, gender: Gender): string {
  return `Vale para ${wholeHouse(propertyWord, gender).toLowerCase()}. ${STILL_RESERVED_WORDS.body}`
}

/** «Departamento en Castilla · S/ 950 al mes · reservado desde el 16 de diciembre». */
export function stillReservedSummary(parts: { propertyWord: string; place: string; price: string | null; since: Date | null | undefined; gender: Gender }): string {
  const { propertyWord, place, price, since, gender } = parts
  const type = propertyWord.charAt(0).toUpperCase() + propertyWord.slice(1)
  const reserved = gender === 'm' ? 'reservado' : 'reservada'
  return [
    place ? `${type} en ${place}` : type,
    price ? price.replace(/ /g, '\u00a0') : null,
    validDate(since) ? `${reserved} desde el ${limaDayWords(since)}` : null,
  ].filter(Boolean).join(' · ')
}
