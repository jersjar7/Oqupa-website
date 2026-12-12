import { z } from 'zod'
import { PropertyType } from '@/types/enums'
import { propertyTypeHasRooms } from '@/types/enums'
import { MALFORMED_NUMBER } from '@/lib/localeNumber'

// Every message here is shown to the person filling in the wizard, so every
// one is Spanish — including the ones zod would otherwise write in English
// for a wrong type ("Invalid input: expected number, received NaN").
// The limits and their words are the app's (ADR-043 step 3).

export const MAX_COUNT = 50
export const MAX_AREA_M2 = 1_000_000
export const MAX_PRICE = 999_999_999

export const LIMIT_MESSAGES = {
  count: 'Máximo 50.',
  area: 'El área máxima es 1,000,000 m².',
  price: 'Revisa el precio: es demasiado alto.',
  wholeNumber: 'Escribe un número entero, sin decimales.',
  onlyNumbers: 'Escribe solo números.',
  malformed: 'Revisa el número: tiene un punto o una coma de más.',
} as const

/** What a number box says when it holds no usable number. */
const notANumber = (emptyMessage: string) => (iss: { input?: unknown }) =>
  iss.input == null
    ? emptyMessage
    : iss.input === MALFORMED_NUMBER
      ? LIMIT_MESSAGES.malformed
      : LIMIT_MESSAGES.onlyNumbers

const LOCATION_MESSAGE = 'Selecciona una ubicación en el mapa'

/** A box for dormitorios, baños or estacionamientos: 0 to 50, whole numbers. */
const countSchema = (emptyMessage: string) =>
  z
    .number({ error: notANumber(emptyMessage) })
    .int(LIMIT_MESSAGES.wholeNumber)
    .min(0, 'No puede ser negativo.')
    .max(MAX_COUNT, LIMIT_MESSAGES.count)

const areaSchema = (emptyMessage: string, notPositive: string) =>
  z
    .number({ error: notANumber(emptyMessage) })
    .positive(notPositive)
    .max(MAX_AREA_M2, LIMIT_MESSAGES.area)

// A price below 1 is refused (the app's wording).
const priceSchema = (invalid: string, belowOne: string) =>
  z
    .number({ error: (iss) => (iss.input === MALFORMED_NUMBER ? LIMIT_MESSAGES.malformed : invalid) })
    .min(1, belowOne)
    .max(MAX_PRICE, LIMIT_MESSAGES.price)

const latitudeSchema = (message: string) =>
  z.number({ error: message }).min(-90, message).max(90, message)
const longitudeSchema = (message: string) =>
  z.number({ error: message }).min(-180, message).max(180, message)

// Step 1: Basics
export const step1Schema = z.object({
  propertyType: z.enum(
    ['casa', 'departamento', 'terreno', 'oficina', 'local', 'hospedaje', 'habitacion'],
    { message: 'Elige el tipo de propiedad.' },
  ),
  operationType: z.enum(['venta', 'alquiler'], {
    message: 'Elige si vendes o alquilas.',
  }),
  rentalDurationType: z
    .enum(['longTerm', 'shortTerm', ''], { message: 'Selecciona la duración del alquiler' })
    .optional(),
  role: z.enum(['owner', 'realtor', 'relative'], {
    message: 'Elige si eres el dueño.',
  }),
}).superRefine((data, ctx) => {
  if (data.operationType === 'alquiler' && !data.rentalDurationType) {
    ctx.addIssue({
      code: 'custom',
      path: ['rentalDurationType'],
      message: 'Elige si vendes o alquilas.',
    })
  }
})
export type Step1Data = z.infer<typeof step1Schema>

/**
 * 0 dormitorios = "Monoambiente" (ADR-043 D4) — OFF until the app release that
 * reads 0 reaches most phones. Every installed app version today throws on a
 * property with 0 bedrooms (PropertySpecs.create): the listing drops off its
 * map and the owner's whole Mis Propiedades fails to load. Turn on (true)
 * only after that release is on most phones; the app agent ships the reader.
 */
export const MONOAMBIENTE_ENABLED = false

/**
 * Casa, departamento and alojamiento need at least one bedroom and one
 * bathroom — the app's sentences, with the type as this website names it
 * ("Alojamiento" for hospedaje). With MONOAMBIENTE_ENABLED a departamento may
 * have 0 dormitorios.
 */
export const AT_LEAST_ONE: Record<string, { bedroom: string; bathroom: string }> = {
  casa: { bedroom: 'Una casa necesita al menos 1 dormitorio.', bathroom: 'Una casa necesita al menos 1 baño.' },
  departamento: { bedroom: 'Un departamento necesita al menos 1 dormitorio.', bathroom: 'Un departamento necesita al menos 1 baño.' },
  hospedaje: { bedroom: 'Un alojamiento necesita al menos 1 dormitorio.', bathroom: 'Un alojamiento necesita al menos 1 baño.' },
}

