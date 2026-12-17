// PUB-08 — the website's publishing wizard in the concept's look (concept
// screens w-pub1, w-x-pub2, w-x-pub3, w-pub4, w-pubdone and their phone
// versions m-w-pub1…m-w-pubdone). The same four steps as the app (ADR-043):
//
//   Paso 1 Fotos · Paso 2 Detalles · Paso 3 Ubicación · Paso 4 Precio y ayuda
//
// then Publicada. Paso 4 asks "¿Quieres ayuda de asesores?" again (ADR-071
// #7, PUB-00), on at the start as drawn.
//
// Everything here is plain logic, kept out of the screens so it is tested on
// its own: which fields a type has, what each step still needs, what the
// "Así la verán" card says while the draft fills in.
import { fullListingSchema, minBedrooms, step1Schema, step2Schema, step3Schema, step4Schema } from '@/schemas/listingSchema'
import type { ListingFormData } from '@/stores/listingFormStore'
import { formatSavedNumber } from '@/lib/groupedNumber'
import type { Currency, PropertyType } from '@/types/enums'

/** The capability switch (config/capabilities, F-07). Off on production. */
export const PUBLICAR_SWITCH = 'publishWizard'

export const STEP_COUNT = 4
export const STEP_NAMES = ['Fotos', 'Detalles', 'Ubicación', 'Precio y ayuda'] as const

/** At least this many photos to go on (ADR-043: "Mínimo 3 fotos"). */
export const MIN_PHOTOS = 3

/** The concept's five types, in its order (w-x-pub2). */
export const TYPE_CHOICES: Array<{ value: PropertyType; label: string }> = [
  { value: 'casa', label: 'Casa' },
  { value: 'departamento', label: 'Departamento' },
  { value: 'terreno', label: 'Terreno' },
  { value: 'local', label: 'Local' },
  { value: 'habitacion', label: 'Cuarto' },
]

/** Every type's word, older drafts' types included. */
export const TYPE_WORD: Record<PropertyType, string> = {
  casa: 'Casa',
  departamento: 'Departamento',
  terreno: 'Terreno',
  local: 'Local',
  habitacion: 'Cuarto',
  oficina: 'Oficina',
  hospedaje: 'Alojamiento',
}

/** "Tu casa ya está…" — the noun and whether it is feminine. */
const NOUN: Record<PropertyType, { word: string; fem: boolean }> = {
  casa: { word: 'casa', fem: true },
  departamento: { word: 'departamento', fem: false },
  terreno: { word: 'terreno', fem: false },
  local: { word: 'local', fem: false },
  habitacion: { word: 'cuarto', fem: false },
  oficina: { word: 'oficina', fem: true },
  hospedaje: { word: 'alojamiento', fem: false },
}

export type Deal = 'venta' | 'alquiler'

export function dealOf(d: Pick<ListingFormData, 'operationType'>): Deal | null {
  return d.operationType === 'venta' || d.operationType === 'alquiler' ? d.operationType : null
}

/** Vendo or Alquilo. A rental from this wizard is by the month; an older draft's por noche stays. */
export function dealFields(deal: Deal, current: Pick<ListingFormData, 'operationType' | 'rentalDurationType'>): Pick<ListingFormData, 'operationType' | 'rentalDurationType'> {
  if (deal === 'venta') return { operationType: 'venta', rentalDurationType: '' }
  const keep = current.operationType === 'alquiler' && current.rentalDurationType === 'shortTerm'
  return { operationType: 'alquiler', rentalDurationType: keep ? 'shortTerm' : 'longTerm' }
}

/** Which counters a type has on Paso 2. */
export function fieldsFor(type: PropertyType | ''): { rooms: boolean; baths: boolean; parking: boolean; privateBath: boolean } {
  switch (type) {
    case 'casa':
    case 'departamento':
    case 'hospedaje':
      return { rooms: true, baths: true, parking: true, privateBath: false }
    case 'local':
    case 'oficina':
      return { rooms: false, baths: true, parking: true, privateBath: false }
    case 'habitacion':
      return { rooms: false, baths: false, parking: false, privateBath: true }
    default:
      return { rooms: false, baths: false, parking: false, privateBath: false }
  }
}

/**
 * Choosing a type: counters it does not have are cleared (so they are never
 * saved), and a type with rooms starts at 1 habitación and 1 baño.
 */
export function typeFields(type: PropertyType, d: ListingFormData): Partial<ListingFormData> {
  const f = fieldsFor(type)
  return {
    propertyType: type,
    bedroomCount: f.rooms ? (d.bedroomCount ?? Math.max(1, minBedrooms(type))) : null,
    bathroomCount: f.rooms ? (d.bathroomCount ?? 1) : f.baths ? (d.bathroomCount ?? 0) : null,
    availableParkingSpaces: f.parking ? d.availableParkingSpaces : 0,
  }
}

