// PUB-16 — the owner chooses an asesor who offered help, on the website.
//
// The words are the app's (PUB-15, oqupa lib/models/1_domain/features/
// asesores_interesados/asesor_choice.dart) word for word, plus the two the
// concept gives only the website: the Mis propiedades banners and "Ninguno por
// ahora". The choice itself is the gateway's `representation.choose`, stopping
// is `representation.stop` (oqupa functions/lib/gateway/representation-run.js);
// with the `commandGateway` switch off (production) the screen keeps today's
// invitation and says it is one.
import type { PropertyType } from '@/types/enums'
import { PROPERTY_TYPE_LABELS } from '@/types/enums'

export const ASESOR_COPY = {
  title: 'Asesores interesados',
  youChoose: 'Tú eliges a uno, o a ninguno.',
  chooseButton: (first: string) => `Elegir a ${first}`,
  whatsApp: 'WhatsApp',
  offered: (ago: string) => `Se ofreció ${ago}`,

  // The confirm window.
  question: (first: string) => `¿Trabajar con ${first}?`,
  getsWhatsApp: (first: string) => `${first} recibe tu WhatsApp.`,
  confirm: (first: string) => `Sí, elegir a ${first}`,
  cancel: 'Cancelar',
  invitationLine: (first: string) =>
    `Le enviamos una invitación a ${first}. Cuando acepte, recibe los mensajes de compradores.`,
  invite: (first: string) => `Sí, invitar a ${first}`,

  // Her asesor's card.
  worksWithName: (first: string) => `Trabajas con ${first}`,
  invitedName: (first: string) => `Invitaste a ${first}`,
  waitsForAnswer: 'Espera su respuesta.',
  stopButton: (first: string) => `Dejar de trabajar con ${first}`,
  stopQuestion: (first: string) => `¿Dejar de trabajar con ${first}?`,
  // The concept's window (w-x-stopagent); the app says the first sentence.
  stopMessage: 'Los compradores te escribirán a ti. Puedes elegir otro asesor cuando quieras.',
  stopAction: 'Dejar de trabajar',
  cancelInvitation: 'Cancelar invitación',
  cancelInvitationQuestion: (first: string) => `¿Cancelar la invitación a ${first}?`,

  // Mis propiedades.
  nowWorking: (first: string) => `Ahora trabajas con ${first}.`,
  sentWhatsApp: 'Le enviamos tu WhatsApp.',
  change: 'Cambiar',
  receivesMessages: (first: string) => `${first} recibe los mensajes de compradores.`,
  untilAccepts: (first: string) => `Los compradores te escriben a ti hasta que ${first} acepte.`,
  menuEntry: (count: number) => `Asesores interesados (${count})`,
  seeAsesores: 'Ver asesores',
  withAsesor: (full: string) => `Con ${full}`,
  noneForNow: 'Ninguno por ahora',

  switchButton: (first: string) => `Cambiar a ${first}`,
  switchConfirm: (first: string) => `Sí, cambiar a ${first}`,
  switchLine: (first: string, current: string) =>
    `${first} recibe tu WhatsApp. ${current} deja de recibir los mensajes de compradores.`,

  // Waiting, empty, failing.
  choosing: 'Eligiendo…',
  stopping: 'Quitando asesor…',
  failedTitle: 'No pudimos elegir al asesor',
  failed: 'No pudimos elegir al asesor. Vuelve a intentarlo.',
  stopFailedTitle: 'No pudimos quitar al asesor',
  stopFailed: 'No pudimos dejar de trabajar con el asesor. Vuelve a intentarlo.',
  understood: 'Entendido',
  stopped: 'Listo. Los compradores te escribirán a ti.',
  invitationCancelled: 'Cancelaste la invitación.',
  invitationSent: (first: string) => `Le enviamos una invitación a ${first}.`,
  declinedSection: 'No aceptaron',
  emptyTitle: 'Aún no hay asesores interesados',
  emptyBody: 'Los asesores aprobados por el equipo de Oqupa podrán ver tu anuncio y escribirte.',
  loadFailed: 'No pudimos cargar los asesores. Revisa tu internet y vuelve a intentarlo.',
} as const

