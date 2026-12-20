// DISC-31 — the website Directorio (concept w-inm, w-x-agents, w-search):
// what the server's list answer (ACC-10b) becomes on a card, and the words.
// Pure: no network, no React.

/** Off by default: the Directorio page, its route and the people in the search. */
export const DIRECTORY_SWITCH = 'directoryWeb'

export type DirectoryTab = 'inmobiliarias' | 'asesores'
export const PIURA = 'PE20'

export interface InmCard {
  kind: 'inmobiliaria'
  id: string
  nombre: string
  path: string
  logoKey: string | null
  verificada: boolean
  distritos: string[]
  propiedades: number
  asesores: number
  operaciones: ('venta' | 'alquiler')[]
  portadas: string[]
}
export interface AsesorCard {
  kind: 'asesor'
  id: string
  nombre: string
  path: string
  photoKey: string | null
  inmobiliaria: string | null
  independiente: boolean
  propiedades: number
}
export type DirectoryCard = InmCard | AsesorCard

export interface ListAnswer {
  items: DirectoryCard[]
  total: number
  restantes: number
  siguiente: string | null
  totales: { inmobiliarias: number; asesores: number }
}

const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v : null)
const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0)
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' ? (v as Record<string, unknown>) : {})
/** A page address the site serves: starts with one slash, never a protocol-relative or outside link. */
const safePath = (v: unknown): string | null => {
  const s = str(v)
  return s && /^\/[A-Za-z0-9\-_/]+$/.test(s) && !s.startsWith('//') ? s : null
}

function parseCard(raw: unknown): DirectoryCard | null {
  const r = obj(raw)
  const id = str(r.id), nombre = str(r.nombre), path = safePath(r.path)
  if (!id || !nombre || !path) return null
  if (r.kind === 'inmobiliaria') {
    return {
      kind: 'inmobiliaria', id, nombre, path,
      logoKey: str(r.logoKey), verificada: r.verificada === true,
      distritos: (Array.isArray(r.distritos) ? r.distritos : []).map(str).filter((x): x is string => x !== null).slice(0, 2),
      propiedades: num(r.propiedades), asesores: num(r.asesores),
      operaciones: (Array.isArray(r.operaciones) ? r.operaciones : []).filter((o): o is 'venta' | 'alquiler' => o === 'venta' || o === 'alquiler'),
      portadas: (Array.isArray(r.portadas) ? r.portadas : []).map(str).filter((x): x is string => x !== null).slice(0, 3),
    }
  }
  if (r.kind === 'asesor') {
    return { kind: 'asesor', id, nombre, path, photoKey: str(r.photoKey), inmobiliaria: str(r.inmobiliaria), independiente: r.independiente === true, propiedades: num(r.propiedades) }
  }
  return null
}

/** The callable's answer in the shape the page needs, or null when it is not that shape. */
export function parseListAnswer(raw: unknown): ListAnswer | null {
  const r = obj(raw)
  if (!Array.isArray(r.items)) return null
  const t = obj(r.totales)
  return {
    items: r.items.map(parseCard).filter((c): c is DirectoryCard => c !== null),
    total: num(r.total), restantes: num(r.restantes), siguiente: str(r.siguiente),
    totales: { inmobiliarias: num(t.inmobiliarias), asesores: num(t.asesores) },
  }
}

export const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

/** «Venta y alquiler» · «Venta» · «Alquiler» · '' (the feed has not been rebuilt yet). */
export function operacionesLabel(ops: readonly string[]): string {
  const v = ops.includes('venta'), a = ops.includes('alquiler')
  return v && a ? 'Venta y alquiler' : v ? 'Venta' : a ? 'Alquiler' : ''
}

export const inmLine = (c: InmCard) => `${plural(c.propiedades, 'propiedad', 'propiedades')} · ${plural(c.asesores, 'asesor', 'asesores')}`

/** Line 2 of an asesor card: his inmobiliaria, or «Independiente». */
export const asesorWhere = (c: AsesorCard) => (c.independiente || !c.inmobiliaria ? 'Independiente' : c.inmobiliaria)

export const pageTitle = (tab: DirectoryTab, departamento: string) => `${tab === 'inmobiliarias' ? 'Inmobiliarias' : 'Asesores'} en ${departamento}`
export const pageSubtitle = (tab: DirectoryTab) => tab === 'inmobiliarias'
  ? 'Todas las que publican en Oqupa, con sus propiedades a la vista.'
  : 'Quienes publican en Oqupa, con sus propiedades a la vista.'

/** Who Siguiendo follows: `inm_<id>` for an inmobiliaria, the asesor's uid for an asesor. */
export const followKey = (c: DirectoryCard) => (c.kind === 'inmobiliaria' ? `inm_${c.id}` : c.id)

/** The query of one list request, only the filters that apply to the tab. */
export interface ListQuery {
  tab: DirectoryTab
  departamento?: string
  distrito?: string
  operacion?: 'venta' | 'alquiler'
  verificada?: boolean
  independientes?: boolean
}
export function listRequest(q: ListQuery, after?: string | null, limit = 12): Record<string, unknown> {
  const r: Record<string, unknown> = { mode: 'list', tab: q.tab, limit }
  if (q.departamento) r.departamento = q.departamento
  if (q.distrito) r.distrito = q.distrito
  if (q.tab === 'inmobiliarias') {
    if (q.operacion) r.operacion = q.operacion
    if (q.verificada) r.verificada = true
  } else if (q.independientes) r.independientes = true
  if (after) r.after = after
  return r
}