export type StepErrors = Partial<Record<string, string>>

function issuesOf(result: { success: boolean; error?: { issues: Array<{ path: PropertyKey[]; message: string }> } }): StepErrors {
  if (result.success || !result.error) return {}
  const out: StepErrors = {}
  for (const i of result.error.issues) {
    const key = String(i.path[0] ?? '_')
    if (!out[key]) out[key] = i.message
  }
  return out
}

export const PHOTOS_MESSAGE = `Agrega al menos ${MIN_PHOTOS} fotos.`

/** What a step still needs, by field; empty when it is complete. */
export function stepErrors(step: number, d: ListingFormData): StepErrors {
  if (step === 1) return d.photos.length >= MIN_PHOTOS ? {} : { photos: PHOTOS_MESSAGE }
  if (step === 2) {
    const deal = issuesOf(step1Schema.safeParse({
      operationType: d.operationType || undefined,
      rentalDurationType: d.rentalDurationType,
      propertyType: d.propertyType || undefined,
      role: d.role || 'owner',
    }))
    if (deal.operationType) deal.operationType = 'Elige si vendes o alquilas.'
    if (deal.rentalDurationType) deal.operationType = 'Elige si vendes o alquilas.'
    const details = d.propertyType
      ? issuesOf(step2Schema.safeParse({
        propertyType: d.propertyType,
        description: d.description,
        totalAreaInSquareMeters: d.totalAreaInSquareMeters ?? undefined,
        bedroomCount: d.bedroomCount,
        bathroomCount: d.bathroomCount,
        availableParkingSpaces: d.availableParkingSpaces,
        propertyAmenities: d.propertyAmenities,
        hasPrivateBathroom: d.hasPrivateBathroom,
      }))
      : {}
    const { role: _role, rentalDurationType: _r, ...rest } = deal
    return { ...rest, ...details }
  }
  if (step === 3) {
    const e = issuesOf(step3Schema.safeParse({
      latitude: d.latitude ?? undefined,
      longitude: d.longitude ?? undefined,
      calle: d.calle,
      urbanizacion: d.urbanizacion,
      distrito: d.distrito,
      provincia: d.provincia,
      departamento: d.departamento,
    }))
    if (e.latitude || e.longitude) {
      delete e.longitude
      e.latitude = 'Busca la dirección o mueve el mapa hasta tu propiedad.'
    }
    // The district comes from the map or the official list, never typed.
    if (e.distrito || e.provincia || e.departamento) {
      e.distrito = 'Elige el distrito.'
      delete e.provincia
      delete e.departamento
    }
    if (e.calle) e.calle = 'Escribe la calle y el número.'
    return e
  }
  if (step === 4) {
    return issuesOf(step4Schema.safeParse({
      operationType: d.operationType,
      rentalDurationType: d.rentalDurationType || undefined,
      propertyType: d.propertyType || undefined,
      amount: d.amount ?? undefined,
      currency: d.currency,
    }))
  }
  return {}
}

/** The first step that is not complete, or null when all four are. */
export function firstIncompleteStep(d: ListingFormData): number | null {
  for (let s = 1; s <= STEP_COUNT; s++) {
    if (Object.keys(stepErrors(s, d)).length > 0) return s
  }
  // Belt and braces: the whole listing as the older wizard checks it.
  const all = fullListingSchema.safeParse({
    ...d,
    role: d.role || 'owner',
    totalAreaInSquareMeters: d.totalAreaInSquareMeters ?? undefined,
    latitude: d.latitude ?? undefined,
    longitude: d.longitude ?? undefined,
    amount: d.amount ?? undefined,
  })
  return all.success ? null : 4
}

const CURRENCY_WORD: Record<Currency, string> = { PEN: 'S/', USD: 'US$' }
export { CURRENCY_WORD }

/** "Precio de venta", "Precio del alquiler, al mes" (w-pub4). */
export function priceLabel(d: Pick<ListingFormData, 'operationType' | 'rentalDurationType'>): string {
  if (d.operationType === 'alquiler') return d.rentalDurationType === 'shortTerm' ? 'Precio del alquiler, por noche' : 'Precio del alquiler, al mes'
  return 'Precio de venta'
}

/** "S/ 1,400 al mes", "US$ 185,000", or null before a price. */
export function priceText(d: Pick<ListingFormData, 'amount' | 'currency' | 'operationType' | 'rentalDurationType'>): string | null {
  if (typeof d.amount !== 'number' || !Number.isFinite(d.amount) || d.amount <= 0) return null
  const base = `${CURRENCY_WORD[d.currency]} ${formatSavedNumber(d.amount)}`
  if (d.operationType !== 'alquiler') return base
  return d.rentalDurationType === 'shortTerm' ? `${base} por noche` : `${base} al mes`
}

