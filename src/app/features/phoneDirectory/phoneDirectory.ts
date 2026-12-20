// VAR-16 — the Directorio, the search and Guardados at phone width (concept
// m-w-inm, m-w-search, m-w-guardados, m-w-guardados-empty). One server switch,
// `phoneDirectory`, off until it is turned on; off, or on a computer, every
// one of these pages is exactly what DISC-31 / DISC-33 / VAR-02 built.
// Presentation only: the lists, Seguir and the search are the ones already there.
import { useCapabilitySwitch } from '@/lib/capabilitySwitches'
import { usePhoneWidth } from '@/app/components/shell/phoneShell'
import type { InmCard } from '@/app/features/directory/directoryModel'
import { plural } from '@/app/features/directory/directoryModel'

export const PHONE_DIRECTORY_SWITCH = 'phoneDirectory'

/** The path of the search page (m-w-search). */
export const BUSCAR_PATH = '/buscar'

/** The switch is on and the screen is a phone's. */
export function usePhoneDirectory(): boolean {
  const on = useCapabilitySwitch(PHONE_DIRECTORY_SWITCH)
  const phone = usePhoneWidth()
  return on && phone
}

/** m-w-inm, under the title. */
export const PHONE_DIRECTORY_SUBTITLE = 'Todas las que publican en Oqupa.'

/** m-w-inm, line 2 of a tile: «42 propiedades · Piura». */
export function phoneInmLine(c: Pick<InmCard, 'propiedades' | 'distritos'>): string {
  const n = plural(c.propiedades, 'propiedad', 'propiedades')
  return c.distritos.length ? `${n} · ${c.distritos.join(' · ')}` : n
}

export { compactTileLine, compactPrice } from '@/app/components/ui/ListingTile'

export const BUSCAR_WORDS = {
  placeholder: 'Zona, inmobiliaria o asesor',
  back: 'Volver',
  clear: 'Borrar',
  zones: 'Zonas',
  people: 'Inmobiliarias y asesores',
} as const

/** What Explorar is told when it opens from a chosen zone (read once). */
export interface ZoneFocus {
  focusLat?: number
  focusLng?: number
  focusBox?: { south: number; west: number; north: number; east: number }
}
