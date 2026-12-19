// GAP-02 (ADR-099 #8, #4) — the words and small rules of the listing's ⋯
// menu on the website (A25 w-x-listingmore), Reporte enviado (A22
// w-x-reportsent) and ¿A quién quieres bloquear? (A23 w-x-block), kept out of
// the components so each rule has one test.
import type { Offerer } from '@/app/features/listings/detail/listingPageWords'
import type { BlockedOwner } from '@/app/features/blocking/blockedOwnersStore'

/** Moves Reportar into the ⋯ and adds Bloquear usuario. Off: the page as before. */
export const LISTING_MORE_SWITCH = 'webListingMore'

/** As drawn (A22, A23, A25) and as the app says them. */
export const REPORT_BLOCK_WORDS = {
  more: 'Más opciones',
  menu: { map: 'Ver en el mapa', report: 'Reportar', block: 'Bloquear usuario' },
  reasonsTitle: 'Selecciona el motivo del reporte',
  thanks: 'Gracias, lo revisamos',
  /** Only to an account: the server writes back to signed-in reporters, never to a visitor. */
  willTell: 'Te avisamos qué decidimos.',
  done: 'Listo',
  failedTitle: 'No se pudo enviar',
  failedLine: 'No pudimos enviar tu reporte. Revisa tu conexión e inténtalo de nuevo.',
  failedOk: 'Entendido',
  blockTitle: '¿A quién quieres bloquear?',
  blockLine: 'No verás sus propiedades en oqupa.com ni en la app.',
  cancel: 'Cancelar',
  block: 'Bloquear',
  blocked: 'Usuario bloqueado',
  blockFailed: 'No pudimos bloquear a este usuario. Vuelve a intentarlo.',
} as const

/**
 * «¿Bloquear a Lucía?» — an asesor by the first word of the name. A private
 * owner is only «Dueño directo» in public (concept rule 4), so never named.
 */
export function blockQuestion(offerer: Offerer): string {
  if (offerer.kind !== 'asesor') return '¿Bloquear a quien la publicó?'
  const first = offerer.name.trim().split(/\s+/)[0]
  return first ? `¿Bloquear a ${first}?` : '¿Bloquear a quien la publicó?'
}

export interface OfferForBlock {
  listing: { id: string; ownerId: string }
  offerer: Offerer
}

export interface BlockTarget {
  ownerId: string
  offerer: Offerer
  /** What is kept with the block: the name and photo she saw, nothing more. */
  stored: BlockedOwner
}

/**
 * Everyone who offers the house, once each, in the offers' order — never
 * herself, never someone already blocked.
 */
export function blockTargetsOf(
  offers: OfferForBlock[],
  { me, blocked }: { me: string | null; blocked: ReadonlySet<string> },
): BlockTarget[] {
  const seen = new Set<string>()
  const out: BlockTarget[] = []
  for (const { listing, offerer } of offers) {
    const ownerId = listing.ownerId
    if (!ownerId || ownerId === me || blocked.has(ownerId) || seen.has(ownerId)) continue
    seen.add(ownerId)
    const stored: BlockedOwner = { ownerId, name: offerer.name }
    if (offerer.photoKey) stored.photoKey = offerer.photoKey
    out.push({ ownerId, offerer, stored })
  }
  return out
}
