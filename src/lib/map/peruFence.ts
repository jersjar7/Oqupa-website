// PE-01 (ADR-096): the only fence left is Peru's border. Behind the server's
// `peruWide` switch (config/capabilities, off until PROD-7, which puts it live
// with PE-03 and PE-04); off, everything stays inside Piura as before. Same
// rules as the app's lib/services/4_infrastructure/map/peru_fence.dart.
import type { AddressResult } from './addressSearch'
import { OUTSIDE_PIURA } from './departamentoBorder'

export const PERU_WIDE_SWITCH = 'peruWide'

export const PERU_FENCE_WORDS = {
  /** D21 / F20: a point across the border. */
  outsidePeru: 'Ese punto está fuera del Perú. Oqupa publica propiedades en el Perú.',
  /** D20 / F17: the address search before anything is typed. */
  searchPeru: 'Busca una dirección en Perú',
  /**
   * A28 / L111 / B41: a place where nobody has published yet. PENDING
   * JERSON'S WORD — change it here only (the app's PeruFenceWords.emptyPlace).
   */
  emptyPlace: 'Aún no hay propiedades aquí. Oqupa empezó en Piura.',
} as const

const PREFIXES = [
  /^provincia constitucional del?\s+/i,
  /^departamento del?\s+/i,
  /^provincia del?\s+/i,
  /^regi[oó]n\s+(del?\s+)?/i,
  /^distrito del?\s+/i,
]

/** Google's place name without «Departamento de», «Provincia de», «Región». */
export function cleanPlaceName(name: string | null | undefined): string | null {
  if (typeof name !== 'string') return null
  let out = name.trim()
  for (const re of PREFIXES) out = out.replace(re, '')
  out = out.trim()
  return out || null
}

/** «Castilla, Piura, Piura»: the names there are, in that order. */
export function placeLine(p: { distrito?: string | null; provincia?: string | null; departamento?: string | null }): string {
  return [p.distrito, p.provincia, p.departamento].map(cleanPlaceName).filter(Boolean).join(', ')
}

export interface PlaceNames { distrito: string; provincia: string; departamento: string }

/**
 * With the fence down, a pin outside Piura's official outlines takes Google's
 * names (the reverseGeocode function) until PE-04 brings every department's
 * outlines. Null unless all three are there.
 */
export function districtFromGoogle(r: { distrito?: string | null; provincia?: string | null; departamento?: string | null } | null | undefined): PlaceNames | null {
  const distrito = cleanPlaceName(r?.distrito)
  const provincia = cleanPlaceName(r?.provincia)
  const departamento = cleanPlaceName(r?.departamento)
  return distrito && provincia && departamento ? { distrito, provincia, departamento } : null
}

/**
 * A28 / L111 / B41: when the map says «Aún no hay propiedades aquí…» — the
 * fence is down, the map has loaded, nothing is in view, no filter is on and
 * the other operation has nothing here either (that offer comes first).
 */
export function showEmptyPlace(s: {
  peruWide: boolean; loading: boolean; failed: boolean; boundsKnown: boolean
  spotOpen: boolean; inView: number; activeFilters: number; otherOperationOffer: boolean
}): boolean {
  return s.peruWide && !s.loading && !s.failed && s.boundsKnown && !s.spotOpen &&
    s.inView === 0 && s.activeFilters === 0 && !s.otherOperationOffer
}

/**
 * D21 / F20: «PERÚ» and the neighbour's name on each side of the border, at
 * the crossings where people live (Tumbes–Huaquillas, La Tina–Macará,
 * Tacna–Arica, Desaguadero, Iñapari–Assis Brasil, Santa Rosa–Leticia).
 * Each point is checked against peru.geojson by a test. Same list as the
 * app's PeruBorderLabels.
 */
