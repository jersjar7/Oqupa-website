// DISC-27 — Reportar asks whom first (w-report, m-w-reportar) and «Esta es mi propiedad» (w-report-mine): the
// words and small rules, kept out of the components so each has one test. Both are behind `webSharedReport`
// (on top of the ⋯ menu's `webListingMore`); off, Reportar is the one-tap list as before.
import type { Offerer } from '@/app/features/listings/detail/listingPageWords'
import type { ReportReason } from '@/lib/reportReasons'
import type { OfferForBlock } from './reportBlockWords'

export const SHARED_REPORT_SWITCH = 'webSharedReport'
/** The server's switch for the owner's claim (claimOwnProperty): the row and the link only show while it is on. */
export const OWNER_CLAIM_SWITCH = 'ownerClaim'

export const REPORT_WHOM_WORDS = {
  title: 'Reportar propiedad',
  lead: 'El equipo de Oqupa la revisa. Quien la publicó no sabrá que fuiste tú.',
  whom: '¿A quién reportas?',
  hint: 'Elige a quién reportas para enviar. Después puedes bloquearlo.',
  hintOne: 'Elige el motivo para enviar. Después puedes bloquear a quien la publicó.',
  send: 'Enviar reporte',
  owner: '¿Es tu casa y no autorizaste esta publicación?',
  ownerLink: 'Esta es mi propiedad',
  close: 'Cerrar',
} as const

/**
 * The five reasons as drawn (w-report). The server only knows the app's wording (report-cases.js REASON_OF_WORDS:
 * any other text becomes «other»), so each drawn reason is sent as the nearest stored one. «Me pidieron dinero por
 * adelantado» has no stored twin yet and goes as «Otro».
 */
export const DRAWN_REASONS: ReadonlyArray<{ label: string; stored: ReportReason }> = [
  { label: 'Ya se vendió o alquiló', stored: 'Propiedad no existe' },
  { label: 'El precio o los datos son falsos', stored: 'Información incorrecta' },
  { label: 'Las fotos no son de esta propiedad', stored: 'Fotos inapropiadas' },
  { label: 'Me pidieron dinero por adelantado', stored: 'Otro' },
  { label: 'Otro motivo', stored: 'Otro' },
]

export interface WhomOption {
  /** The listing that is reported: the chosen offer. */
  listingId: string
  ownerId: string
  offerer: Offerer
  /** What the chip says: «Dueño directo» twice becomes «Dueño directo 2». */
  label: string
}

/**
 * Everyone who offers the house except the reporter, one chip per offer in the offers' order. Two private
 * owners are both «Dueño directo» in public, so the second reads «Dueño directo 2» to tell them apart.
 */
export function whomOptionsOf(offers: OfferForBlock[], me: string | null): WhomOption[] {
  const seen = new Map<string, number>()
  const out: WhomOption[] = []
  for (const { listing, offerer } of offers) {
    if (!listing.ownerId || listing.ownerId === me) continue
    if (out.some((o) => o.listingId === listing.id)) continue
    const n = (seen.get(offerer.name) ?? 0) + 1
    seen.set(offerer.name, n)
    out.push({ listingId: listing.id, ownerId: listing.ownerId, offerer, label: n > 1 ? `${offerer.name} ${n}` : offerer.name })
  }
  return out
}

// «Esta es mi propiedad» (w-report-mine).
export const OWNER_CLAIM_WORDS = {
  title: '¿Es tu propiedad?',
  menu: 'Es mi propiedad',
  mark: (n: number) => (n === 1 ? 'Marca si autorizaste esta publicación' : `Marca a quién autorizaste de los ${n} que la ofrecen`),
  authorised: 'La autoricé',
  notice: 'Cada uno tiene 3 días de aviso; solo se quita su oferta.',
  noticeOne: 'Tiene 3 días de aviso.',
  cancel: 'Cancelar',
  submit: 'No los autoricé',
  submitOne: 'No la autoricé',
  dniTitle: 'Después confirmamos con tu DNI que eres el dueño',
  dniLine: 'Una foto de tu DNI y una selfie. Toma 2 minutos.',
  dniButton: 'Confirmar con mi DNI',
  sending: 'Enviando…',
  failed: 'No pudimos enviar tu pedido. Revisa tu conexión e inténtalo de nuevo.',
  done: 'Listo',
  review: 'Una persona del equipo lo revisa.',
  doneTitle: 'Confirmamos que eres tú',
  doneBody: 'Lo que no autorizaste sale del mapa mientras el equipo lo revisa.',
  waitBody: 'Te avisamos cuando terminemos de revisar.',
} as const

/** The server's own sentences for the claim (owner-claim.js MESSAGES): only these reach the screen. */
export const CLAIM_GENERIC = 'No pudimos completar el pedido. Intenta de nuevo.'