/** The sentence refusing 0 dormitorios for this type, or null when 0 is allowed (a Monoambiente). */
export function zeroBedroomsMessage(propertyType: string, monoambiente = MONOAMBIENTE_ENABLED): string | null {
  if (monoambiente && propertyType === 'departamento') return null
  return AT_LEAST_ONE[propertyType]?.bedroom ?? null
}

/** The fewest dormitorios a type can have: 1, or 0 for a departamento once Monoambiente is on. */
export function minBedrooms(propertyType: string, monoambiente = MONOAMBIENTE_ENABLED): number {
  return zeroBedroomsMessage(propertyType, monoambiente) ? 1 : 0
}

/** The description's minimum, in letters (D5). */
export const MIN_DESCRIPTION = 20
/** The description's maximum, in letters. */
export const MAX_DESCRIPTION = 2000
/** The server refuses a description over this many UTF-16 units before counting letters. */
const DESCRIPTION_RAW_MAX = 10000

type GraphemeSegmenter = { segment(text: string): Iterable<unknown> }
const SegmenterCtor = (Intl as unknown as {
  Segmenter?: new (locale: string, options: { granularity: 'grapheme' }) => GraphemeSegmenter
}).Segmenter
const SEGMENTER = SegmenterCtor ? new SegmenterCtor('es', { granularity: 'grapheme' }) : null

/**
 * Letters in a description as the server counts them (PUB-03; functions/lib/
 * gateway/commands/listing-update.js): spaces at the ends do not count, and
 * each letter as a person sees it counts once — an emoji, a flag, an accent
 * typed as a separate mark (Intl.Segmenter graphemes, as the server and the
 * app do). `.length` counted "👍🏽" as 4, so ten of them passed the minimum
 * the server refuses. A browser without Intl.Segmenter (Firefox before 125)
 * uses descriptionLettersWithoutSegmenter, which never counts more.
 */
export function descriptionLetters(text: string): number {
  const trimmed = text.trim()
  if (!SEGMENTER) return descriptionLettersWithoutSegmenter(trimmed)
  let n = 0
  for (const _ of SEGMENTER.segment(trimmed)) n += 1
  return n
}

const JOINS_PREVIOUS = /[\p{M}\p{Cf}\u{1F3FB}-\u{1F3FF}]/u
const REGIONAL_INDICATOR = /[\u{1F1E6}-\u{1F1FF}]/u

/**
 * Letters without Intl.Segmenter: code points, leaving out what joins the
 * one before it (accents typed as marks, emoji variation selectors and skin
 * tones, zero-width joiners and what they join, the second half of a flag).
 * Errs on the strict side: it never counts more letters than the server, so
 * the minimum is never met early.
 */
export function descriptionLettersWithoutSegmenter(text: string): number {
  let n = 0
  let afterJoiner = false
  let openFlag = false
  for (const ch of text.trim()) {
    if (ch === '\u200D') { afterJoiner = true; continue }
    if (afterJoiner) { afterJoiner = false; continue }
    if (JOINS_PREVIOUS.test(ch)) continue
    if (REGIONAL_INDICATOR.test(ch)) {
      openFlag = !openFlag
      if (!openFlag) continue
    } else {
      openFlag = false
    }
    n += 1
  }
  return n
}

/** Over what the server accepts: more than 2000 letters, or over its raw size cap. */
function descriptionTooLong(text: string): boolean {
  // The raw cap is checked before trimming, on what is sent (the edit sends
  // the text as typed), exactly as the server checks it.
  return text.length > DESCRIPTION_RAW_MAX || descriptionLetters(text) > MAX_DESCRIPTION
}

/** "Escribe un poco más (faltan 8 letras)" — null once the description is long enough. */
export function descriptionHint(text: string): string | null {
  // Counted as the server and the app count it (descriptionLetters).
  const missing = MIN_DESCRIPTION - descriptionLetters(text)
  if (missing <= 0) return null
  return `Escribe un poco más (${missing === 1 ? 'falta 1 letra' : `faltan ${missing} letras`})`
}

// Step 2: Details — conditional bedrooms/bathrooms
export const step2Schema = z
  .object({
    propertyType: z.string({ error: 'Selecciona el tipo de propiedad' }), // passed through for conditional validation
    description: z
      .string({ error: 'Escribe una descripción' })
      .refine((t) => descriptionLetters(t) >= MIN_DESCRIPTION, 'Escribe un poco más.')
      .refine((t) => !descriptionTooLong(t), `La descripción no puede exceder ${MAX_DESCRIPTION} caracteres`),
    totalAreaInSquareMeters: areaSchema('Ingresa el área.', 'El área debe ser mayor a 0'),
    // 0 is refused for casa / departamento / alojamiento below, with the reason.
    bedroomCount: countSchema('Ingresa cantidad de dormitorios').optional().nullable(),
    bathroomCount: countSchema('Ingresa cantidad de baños').optional().nullable(),
    // Optional: an empty box means no parking.
    availableParkingSpaces: countSchema('Ingresa cantidad de estacionamientos').optional().nullable(),
    propertyAmenities: z
      .array(
        z.string({ error: 'Escribe la característica' }).max(50, 'Máximo 50 caracteres'),
        { error: 'Revisa las características' },
      )
      .max(30, 'Máximo 30 características'),
    hasPrivateBathroom: z.boolean({ error: 'Elige si el baño es privado' }).optional(),
  })
  .superRefine((data, ctx) => {
    const hasRooms = propertyTypeHasRooms(data.propertyType as PropertyType)

    if (hasRooms) {
      const needs = AT_LEAST_ONE[data.propertyType]
      if (data.bedroomCount == null) {
        ctx.addIssue({
          code: 'custom',
          path: ['bedroomCount'],
          message: 'Ingresa cantidad de dormitorios',
        })
      } else if (data.bedroomCount === 0 && zeroBedroomsMessage(data.propertyType)) {
        ctx.addIssue({ code: 'custom', path: ['bedroomCount'], message: zeroBedroomsMessage(data.propertyType)! })
      }
      if (data.bathroomCount == null) {
        ctx.addIssue({
          code: 'custom',
          path: ['bathroomCount'],
          message: 'Ingresa cantidad de baños',
        })
      } else if (data.bathroomCount === 0 && needs) {
        ctx.addIssue({ code: 'custom', path: ['bathroomCount'], message: needs.bathroom })
      }
    }
  })
