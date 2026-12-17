// PUB-08 — who a listing is published as, and the gateway path for a member.
//
// LST-01 / ADR-082: membership decides, nobody chooses. A person whose lock
// (personMemberships/{uid}.activeInmId) names an inmobiliaria she is an
// ACTIVE member of publishes as that inmobiliaria, through the command
// gateway's `listing.create` (functions/lib/gateway/company-listing-run.js),
// which writes both documents with its server tag. Everyone else publishes
// as before: the website's own transaction, recorded by the backstop (the
// gateway answers `not_available` to a personal listing.create).
//
// An administradora without a seat publishes too; the server then puts the
// team's default asesor in charge, or nobody (ADR-086 #6). An asesor without
// a seat cannot publish (09 §3.1). The server checks all of this again; this
// only decides which path to take and what Paso 4 says.
import { call, readTeam, type TeamMember } from '@/app/features/inmobiliaria/services/membershipService'
import type { ListingDoc, PropertyDoc, PublishSaveContext } from '@/services/publishService'

export type PublishAs =
  | { kind: 'person' }
  | { kind: 'company'; inmId: string; inmName: string; role: 'admin' | 'asesor'; seated: boolean }

// The server's lock id rule (functions/lib/account-context.js LOCK_INM_ID_RE).
const ID = /^[A-Za-z0-9]{1,120}$/
const OPEN = new Set(['active', 'sin_titular'])

/**
 * Read fresh when the wizard opens. A failed read (offline, the
 * `inmobiliariasRead` rules flag off, as on production) is a person: the
 * listings create rule still refuses a member's direct create, so a wrong
 * guess can never publish under the wrong name.
 */
export async function readPublishAs(uid: string): Promise<PublishAs> {
  try {
    const [{ doc, getDoc }, { db }] = await Promise.all([import('firebase/firestore'), import('@/lib/firebase')])
    const lock = await getDoc(doc(db, 'personMemberships', uid))
    const inmId = lock.exists() ? (lock.data() as Record<string, unknown>).activeInmId : null
    if (typeof inmId !== 'string' || !ID.test(inmId)) return { kind: 'person' }
    const m = await getDoc(doc(db, 'memberships', `${inmId}_${uid}`))
    const md = m.exists() ? (m.data() as Record<string, unknown>) : null
    if (!md || md.state !== 'active' || md.inmId !== inmId || md.uid !== uid) return { kind: 'person' }
    const inm = await getDoc(doc(db, 'inmobiliarias', inmId))
    const data = inm.exists() ? (inm.data() as Record<string, unknown>) : null
    if (!data || typeof data.status !== 'string' || !OPEN.has(data.status)) return { kind: 'person' }
    const name = typeof data.name === 'string' && data.name.trim() ? data.name.trim() : 'tu inmobiliaria'
    return { kind: 'company', inmId, inmName: name, role: md.role === 'admin' ? 'admin' : 'asesor', seated: md.seat === true }
  } catch {
    return { kind: 'person' }
  }
}

/** An asesor without a seat: she cannot publish (09 §3.1). */
export const cannotPublish = (pa: PublishAs): boolean => pa.kind === 'company' && pa.role !== 'admin' && !pa.seated

/**
 * PUB-19 (ADR-086 #6): only an administradora who does not attend chooses who
 * attends the buyers. A seated member is in charge herself.
 */
export const choosesWhoAttends = (pa: PublishAs): boolean => pa.kind === 'company' && pa.role === 'admin' && !pa.seated

export interface AsesorOption { uid: string; name: string; isDefault: boolean }
/** Who is in charge of the listing she publishes: an asesor, or nobody yet. */
export type Attends = { kind: 'asesor'; uid: string; name: string } | { kind: 'none' }

