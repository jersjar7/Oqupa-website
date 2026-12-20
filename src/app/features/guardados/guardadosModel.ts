// DISC-33 — Guardados on the website with its two views, Propiedades and
// Siguiendo (concept w-guardados, w-x-saved, w-guardempty, w-guardempty-quiet,
// w-saved-empty). No saved searches (ADR-085). Pure: no network, no React.

/** Off by default: the two-view Guardados and the undo on the heart. */
export const GUARDADOS_SWITCH = 'guardadosWeb'

export type GuardadosView = 'propiedades' | 'siguiendo'

export interface FeedSource { kind: 'inmobiliaria' | 'asesor'; key: string; name: string; photoKey: string | null; slug: string | null }
export interface FeedItem { listingId: string; source: { kind: 'inmobiliaria' | 'asesor'; key: string }; publishedAt: string | null; boosted: boolean }
export interface Feed { following: boolean; items: FeedItem[]; sources: FeedSource[] }

const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v : null)
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' ? (v as Record<string, unknown>) : {})
const kindOf = (v: unknown): 'inmobiliaria' | 'asesor' | null => (v === 'inmobiliaria' || v === 'asesor' ? v : null)

/** The gateway's follow.feed answer (LST-08) in the shape the page needs; null when it is not that shape. */
export function parseFeed(raw: unknown): Feed | null {
  const r = obj(raw)
  if (!Array.isArray(r.items) || !Array.isArray(r.sources)) return null
  const items: FeedItem[] = []
  for (const x of r.items) {
    const o = obj(x), s = obj(o.source)
    const listingId = str(o.listingId), kind = kindOf(s.kind), key = str(s.key)
    if (!listingId || !kind || !key) continue
    items.push({ listingId, source: { kind, key }, publishedAt: str(o.publishedAt), boosted: o.boosted === true })
  }
  const sources: FeedSource[] = []
  for (const x of r.sources) {
    const o = obj(x)
    const kind = kindOf(o.kind), key = str(o.key), name = str(o.name)
    if (!kind || !key || !name) continue
    sources.push({ kind, key, name, photoKey: str(o.photoKey), slug: str(o.slug) })
  }
  return { following: r.following === true, items, sources }
}

const SLUG = /^[A-Za-z0-9\-_]+$/
/** The followed page's address: /a/<slug> for an asesor, /<slug> (or /inmobiliaria/<id>) for an inmobiliaria. */
export function sourceHref(s: FeedSource): string | null {
  const slug = s.slug && SLUG.test(s.slug) ? s.slug : null
  if (s.kind === 'asesor') return slug ? `/a/${slug}` : null
  if (slug) return `/${slug}`
  const id = s.key.replace(/^inm_/, '')
  return SLUG.test(id) ? `/inmobiliaria/${id}` : null
}

export const newCountOf = (items: readonly Pick<FeedItem, 'source'>[], key: string) => items.filter((i) => i.source.key === key).length
export const newLine = (n: number) => (n <= 0 ? 'Nada nuevo' : n === 1 ? '1 nueva' : `${n} nuevas`)

const DAY = 86_400_000
const HOUR = 3_600_000
export const isNuevo = (publishedAt: string | null, now: number) => {
  const t = publishedAt ? Date.parse(publishedAt) : NaN
  return Number.isFinite(t) && now - t < 7 * DAY && now - t >= -HOUR
}

export function agoLabel(publishedAt: string | null, now: number): string {
  const t = publishedAt ? Date.parse(publishedAt) : NaN
  if (!Number.isFinite(t)) return ''
  const ms = Math.max(0, now - t)
  const n = (v: number, one: string, many: string) => `hace ${v} ${v === 1 ? one : many}`
  if (ms < HOUR) return 'hace un momento'
  if (ms < DAY) return n(Math.floor(ms / HOUR), 'hora', 'horas')
  if (ms < 14 * DAY) return n(Math.floor(ms / DAY), 'día', 'días')
  if (ms < 60 * DAY) return n(Math.floor(ms / (7 * DAY)), 'semana', 'semanas')
  return n(Math.floor(ms / (30 * DAY)), 'mes', 'meses')
}

/** The line under «Nada nuevo por ahora». */
export function quietLine(sources: readonly FeedSource[]): string {
  if (sources.length === 1) return `Sigues a ${sources[0]!.name}. Cuando publique algo, aparecerá aquí.`
  if (sources.length === 2) return `Sigues a ${sources[0]!.name} y a ${sources[1]!.name}. Cuando publiquen algo, aparecerá aquí.`
  return `Sigues a ${sources.length} cuentas. Cuando publiquen algo, aparecerá aquí.`
}
