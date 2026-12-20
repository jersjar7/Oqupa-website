// DISC-02 — the website's Explorar redesign (concept boards w-home, w-x-filters,
// w-x-sort, w-x-layers, w-pinsel, w-locask, w-sys-location). The words and the
// small rules live here, each with a test; the page only arranges them.
//
// Behind the server switch `newExplorar`, off on production until it is turned
// on there. Off, /explorar is exactly the map it was.
import { PROPERTY_TYPE_LABELS } from '@/types/enums'
import type { ListingTileData } from '@/app/components/ui/ListingTile'
import { card } from '@/lib/imageUrl'
import { isBoostLive } from '@/lib/boostState'
import { priceWithPeriod, publicPlace } from '@/app/features/listings/detail/listingPageWords'
import type { ListSort } from './listLogic'
import type { ListingWithProperty, MapFilters, PublishedBy } from '@/types/explore'

export const EXPLORAR_SWITCH = 'newExplorar'

/**
 * Ordenar, the concept's four orders (w-x-sort, the app's s13). "Más recientes"
 * is the order the list always had: a live Destacado first — the boost is sold
 * as "Aparece primero" — then the newest.
 */
export const EXPLORAR_SORTS: readonly { id: ListSort; label: string }[] = [
  { id: 'recomendados', label: 'Más recientes' },
  { id: 'precioAsc', label: 'Precio: de menor a mayor' },
  { id: 'precioDesc', label: 'Precio: de mayor a menor' },
  { id: 'masGrandes', label: 'Más grandes' },
]

export const sortLabel = (sort: ListSort): string => EXPLORAR_SORTS.find((s) => s.id === sort)?.label ?? EXPLORAR_SORTS[0]!.label

/** "128 propiedades" / "1 propiedad". */
export const propertiesCount = (n: number): string => `${n.toLocaleString('en-US')} ${n === 1 ? 'propiedad' : 'propiedades'}`

/** LAND-W (A33): the landing's list heading, «Propiedades cerca de ti · 6». */
export const nearYouHeading = (n: number): string => `Propiedades cerca de ti · ${n.toLocaleString('en-US')}`

/** The Filtros window's button: what the filters leave in this part of the map. */
export const showResultsLabel = (n: number): string => (n === 0 ? 'Ninguna propiedad aquí' : `Ver ${propertiesCount(n)}`)

/** The phone's map button. */
export const seeListLabel = (n: number): string => `Ver lista · ${n.toLocaleString('en-US')}`

/** Habitaciones: Todas, 1+ … 4+. */
export const BEDROOM_CHOICES: readonly { value: number | null; label: string }[] = [
  { value: null, label: 'Todas' },
  { value: 1, label: '1+' },
  { value: 2, label: '2+' },
  { value: 3, label: '3+' },
  { value: 4, label: '4+' },
]

export const PUBLISHED_BY_CHOICES: readonly { value: PublishedBy | null; label: string }[] = [
  { value: null, label: 'Todos' },
  { value: 'inmobiliarias', label: 'Inmobiliarias' },
  { value: 'asesores', label: 'Asesores' },
  { value: 'dueno', label: 'Dueño directo' },
]

/** The chip row's labels hold what is chosen, so the row says what the list is. */
export function typeChipLabel(f: MapFilters): string {
  if (f.propertyTypes.length === 0) return 'Tipo'
  const first = PROPERTY_TYPE_LABELS[f.propertyTypes[0] as keyof typeof PROPERTY_TYPE_LABELS] ?? f.propertyTypes[0]!
  return f.propertyTypes.length === 1 ? first : `${first} +${f.propertyTypes.length - 1}`
}

export function bedroomsChipLabel(f: MapFilters): string {
  return f.bedroomsMin != null ? `${f.bedroomsMin}+ hab.` : 'Hab.'
}

export function publishedByChipLabel(f: MapFilters): string {
  return PUBLISHED_BY_CHOICES.find((c) => c.value === f.publishedBy && c.value)?.label ?? 'Publicado por'
}

const short = (n: number): string => (n >= 1000 && n % 1000 === 0 ? `${n / 1000}k` : n.toLocaleString('en-US'))

export function priceChipLabel(f: MapFilters): string {
  const sym = f.priceCurrency === 'PEN' ? 'S/' : 'US$'
  if (f.priceMin != null && f.priceMax != null) return `${sym} ${short(f.priceMin)} – ${short(f.priceMax)}`
  if (f.priceMin != null) return `Desde ${sym} ${short(f.priceMin)}`
  if (f.priceMax != null) return `Hasta ${sym} ${short(f.priceMax)}`
  return 'Precio'
}