/** What Mis propiedades says when the owner comes back from "Asesores interesados" (router state). */
export interface AsesorNotice {
  asesorNotice: 'chosen' | 'invited' | 'stopped' | 'cancelled'
  first?: string
}

/** The toast for that return; null for anything else in the router state. */
export function noticeLine(state: unknown): string | null {
  const n = state as Partial<AsesorNotice> | null | undefined
  const first = typeof n?.first === 'string' && n.first ? n.first : 'tu asesor'
  switch (n?.asesorNotice) {
    case 'chosen': return `${ASESOR_COPY.nowWorking(first)} ${ASESOR_COPY.sentWhatsApp}`
    case 'invited': return ASESOR_COPY.invitationSent(first)
    case 'stopped': return ASESOR_COPY.stopped
    case 'cancelled': return ASESOR_COPY.invitationCancelled
    default: return null
  }
}

const clean = (name: string) => (name ?? '').trim().replace(/\s+/g, ' ')

/** "Miguel" from "Miguel Castro"; never empty. */
export function firstName(name: string): string {
  const c = clean(name)
  return c ? c.split(' ')[0]! : 'tu asesor'
}

/** The full name; "Tu asesor" when there is none. */
export function fullName(name: string): string {
  return clean(name) || 'Tu asesor'
}

/** His inmobiliaria, or "Asesor independiente". */
export function worksFor(businessName: string): string {
  return clean(businessName) || 'Asesor independiente'
}

/** One or two letters for the round picture. */
export function initials(name: string): string {
  const parts = clean(name).split(' ').filter(Boolean)
  if (parts.length === 0) return 'A'
  return parts.slice(0, 2).map((p) => [...p][0]!.toUpperCase()).join('')
}

/** The app's "hace …" (realtor_claim.dart `_claimedAgoSuffix`). */
export function offeredAgo(at: Date, now: Date = new Date()): string {
  const ms = now.getTime() - at.getTime()
  const minutes = Math.floor(ms / 60000)
  if (ms < 0 || minutes === 0) return 'hace un momento'
  const days = Math.floor(ms / 86400000)
  if (days === 0) {
    const hours = Math.floor(ms / 3600000)
    if (hours === 0) return `hace ${minutes} ${minutes === 1 ? 'minuto' : 'minutos'}`
    return `hace ${hours} ${hours === 1 ? 'hora' : 'horas'}`
  }
  if (days === 1) return 'ayer'
  if (days < 7) return `hace ${days} días`
  const weeks = Math.floor(days / 7)
  return `hace ${weeks} ${weeks === 1 ? 'semana' : 'semanas'}`
}

/** "tu casa en Castilla" — how the banners name the house. */
export function homeWord(propertyType: PropertyType, distrito: string): string {
  const kind = (PROPERTY_TYPE_LABELS[propertyType] ?? 'propiedad').toLowerCase()
  const place = clean(distrito)
  return place ? `tu ${kind} en ${place}` : `tu ${kind}`
}

/** What these screens read from an offer (`realtorClaims`). */
export interface ClaimLike {
  id: string
  realtorId: string
  realtorName: string
  realtorBusinessName: string
  realtorPhone: string
  claimedAt: Date
}

/** What these screens read from the listing. */
export interface ListingLike {
  status?: string
  assignedRealtorId?: string | null
  assignmentStatus?: string | null
  declinedRealtorIds?: string[]
  wantsRealtorHelp?: boolean
  currentClaimsCount?: number
}

/** "Miguel, Rosa y Jorge"; past three, "y 1 más". */
export function namesLine(claims: ClaimLike[]): string {
  const names = claims.map((c) => firstName(c.realtorName))
  if (names.length <= 1) return names.join('')
  if (names.length <= 3) return `${names.slice(0, -1).join(', ')} y ${names[names.length - 1]}`
  return `${names.slice(0, 3).join(', ')} y ${names.length - 3} más`
}

