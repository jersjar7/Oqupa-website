// DISC-31 (w-search) — the one search: zones first, then «Inmobiliarias y
// asesores». Search rows for the people the server found, and the heading each
// group gets. The «N propiedades» counts of the drawing have no source yet and
// are left out (missing-designs).
import type { SearchResult } from '@/app/components/ui/SearchBox'
import type { NameHit } from './directoryService'

export const ZONES_GROUP = 'Zonas'
export const PEOPLE_GROUP = 'Inmobiliarias y asesores'

/** Rows for the people, and the page each opens. */
export function peopleRows(hits: NameHit[]): { rows: SearchResult[]; paths: Map<string, string> } {
  const paths = new Map<string, string>()
  const rows = hits.map((h): SearchResult => {
    const id = `n:${h.path}`
    paths.set(id, h.path)
    return h.kind === 'inmobiliaria'
      ? { id, kind: 'agency', title: h.nombre, subtitle: 'Inmobiliaria', group: PEOPLE_GROUP }
      : { id, kind: 'agent', title: h.nombre, subtitle: h.inmobiliaria ? `Asesor · ${h.inmobiliaria}` : 'Asesor', group: PEOPLE_GROUP }
  })
  return { rows, paths }
}

/** Zones keep their order; with people beside them they get the «Zonas» heading. */
export function withGroups(zones: SearchResult[], people: SearchResult[]): SearchResult[] {
  if (people.length === 0) return zones
  return [...zones.map((z) => ({ ...z, group: ZONES_GROUP })), ...people]
}