export interface PreviewCard {
  price: string
  operation?: 'venta' | 'alquiler'
  typeLabel: string
  bedrooms?: number
  bathrooms?: number
  areaM2?: number
  address: string
}

/** The "Así la verán" card while the draft fills in (w-pub1…w-pub4). */
export function previewCard(d: ListingFormData): PreviewCard {
  const type = d.propertyType || null
  const rooms = type ? fieldsFor(type).rooms : false
  const showStreet = d.showExactLocation && d.calle.trim()
  return {
    price: priceText(d) ?? 'Precio: paso 4',
    operation: dealOf(d) ?? undefined,
    typeLabel: type ? TYPE_WORD[type] : 'Detalles: paso 2',
    bedrooms: rooms && typeof d.bedroomCount === 'number' ? d.bedroomCount : undefined,
    bathrooms: type && fieldsFor(type).baths && typeof d.bathroomCount === 'number' ? d.bathroomCount : undefined,
    areaM2: typeof d.totalAreaInSquareMeters === 'number' && d.totalAreaInSquareMeters > 0 ? d.totalAreaInSquareMeters : undefined,
    address: d.distrito ? (showStreet ? `${d.calle.trim()}, ${d.distrito}` : d.distrito) : 'Ubicación: paso 3',
  }
}

/** Publicada's sentence (w-pubdone): the type's noun agrees with "lo"/"la". */
export function publishedSentence(type: PropertyType | '', wantsHelp: boolean): string {
  const n = type ? NOUN[type] : { word: 'propiedad', fem: true }
  const it = n.fem ? 'la' : 'lo'
  const base = `Tu ${n.word} ya está en el mapa de Piura. Te avisaremos cuando la gente ${it} vea`
  return wantsHelp ? `${base} y si un asesor quiere ayudarte.` : `${base}.`
}

/** Anything typed or chosen: the X asks before leaving (m-w-pub1). */
/**
 * GAP-03 (D19, w-pub-failed): the red line by REINTENTAR when publishing
 * failed at Paso 4. No connection, or one too poor, is the drawn line; any
 * other cause keeps its own words. Either way the draft is kept.
 */
export function publishFailedLine(failure: string | null, message: string): string {
  if (failure === 'offline' || failure === 'slow') return 'No se pudo publicar. Revisa tu internet. Tu borrador está guardado.'
  return `${message} Tu borrador está guardado.`
}

export function hasDraft(d: ListingFormData, step: number): boolean {
  return step > 1 || d.photos.length > 0 || !!d.propertyType || !!d.description.trim() || d.latitude != null || d.amount != null
}

// --- PUB-04b: Editar, the same sections on one page ---------------------------

/** "Editar tu casa en Castilla", "Editar tu departamento" (concept w-x-edit). */
export function editTitle(type: PropertyType | '', distrito: string): string {
  const noun = type ? NOUN[type].word : 'propiedad'
  const where = distrito.trim()
  return where ? `Editar tu ${noun} en ${where}` : `Editar tu ${noun}`
}

/**
 * What Editar still needs, by field: Detalles, Ubicación and Precio as
 * publishing checks them, minus the newer limits on a field the owner left as
 * it was loaded (hostile review #6: an older listing stays editable). The
 * caller passes the waiver (editLimits.issuesThatCount) so this stays plain.
 */
export function editErrors(
  d: ListingFormData,
  keep: (issues: Array<{ path: PropertyKey[]; message: string }>, values: Record<string, unknown>) => Array<{ path: PropertyKey[]; message: string }>,
): StepErrors {
  const all: StepErrors = { ...stepErrors(4, d), ...stepErrors(3, d), ...stepErrors(2, d) }
  const issues = Object.entries(all)
    .filter((e): e is [string, string] => typeof e[1] === 'string')
    .map(([k, message]) => ({ path: [k], message }))
  const out: StepErrors = {}
  for (const i of keep(issues, d as unknown as Record<string, unknown>)) out[String(i.path[0])] = i.message
  return out
}

/** Which card holds a field, for the first error to scroll to. */
export function editSectionOf(field: string): 'detalles' | 'ubicacion' | 'precio' {
  if (field === 'amount' || field === 'currency') return 'precio'
  if (['latitude', 'longitude', 'calle', 'urbanizacion', 'distrito', 'provincia', 'departamento'].includes(field)) return 'ubicacion'
  return 'detalles'
}