/** The members who attend buyers, the team's default first. */
export function asesorOptions(members: TeamMember[]): AsesorOption[] {
  const opts = members
    .filter((m) => m.attends && m.uid)
    .map((m) => ({ uid: m.uid, name: m.name, isDefault: m.defaultAssignee }))
  return [...opts.filter((o) => o.isDefault), ...opts.filter((o) => !o.isDefault)]
}

/** Starts on the default asesor; nobody who attends → "sin asesor"; no default → nothing chosen. */
export function startingAttends(opts: AsesorOption[]): Attends | null {
  if (opts.length === 0) return { kind: 'none' }
  const d = opts.find((o) => o.isDefault)
  return d ? { kind: 'asesor', uid: d.uid, name: d.name } : null
}

/** The team through `membership.team` (admins only); null when it cannot be read. */
export async function readAsesorOptions(inmId: string, read: typeof readTeam = readTeam): Promise<AsesorOption[] | null> {
  try {
    const out = await read(inmId)
    return out.ok ? asesorOptions(out.team.members) : null
  } catch {
    return null
  }
}

/** The words of Paso 4's publisher card (concept D5/D6, ADR-082: nobody chooses the name). */
export function publisherCard(pa: PublishAs, personName: string, attends: Attends | null = null): { title: string; body: string } {
  if (pa.kind === 'person') {
    const name = personName.trim()
    return {
      title: name ? `Publicas como ${name}` : 'Publicas a tu nombre',
      body: 'Aparecerá como “Dueño directo”. Tu nombre y tu número no se muestran en público.',
    }
  }
  const title = `Se publica a nombre de ${pa.inmName}`
  if (cannotPublish(pa)) {
    return { title, body: 'Aún no tienes un lugar para atender compradores. Pídelo a un administrador de tu inmobiliaria.' }
  }
  if (choosesWhoAttends(pa)) {
    if (!attends) return { title, body: 'Elige quién atiende a los compradores.' }
    if (attends.kind === 'none') {
      return { title, body: 'A cargo: nadie por ahora. Los compradores no podrán escribir hasta que pongas a alguien a cargo.' }
    }
    return { title, body: `A cargo: ${attends.name}. Le avisamos al publicar.` }
  }
  const name = personName.trim()
  return { title, body: name ? `A cargo: ${name}` : 'A cargo: tú' }
}

// --- PUB-21 (LST-04 for a member, concept D6 w-pub4-agent) ------------------

/** "¿De quién es la casa?": De un cliente, or Mía (spec 02 §2.3). */
export type HouseOwnership = 'client' | 'own'

/** What a member declares with listing.create; `fileKey` is the private copy, when attached. */
export interface CompanyDeclaration {
  ownership: HouseOwnership
  fileKey?: string
}

/**
 * Paso 4 asks "¿De quién es la casa?" of every member who can publish, only
 * with the `listingAuthorisation` switch on: a seated asesor or administradora
 * (D6), and — PUB-21b, D14 — an administradora who does not attend, whose
 * Paso 4 then has the authorisation and «Quién atiende» on one page (the
 * server refuses her listing.create without the choice).
 */
export function asksWhoseHouse(pa: PublishAs, switchOn: boolean): boolean {
  return switchOn && pa.kind === 'company' && !cannotPublish(pa)
}

/** D6's line under the choice. */
export function companyInChargeLine(pa: Extract<PublishAs, { kind: 'company' }>): string {
  return `Se publica como ${pa.inmName}, contigo a cargo, y se queda con ${pa.inmName} si te vas.`
}

/** The declaration as listing.create takes it (functions/lib/listing-authorisation.js checkDeclaration). */
export function declarationArgs(d: CompanyDeclaration): Record<string, unknown> {
  if (d.ownership === 'own') return { ownership: 'own' }
  return { ownership: 'client', authorisation: { declared: true, ...(d.fileKey ? { fileKey: d.fileKey } : {}) } }
}

/** The line under the preview card: who buyers see. */
export function publisherLine(pa: PublishAs): string {
  return pa.kind === 'company' ? pa.inmName : 'Dueño directo'
}

