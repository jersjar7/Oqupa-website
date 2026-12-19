// RE-01 (concept E15 w-misprops-held): the words of a listing the Oqupa team
// took down, on the owner's Mis propiedades. The same words as the app's
// (oqupa HeldListingWords). The reason sentences say what the takedown email's
// «no cumple nuestras reglas: …» says (functions/lib/moderation-mail.js
// REMOVAL_LINES), as a sentence of their own.

export const HELD_WORDS = {
  pill: 'En revisión',
  title: 'No se muestra en el mapa mientras la revisamos.',
  notDeleted: 'No la borramos: corrígela y la revisamos de nuevo.',
  fix: 'Corregir',
  errorQuestion: '¿Crees que es un error?',
  writeUs: 'Escríbenos',
  helpPath: '/app/ayuda',
} as const

const REASONS: Record<string, string> = {
  incorrect_info: 'La información no corresponde a la propiedad.',
  inappropriate_photos: 'Tiene fotos que no se pueden mostrar en Oqupa.',
  spam: 'Es publicidad, no una propiedad en venta o alquiler.',
  not_available: 'La propiedad no existe o ya no está disponible.',
  misleading_price: 'El precio publicado no es el real.',
  not_authorised: 'No tenemos la autorización del dueño para mostrarla.',
}

/** The reason as one sentence; null for `other` or a code it does not know. */
export function heldReasonLine(code: string | null | undefined): string | null {
  return code && Object.prototype.hasOwnProperty.call(REASONS, code) ? REASONS[code]! : null
}