/** A listing as the UI-03b card draws it (board b-w-card). */
export function explorarTile({ listing, property, house }: ListingWithProperty): ListingTileData {
  const ref = property.media?.photoKeys?.[0] ?? property.media?.propertyPhotoUrls?.[0]
  const baths = property.specs?.bathroomCount
  // DISC-37: a shared house says «Desde» its cheapest offer and «Lo ofrecen N».
  const price = house?.minPrice
    ? `Desde ${priceWithPeriod(house.minPrice, listing.operationType, property.rentalDurationType)}`
    : priceWithPeriod(listing.price, listing.operationType, property.rentalDurationType)
  return {
    href: `/property/${listing.id}`,
    photoUrl: ref ? card(ref) : undefined,
    ...(ref ? { photoRef: ref } : {}),
    price,
    ...(house ? { offeredBy: house.count } : {}),
    operation: listing.operationType === 'alquiler' ? 'alquiler' : 'venta',
    typeLabel: PROPERTY_TYPE_LABELS[property.propertyType as keyof typeof PROPERTY_TYPE_LABELS] ?? property.propertyType,
    bedrooms: property.specs?.bedroomCount ?? undefined,
    bathrooms: typeof baths === 'number' && baths > 0 ? baths : undefined,
    areaM2: property.specs?.totalAreaInSquareMeters || undefined,
    address: publicPlace(listing.showExactLocation, property.location),
    destacado: isBoostLive(listing),
  }
}

/** Where the phone's map button sits: always above what covers the map's
 *  bottom (the listing's card) and above the Mapbox logo and ⓘ, which sit
 *  just over that card — they must stay visible (Mapbox terms; DISC-02 gate). */
export const PHONE_LOGO_ROW = 36
export function phoneButtonBottom(cover: number): number {
  return cover + PHONE_LOGO_ROW + 8
}

// --- Capas del mapa ----------------------------------------------------------

export type MapBase = 'mapa' | 'satelite'
export type MapLight = 'dia' | 'noche'
export interface MapLayersChoice { base: MapBase; light: MapLight }

export const DEFAULT_LAYERS: MapLayersChoice = { base: 'mapa', light: 'dia' }

/** Mapbox Standard and Standard Satellite; both take a light preset. */
export function styleFor(base: MapBase): string {
  return base === 'satelite' ? 'mapbox://styles/mapbox/standard-satellite' : 'mapbox://styles/mapbox/standard'
}
export const lightPresetFor = (light: MapLight): 'day' | 'night' => (light === 'noche' ? 'night' : 'day')

const LAYERS_KEY = 'oqupa_map_layers_v1'
export function loadLayers(storage: Pick<Storage, 'getItem'> | undefined = safeStorage()): MapLayersChoice {
  try {
    const raw = JSON.parse(storage?.getItem(LAYERS_KEY) ?? 'null') as Partial<MapLayersChoice> | null
    return {
      base: raw?.base === 'satelite' ? 'satelite' : 'mapa',
      light: raw?.light === 'noche' ? 'noche' : 'dia',
    }
  } catch {
    return DEFAULT_LAYERS
  }
}
export function saveLayers(choice: MapLayersChoice, storage: Pick<Storage, 'setItem'> | undefined = safeStorage()): void {
  try {
    storage?.setItem(LAYERS_KEY, JSON.stringify(choice))
  } catch {
    /* a private window: the choice lasts this visit only */
  }
}
function safeStorage(): Storage | undefined {
  try {
    return typeof localStorage === 'undefined' ? undefined : localStorage
  } catch {
    return undefined
  }
}

// --- Mi ubicación ----------------------------------------------------------------

export const LOCATION_DENIED_MESSAGE = 'Tu navegador no comparte tu ubicación. Se cambia en el candado de la barra de direcciones.'

/**
 * Mi ubicación with the reason first (concept w-locask, w-sys-location): the
 * browser's prompt only ever follows a yes on our card. Already allowed: no
 * card (the browser will not ask). Refused in the browser: no card and no
 * prompt — a line on where to change it. null = show the Piura view.
 * GAP-01: a position of 'denied' (the browser's own prompt said no, see
 * currentPositionOrDenied) gets the same line.
 */
export async function locateWithAsk({
  permission, ask, position, onDenied,
}: {
  permission: () => Promise<PermissionState | 'unknown'>
  ask: () => Promise<boolean>
  position: () => Promise<{ lat: number; lng: number } | null | 'denied'>
  onDenied: () => void
}): Promise<{ lat: number; lng: number } | null> {
  let state: PermissionState | 'unknown' = 'unknown'
  try {
    state = await permission()
  } catch {
    state = 'unknown'
  }
  if (state === 'denied') {
    onDenied()
    return null
  }
  if (state !== 'granted' && !(await ask())) return null
  const at = await position()
  if (at === 'denied') {
    onDenied()
    return null
  }
  return at
}

/** The browser's word on location, without asking. */
export async function geolocationPermission(nav: Pick<Navigator, 'permissions'> | undefined = typeof navigator === 'undefined' ? undefined : navigator): Promise<PermissionState | 'unknown'> {
  if (!nav?.permissions?.query) return 'unknown'
  return (await nav.permissions.query({ name: 'geolocation' as PermissionName })).state
}