/** One request key per draft identity (ADR-043): letters, digits and '-' only. */
export function companyRequestKey(publishId: string): string {
  return `lc-${publishId.replace(/[^A-Za-z0-9-]/g, '-')}`
}

/** The args of `listing.create`: the server's whitelist (company-listings.js cleanDraft), nothing more. */
export function companyCreateArgs(propertyId: string, property: PropertyDoc, listing: ListingDoc): Record<string, unknown> {
  const media = {
    photoKeys: [...(listing.media.photoKeys ?? [])],
    photoBlurHashes: [...(listing.media.photoBlurHashes ?? [])],
    ...(listing.media.primaryPhotoMicroThumb ? { primaryPhotoMicroThumb: listing.media.primaryPhotoMicroThumb } : {}),
  }
  const s = property.specs
  return {
    propertyId,
    listing: {
      description: listing.description,
      price: { amount: listing.price.amount, currency: listing.price.currency },
      showExactLocation: listing.showExactLocation,
      media,
    },
    property: {
      normalizedAddress: property.normalizedAddress,
      currentPrice: { amount: property.currentPrice.amount, currency: property.currentPrice.currency },
      propertyType: property.propertyType,
      operationType: property.operationType,
      specs: {
        totalAreaInSquareMeters: s.totalAreaInSquareMeters,
        bedroomCount: s.bedroomCount ?? null,
        bathroomCount: s.bathroomCount ?? null,
        availableParkingSpaces: s.availableParkingSpaces ?? 0,
        propertyAmenities: [...(s.propertyAmenities ?? [])],
        ...(s.hasPrivateBathroom !== undefined ? { hasPrivateBathroom: s.hasPrivateBathroom } : {}),
      },
      location: { ...property.location },
      media,
      ...(property.operationType === 'alquiler' && property.rentalDurationType
        ? { rentalDurationType: property.rentalDurationType }
        : {}),
    },
  }
}

/** The gateway refused: its message is the server's own Spanish, shown as it is. */
export class CompanyPublishRefused extends Error {
  constructor(readonly code: string, message: string) {
    super(message)
    this.name = 'CompanyPublishRefused'
  }
}

/**
 * The `save` step of publishListing for a member: `listing.create`. A replay
 * of the same request answers the first answer; the same identity sent with a
 * different draft (`idempotency_mismatch`) is published already, from its
 * earlier version — the same signal as the website's own transaction.
 */
export function gatewaySave(
  inmId: string,
  publishId: string,
  send: typeof call = call,
  attends: Attends | null = null,
  /** PUB-21: "¿De quién es la casa?" and the authorisation; null with the switch off. */
  declaration: CompanyDeclaration | null = null,
) {
  return async (ctx: PublishSaveContext): Promise<{ alreadyPublished: boolean; sameContent: boolean }> => {
    const out = await send({
      command: 'listing.create',
      accountKey: `inm_${inmId}`,
      target: { kind: 'listing', id: ctx.listingId },
      args: {
        ...companyCreateArgs(ctx.propertyId, ctx.property, ctx.listing),
        // PUB-19: who the administradora put in charge; the server checks she may.
        ...(attends?.kind === 'asesor' ? { asesorUid: attends.uid } : attends?.kind === 'none' ? { withoutAsesor: true } : {}),
        ...(declaration ? declarationArgs(declaration) : {}),
      },
      idempotencyKey: companyRequestKey(publishId),
    })
    ctx.onRead()
    if (out.ok) return { alreadyPublished: false, sameContent: true }
    if (out.code === 'idempotency_mismatch') return { alreadyPublished: true, sameContent: false }
    // Nothing came back (offline, a time-out): the engine's own wording.
    if (out.thrown) throw Object.assign(new Error('gateway unreachable'), { code: 'unavailable' })
    throw new CompanyPublishRefused(out.code, out.message)
  }
}