export type Step2Data = z.infer<typeof step2Schema>

// Step 3: Location + Photos
export const step3Schema = z.object({
  latitude: latitudeSchema(LOCATION_MESSAGE),
  longitude: longitudeSchema(LOCATION_MESSAGE),
  calle: z.string({ error: 'Ingresa la calle y número' }).min(1, 'Ingresa la calle y número'),
  urbanizacion: z.string({ error: 'Revisa la urbanización' }),
  distrito: z.string({ error: 'Ingresa el distrito' }).min(1, 'Ingresa el distrito'),
  provincia: z.string({ error: 'Ingresa la provincia' }).min(1, 'Ingresa la provincia'),
  departamento: z.string({ error: 'Ingresa el departamento' }).min(1, 'Ingresa el departamento'),
})
export type Step3Data = z.infer<typeof step3Schema>

// Step 4: Price. Agent help is not here: it is set on the Mis Propiedades
// card (ADR-043 D10; hostile review 2026-11-02 #4).
export const step4Schema = z
  .object({
    operationType: z.string({ error: 'Selecciona el tipo de operación' }), // passed through for price validation
    rentalDurationType: z.string({ error: 'Selecciona la duración del alquiler' }).optional(), // passed through for price validation
    propertyType: z.string({ error: 'Selecciona el tipo de propiedad' }).optional(), // passed through for price validation
    amount: priceSchema('Ingresa un precio válido', 'El precio debe ser mayor a 0.'),
    currency: z.enum(['PEN', 'USD'], { error: 'Elige la moneda' }),
  })
export type Step4Data = z.infer<typeof step4Schema>

// Pre-submission validation for all steps (used in Step 4 before publish)
export const fullListingSchema = z.object({
  // Step 1
  propertyType: z.string({ error: 'Tipo de propiedad no seleccionado (Paso 1)' }).min(1, 'Tipo de propiedad no seleccionado (Paso 1)'),
  operationType: z.string({ error: 'Tipo de operación no seleccionado (Paso 1)' }).min(1, 'Tipo de operación no seleccionado (Paso 1)'),
  rentalDurationType: z.string({ error: 'Duración del alquiler no seleccionada (Paso 1)' }).optional(),
  role: z.string({ error: 'Relación con la propiedad no seleccionada (Paso 1)' }).min(1, 'Relación con la propiedad no seleccionada (Paso 1)'),
  // Step 2
  description: z
    .string({ error: 'La descripción es muy corta (Paso 2)' })
    .refine((t) => descriptionLetters(t) >= MIN_DESCRIPTION, 'La descripción es muy corta (Paso 2)')
    .refine((t) => !descriptionTooLong(t), `La descripción no puede exceder ${MAX_DESCRIPTION} caracteres`),
  totalAreaInSquareMeters: areaSchema('Área total no ingresada (Paso 2)', 'Área total no ingresada (Paso 2)'),
  // Step 3
  latitude: latitudeSchema('Ubicación no seleccionada en el mapa (Paso 3)'),
  longitude: longitudeSchema('Ubicación no seleccionada en el mapa (Paso 3)'),
  calle: z.string({ error: 'Calle no ingresada (Paso 3)' }).min(1, 'Calle no ingresada (Paso 3)'),
  distrito: z.string({ error: 'Distrito no ingresado (Paso 3)' }).min(1, 'Distrito no ingresado (Paso 3)'),
  provincia: z.string({ error: 'Provincia no ingresada (Paso 3)' }).min(1, 'Provincia no ingresada (Paso 3)'),
  departamento: z.string({ error: 'Departamento no ingresado (Paso 3)' }).min(1, 'Departamento no ingresado (Paso 3)'),
  // Step 5
  amount: priceSchema('Precio no ingresado (Paso 5)', 'El precio debe ser mayor a 0 (Paso 5)'),
  currency: z.enum(['PEN', 'USD'], {
    message: 'Moneda no seleccionada (Paso 5)',
  }),
})
