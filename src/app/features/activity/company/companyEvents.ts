// ACT-CO — Actividad of an inmobiliaria (Batch D2 Z50, Z51): a member's own
// edits of the company's listings, and the administradora's view of the
// team's. The server writes one row per edit (`activity`, `inmId` set); this
// turns a row into the words drawn. Never a code name, never free text: a
// row names the KIND of change (price, description, photos, specs, location)
// and the price move, because a hidden address may sit in a description.

export type ChangeKind = 'price' | 'description' | 'photos' | 'specs' | 'location'
const KINDS: readonly ChangeKind[] = ['price', 'description', 'photos', 'specs', 'location']
/** What a company row may be: a person's edit, or an AI's description change. */
const COMMANDS = new Set(['listing.editDetails', 'listing.update'])

export interface Money { amount: number; currency: string }

export interface CompanyEvent {
  id: string
  at: Date | null
  inmId: string
  actorUid: string | null
  /** Set when an AI made it ("ChatGPT"); the person it acted for is `actorUid`. */
  ai: string | null
  listingId: string | null
  kinds: ChangeKind[]
  photosAdded: number
  photosRemoved: number
  priceBefore: Money | null
  priceAfter: Money | null
}

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
const str = (v: unknown): string | null => (typeof v === 'string' && v ? v : null)
const count = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0)
const money = (v: unknown): Money | null =>
  isObj(v) && typeof v.amount === 'number' && typeof v.currency === 'string' ? { amount: v.amount, currency: v.currency } : null

function toDate(v: unknown): Date | null {
  if (v instanceof Date) return v
  if (isObj(v) && typeof (v as { toDate?: unknown }).toDate === 'function') {
    const d = (v as { toDate: () => unknown }).toDate()
    return d instanceof Date && !Number.isNaN(d.getTime()) ? d : null
  }
  return null
}

const AI_NAMES: Record<string, string> = { claude: 'Claude', chatgpt: 'ChatGPT' }

/** One Firestore row → a company event, or null for anything else (personal, refused, not an edit). */
export function companyEventFromDoc(id: string, data: unknown): CompanyEvent | null {
  if (!isObj(data)) return null
  const inmId = str(data.inmId)
  if (!inmId) return null
  if (data.result !== 'applied') return null
  const command = str(data.command)
  if (!command || !COMMANDS.has(command)) return null
  const actor = isObj(data.actor) ? data.actor : {}
  const before = isObj(data.before) ? data.before : {}
  const after = isObj(data.after) ? data.after : {}
  const summary = isObj(data.summary) ? data.summary : null
  let kinds: ChangeKind[]
  if (summary && Array.isArray(summary.kinds)) {
    kinds = KINDS.filter((k) => (summary.kinds as unknown[]).includes(k))
  } else if (command === 'listing.update') {
    // An AI's change: only the fields it names.
    kinds = (['price', 'description'] as const).filter((k) => k in after)
  } else {
    // Written before ACT-CO: the row carried the price only.
    kinds = ['price']
  }
  const aiKind = actor.kind === 'ai'
  const target = isObj(data.target) && data.target.kind === 'listing' ? str(data.target.id) : null
  return {
    id,
    at: toDate(data.at),
    inmId,
    actorUid: str(actor.uid),
    ai: aiKind ? (AI_NAMES[String(actor.client ?? '').toLowerCase()] ?? 'Una IA conectada') : null,
    listingId: target,
    kinds,
    photosAdded: summary ? count(summary.photosAdded) : 0,
    photosRemoved: summary ? count(summary.photosRemoved) : 0,
    priceBefore: money(before.price),
    priceAfter: money(after.price),
  }
}

const photos = (n: number) => (n === 1 ? '1 foto' : `${n} fotos`)

const DATA_WORD: Record<ChangeKind, string> = {
  price: 'precio', description: 'descripción', photos: 'fotos', specs: 'características', location: 'ubicación',
}

/** "precio, descripción y fotos". */
export function kindsLabel(e: Pick<CompanyEvent, 'kinds'>): string {
  const w = e.kinds.map((k) => DATA_WORD[k])
  return w.length <= 1 ? (w[0] ?? '') : `${w.slice(0, -1).join(', ')} y ${w[w.length - 1]}`
}

type Voice = 'you' | 'they'