/** Her asesor (chosen or invited) first, the rest first come first served (the app's order); who declined apart. */
export function orderClaims<C extends ClaimLike>(claims: C[], listing: ListingLike): { active: C[]; declined: C[] } {
  const declinedIds = listing.declinedRealtorIds ?? []
  const current = listing.assignedRealtorId ?? null
  const byOffer = [...claims].sort((a, b) => a.claimedAt.getTime() - b.claimedAt.getTime())
  const open = byOffer.filter((c) => !declinedIds.includes(c.realtorId))
  return {
    active: [...open.filter((c) => c.realtorId === current), ...open.filter((c) => c.realtorId !== current)],
    declined: byOffer.filter((c) => declinedIds.includes(c.realtorId)),
  }
}

/**
 * What one asesor's card offers:
 * - `chosen`: "Trabajas con Miguel" and DEJAR DE TRABAJAR CON MIGUEL;
 * - `switch`: another asesor is chosen, CAMBIAR A ROSA (gateway on);
 * - `choose`: ELEGIR A ROSA (gateway on);
 * - `pending-choose`: an older app's invitation waits; the choice confirms him (gateway on);
 * - `pending`: that invitation, CANCELAR INVITACIÓN only (gateway off);
 * - `invite`: today's invitation, one at a time (gateway off);
 * - `none`: WhatsApp only.
 */
export type CardMode = 'chosen' | 'switch' | 'choose' | 'pending-choose' | 'pending' | 'invite' | 'none'

export function cardMode(claim: ClaimLike, listing: ListingLike, gatewayOn: boolean): CardMode {
  const current = listing.assignedRealtorId ?? null
  const accepted = !!current && listing.assignmentStatus === 'accepted'
  const isThis = current === claim.realtorId
  if (isThis && accepted) return 'chosen'
  if (gatewayOn) {
    if (accepted) return 'switch'
    return isThis ? 'pending-choose' : 'choose'
  }
  if (isThis) return 'pending'
  return current ? 'none' : 'invite'
}

export type AsesorBanner =
  | { kind: 'chosen' | 'pending'; asesor: ClaimLike | null; title: string; line: string }
  | { kind: 'interested'; offers: ClaimLike[]; title: string; line: string }

/** The line at the top of Mis propiedades for one listing, or null. */
export function asesorBanner(
  listing: ListingLike,
  claims: ClaimLike[],
  home: { propertyType: PropertyType; distrito: string; isRental: boolean },
): AsesorBanner | null {
  if (listing.status !== 'active') return null
  const where = homeWord(home.propertyType, home.distrito)
  const current = listing.assignedRealtorId ?? null
  if (current && (listing.assignmentStatus === 'accepted' || listing.assignmentStatus === 'pending_acceptance')) {
    const asesor = claims.find((c) => c.realtorId === current) ?? null
    const known = !!asesor && !!clean(asesor.realtorName)
    const full = known ? fullName(asesor!.realtorName) : 'tu asesor'
    const first = known ? firstName(asesor!.realtorName) : 'Tu asesor'
    return listing.assignmentStatus === 'accepted'
      ? { kind: 'chosen', asesor, title: `Trabajas con ${full} en ${where}`, line: ASESOR_COPY.receivesMessages(first) }
      : { kind: 'pending', asesor, title: `Invitaste a ${full} para ${where}`, line: ASESOR_COPY.untilAccepts(known ? first : 'tu asesor') }
  }
  if (!listing.wantsRealtorHelp) return null
  const { active } = orderClaims(claims, listing)
  if (active.length === 0) return null
  const n = active.length
  const verb = home.isRental ? 'alquilar' : 'vender'
  return {
    kind: 'interested',
    offers: active,
    title: n === 1
      ? `1 asesor quiere ayudarte a ${verb} ${where}`
      : `${n} asesores quieren ayudarte a ${verb} ${where}`,
    line: `${namesLine(active)}. ${ASESOR_COPY.youChoose}`,
  }
}

/** "Ninguno por ahora" remembers the offers it closed the banner on. */
export function dismissKey(claims: ClaimLike[]): string {
  return claims.map((c) => c.realtorId).sort().join(',')
}

/** Closed while the offers are the same ones; a new asesor opens it again. */
export function isDismissed(saved: string | null, claims: ClaimLike[]): boolean {
  if (!saved) return false
  const now = new Set(claims.map((c) => c.realtorId))
  const was = new Set(saved.split(',').filter(Boolean))
  for (const id of now) if (!was.has(id)) return false
  return true
}
