// LST-10b — the words of the page the «Necesitamos la autorización del dueño» email opens (Batch D2: Z41–Z42,
// Z47–Z49, Z55 and the phone widths m-w-z-aut-*). As drawn; nothing else reaches the screen from the server.

export const AUTH_WORDS = {
  label: 'Autorización del dueño',
  title: 'Envía la autorización del dueño',
  intro: (placeDe: string) => `El dueño ${placeDe} dice que no autorizó tu publicación. Mientras lo revisamos, no se muestra en el mapa.`,
  badgeHidden: 'No se muestra',
  badgeReview: 'En revisión',
  phoneSub: 'Publicada por ti · no se muestra',
  document: 'Documento',
  dropTitle: 'Sube una foto o un PDF',
  dropHint: 'Que se lean el nombre del dueño, la casa y la fecha.',
  choose: 'Elegir archivo',
  remove: 'Quitar',
  send: 'Enviar la autorización',
  sending: 'Enviando…',
  privateLine: 'Solo la ve nuestro equipo.',
  noneLine: 'Si no la tienes, retiramos la publicación.',
  // after the listing was removed (Z55, «Lo abre «Subir la autorización» del correo»)
  removedTitle: 'Retiramos tu publicación',
  removedLine: 'Si tienes la autorización del dueño, súbela y la revisamos.',
  // sent (Z42)
  sentTitle: 'Recibimos tu autorización',
  sentLine: 'La revisamos y te avisamos por correo. Mientras tanto, tu publicación sigue sin mostrarse en el mapa.',
  sentAt: 'Enviada',
  sentFile: 'Archivo',
  goProperties: 'Ir a Mis propiedades',
  // Z55
  alreadyTitle: 'Ya recibimos una autorización',
  alreadyLine: 'La estamos revisando. Te avisamos por correo.',
  missingTitle: 'No encontramos esto',
  missingLine: 'Entra con la cuenta que publicó la casa.',
  // the red lines
  badType: 'Ese archivo no es una foto ni un PDF. Elige una foto o un PDF.',
  tooBig: 'Ese archivo es muy grande. Prueba con una foto más liviana o un PDF más corto.',
  tooBigSub: 'muy pesada',
  failed: 'No pudimos enviarla. Vuelve a intentarlo.',
} as const

/** The sentences the server may answer with (owner-authorisation.js MESSAGES): only these are ever shown. */
export const SERVER_BAD_TYPE = AUTH_WORDS.badType
export const SERVER_TOO_BIG = AUTH_WORDS.tooBig

/** «Casa» / «Departamento» … → how a file reads in the row: «PDF · 1,2 MB», «Foto · 3,4 MB». */
export function fileSub(kind: 'pdf' | 'photo', bytes: number, tooBig = false): string {
  const label = kind === 'pdf' ? 'PDF' : 'Foto'
  if (tooBig) return `${label} · ${AUTH_WORDS.tooBigSub}`
  const mb = bytes / (1000 * 1000)
  const size = mb >= 1 ? `${mb.toFixed(1).replace('.', ',')} MB` : `${Math.max(1, Math.round(bytes / 1000))} KB`
  return `${label} · ${size}`
}

const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']

/** «11 de diciembre, 16:30» in Lima time (the page's «Enviada» row). */
export function sentWhen(ms: number): string {
  const lima = new Date(ms - 5 * 60 * 60 * 1000)
  const hh = String(lima.getUTCHours()).padStart(2, '0')
  const mm = String(lima.getUTCMinutes()).padStart(2, '0')
  return `${lima.getUTCDate()} de ${MONTHS[lima.getUTCMonth()]}, ${hh}:${mm}`
}

/** «11 de diciembre» (the phone's «Enviada el …»). */
export function sentDay(ms: number): string {
  const lima = new Date(ms - 5 * 60 * 60 * 1000)
  return `${lima.getUTCDate()} de ${MONTHS[lima.getUTCMonth()]}`
}