function titleOf(e: CompanyEvent, thing: string, v: Voice): string {
  const you = v === 'you'
  if (e.ai) {
    return you ? `${e.ai} cambió la descripción` : `Cambió la descripción con ${e.ai}`
  }
  const kind = e.kinds.length === 1 ? e.kinds[0]! : null
  if (!kind) return `${you ? 'Cambiaste' : 'Cambió'} varios datos de ${thing}`
  switch (kind) {
    case 'price': return `${you ? 'Cambiaste' : 'Cambió'} el precio de ${thing}`
    case 'description': return `${you ? 'Cambiaste' : 'Cambió'} la descripción de ${thing}`
    case 'specs': return `${you ? 'Cambiaste' : 'Cambió'} las características de ${thing}`
    case 'location': return `${you ? 'Cambiaste' : 'Cambió'} la ubicación de ${thing}`
    case 'photos':
      if (e.photosAdded > 0 && e.photosRemoved === 0) return `${you ? 'Agregaste' : 'Agregó'} ${photos(e.photosAdded)} a ${thing}`
      if (e.photosRemoved > 0 && e.photosAdded === 0) return `${you ? 'Quitaste' : 'Quitó'} ${photos(e.photosRemoved)} de ${thing}`
      return `${you ? 'Cambiaste' : 'Cambió'} las fotos de ${thing}`
  }
}

/** Z50: «Cambiaste el precio de una casa». `thing` is «una casa». */
export const memberTitle = (e: CompanyEvent, thing: string): string => titleOf(e, thing, 'you')
/** Z51: «Cambió el precio de una casa». */
export const teamTitle = (e: CompanyEvent, thing: string): string => titleOf(e, thing, 'they')

const ARTICLE: Record<string, string> = {
  casa: 'una casa', departamento: 'un departamento', terreno: 'un terreno', oficina: 'una oficina',
  'local comercial': 'un local comercial', alojamiento: 'un alojamiento', cuarto: 'un cuarto',
}

/** «una casa» from the listing's name ("Casa en Castilla"); «una propiedad» when it is not known. */
export function typeOf(label: string | undefined): string {
  const head = (label ?? '').split(' en ')[0]!.trim().toLowerCase()
  return ARTICLE[head] ?? 'una propiedad'
}

// The drawing writes soles as «S/ 350,000» (no dot), dollars as «US$ …».
const SYMBOL: Record<string, string> = { PEN: 'S/', USD: 'US$' }
const fmt = (m: Money) => `${SYMBOL[m.currency] ?? ''}\u00a0${m.amount.toLocaleString('en-US')}`.trim()

/**
 * The line under the title: the listing, the company (a member's view only),
 * and the price move when the price changed. Nothing the editor typed.
 */
export function detailLine(e: CompanyEvent, listing: { label: string } | undefined, company?: string): string {
  const parts = [listing?.label ?? 'Publicación']
  if (company) parts.push(company)
  if (e.kinds.includes('price') && e.priceBefore && e.priceAfter) parts.push(`${fmt(e.priceBefore)} → ${fmt(e.priceAfter)}`)
  else if (e.kinds.includes('price') && e.priceAfter) parts.push(fmt(e.priceAfter))
  else if (e.ai) parts.push(`${e.ai} lo preparó`)
  return parts.join(' · ')
}

const DAY = new Intl.DateTimeFormat('es-PE', { timeZone: 'America/Lima', day: 'numeric', month: 'long' })
const KEY = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Lima', year: 'numeric', month: '2-digit', day: '2-digit' })
const CLOCK = new Intl.DateTimeFormat('es-PE', { timeZone: 'America/Lima', hour: 'numeric', minute: '2-digit', hour12: false })

/** "11:20" in Lima time. */
export function clockLabel(at: Date | null): string {
  return at ? CLOCK.format(at).replace(/^0/, '') : ''
}

export interface DayGroup { key: string; label: string; rows: CompanyEvent[] }

/** Rows by Lima day, newest day first; today reads «Hoy · 9 de diciembre». */
export function groupByDay(rows: CompanyEvent[], now: Date = new Date()): DayGroup[] {
  const today = KEY.format(now)
  const out: DayGroup[] = []
  for (const r of rows) {
    const at = r.at ?? now
    const key = KEY.format(at)
    let g = out.find((x) => x.key === key)
    if (!g) {
      g = { key, label: key === today ? `Hoy · ${DAY.format(at)}` : DAY.format(at), rows: [] }
      out.push(g)
    }
    g.rows.push(r)
  }
  return out
}