export const BORDER_LABELS: ReadonlyArray<{ name: string; lat: number; lng: number; far?: boolean }> = [
  { name: 'PERÚ', lat: -3.483, lng: -80.247 }, { name: 'ECUADOR', lat: -3.475, lng: -80.232 },
  { name: 'PERÚ', lat: -4.4, lng: -79.96 }, { name: 'ECUADOR', lat: -4.37, lng: -79.94 },
  { name: 'PERÚ', lat: -18.2, lng: -70.3 }, { name: 'CHILE', lat: -18.4, lng: -70.3 },
  { name: 'PERÚ', lat: -16.57, lng: -69.05 }, { name: 'BOLIVIA', lat: -16.57, lng: -69.03 },
  { name: 'PERÚ', lat: -10.95, lng: -69.58 }, { name: 'BRASIL', lat: -10.94, lng: -69.56 },
  { name: 'PERÚ', lat: -4.23, lng: -69.96 }, { name: 'COLOMBIA', lat: -4.2, lng: -69.94 },
  // Further apart, for the regional view (zoom 6.5 to 11).
  { name: 'PERÚ', lat: -3.75, lng: -80.45, far: true },
  { name: 'ECUADOR', lat: -3.4, lng: -79.95, far: true },
  { name: 'PERÚ', lat: -4.65, lng: -80.05, far: true },
  { name: 'ECUADOR', lat: -4.15, lng: -79.75, far: true },
  { name: 'PERÚ', lat: -17.8, lng: -70.4, far: true },
  { name: 'CHILE', lat: -18.7, lng: -70.0, far: true },
  { name: 'PERÚ', lat: -16.3, lng: -69.6, far: true },
  { name: 'BOLIVIA', lat: -16.6, lng: -68.6, far: true },
  { name: 'PERÚ', lat: -11.2, lng: -69.8, far: true },
  { name: 'BRASIL', lat: -10.6, lng: -69.2, far: true },
  { name: 'PERÚ', lat: -4.1, lng: -70.5, far: true },
  { name: 'COLOMBIA', lat: -3.9, lng: -69.8, far: true },
]

/** Close-in labels from this zoom; the far ones from FAR_MIN up to it. */
export const BORDER_LABELS_MIN_ZOOM = 11
export const BORDER_LABELS_FAR_MIN_ZOOM = 6.5

/** Whether a label shows at this zoom (never both tiers at once). */
export function borderLabelShows(label: { far?: boolean }, zoom: number): boolean {
  return label.far ? zoom >= BORDER_LABELS_FAR_MIN_ZOOM && zoom < BORDER_LABELS_MIN_ZOOM : zoom >= BORDER_LABELS_MIN_ZOOM
}

/**
 * Peru's outer box, for when Peru's border cannot be read: never wide open
 * (hostile review r1 #3). Coarser than the border near Ecuador, Bolivia and
 * Chile, so used only as a fallback.
 */
export function insidePeruBox(lat: number, lng: number): boolean {
  return lat >= -18.36 && lat <= -0.03 && lng >= -81.33 && lng <= -68.65
}

/** What happens to a point the person stopped the map on. */
export function pinVerdict({ inside, peruWide }: { inside: boolean; peruWide: boolean }): { take: boolean; snapBack: boolean; message: string | null } {
  if (inside) return { take: true, snapBack: false, message: null }
  // D21: the pin stays across the border, the sentence in red, SIGUIENTE off.
  if (peruWide) return { take: false, snapBack: false, message: PERU_FENCE_WORDS.outsidePeru }
  return { take: false, snapBack: true, message: OUTSIDE_PIURA }
}

type SearchCall = (data: { query: string; near?: { lat: number; lng: number } }) => Promise<unknown>

async function callSearchAddress(data: { query: string; near?: { lat: number; lng: number } }): Promise<unknown> {
  const [{ httpsCallable }, { functions }] = await Promise.all([import('firebase/functions'), import('@/lib/firebase')])
  const res = await httpsCallable(functions, 'searchAddress')(data)
  return res.data
}

/**
 * D20: up to five places anywhere in Peru (our searchAddress function,
 * Google's geocoder server-side), nearest to `near` first, each with its
 * distrito, provincia and departamento. Throws when the search cannot be made.
 */
export async function searchPeruAddresses(
  query: string,
  { near, call = callSearchAddress }: { near?: { lat: number; lng: number }; call?: SearchCall } = {},
): Promise<AddressResult[]> {
  const q = query.trim()
  if (q.length < 3) return []
  const data = (await call(near ? { query: q, near } : { query: q })) as { results?: unknown } | null
  const out: AddressResult[] = []
  for (const r of Array.isArray(data?.results) ? data!.results as Record<string, unknown>[] : []) {
    const { id, title, latitude, longitude } = r
    if (typeof title !== 'string' || !title || typeof latitude !== 'number' || typeof longitude !== 'number') continue
    out.push({
      id: typeof id === 'string' ? id : `${latitude},${longitude}`,
      name: title,
      place: placeLine(r as { distrito?: string; provincia?: string; departamento?: string }),
      latitude,
      longitude,
      isStreet: r.isStreet === true,
    })
  }
  return out
}
