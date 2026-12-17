// PRO-14 — every word of an independent asesor's Negocio on the website
// (concept F45 w-resumen-indep), of Visitas with none yet (F50
// w-visitas-empty) and of the logo and cover crop (F56–F59), as drawn; and the
// small rules that turn his data into those words.
import type { AgendaVisit, DayKey, VisitHours } from '@/app/features/visitas/visitasService'
import type { Row } from '@/app/features/negocio/services/negocioService'

/** The item's switch in config/capabilities (negocioFreeSwitch.ts reads it). */
export const NEGOCIO_FREE_SWITCH = 'webNegocioFree'

export const W = {
  // F45 — the side menu and his Resumen
  planLine: 'Asesor independiente · Plan Gratis',
  lockedLabel: (label: string) => `${label} (con Oqupa Negocio)`,
  join: 'Unirme a una inmobiliaria',
  joinLine: 'Pides unirte y ella te acepta',
  profileLine: 'Tu perfil, con tu mapa y tu QR',
  nextVisit: 'Tu próxima visita',
  see: 'Ver',
  ownTitle: 'Tus propiedades · últimos 30 días',
  seeAll: (n: number) => (n === 1 ? 'Ver la propiedad' : `Ver las ${n}`),
  colProperty: 'Propiedad',
  colStatus: 'Estado',
  colShown: 'Se mostró',
  colSeen: 'La abrieron',
  colWhatsapp: 'WhatsApp',
  // F50 — Visitas with none yet
  noVisitsTitle: 'Aún no tienes visitas',
  noVisitsLine: 'Cuando agendes una visita, aparece aquí con su día y su hora.',
  // The built Visitas words (visitasWords COPY.hoursTitle / noHoursYet).
  hoursTitle: 'Horario de visitas',
  noHoursYet: 'Aún no tienes horario de visitas.',
  // F56–F59 — the logo and the cover
  logoTitle: 'Tu logo',
  logoHint: 'Se ve cuadrado, con las esquinas redondeadas.',
  logoUse: 'Usar este logo',
  coverTitle: 'Tu portada',
  coverHint: 'Arrastra para moverla. En tu página se ve así de ancha.',
  coverUse: 'Usar esta portada',
  other: 'Elegir otra',
  cancel: 'Cancelar',
  smallTitle: 'Esta foto es pequeña',
  smallLine: 'Se vería borrosa. Usa una de al menos 1200 px de ancho.',
  coverFailed: 'No se subió tu portada. Revisa tu conexión.',
  retry: 'Reintentar',
} as const

/** Where «Unirme a una inmobiliaria» goes: the RUC search whose claimed card has «Pedir entrar» (ACC-05). */
export const JOIN_PATH = '/app/inmobiliaria/crear'

/** A cover narrower than this is refused before cropping (F58). */
export const COVER_MIN_WIDTH = 1200

/** «2 dueños piden ayuda en Castilla»; the district only when every one of them is in it. */
export function leadsTitle(n: number, districts: string[]): string {
  const head = n === 1 ? '1 dueño pide ayuda' : `${n} dueños piden ayuda`
  const named = [...new Set(districts.map((d) => d.trim()))]
  return named.length === 1 && named[0] ? `${head} en ${named[0]}` : head
}

/** «Usaste 0 de 1 este mes». */
export const usedLine = (used: number, limit: number): string => `Usaste ${used} de ${limit} este mes`

/** The first of his visits still to come (the list is the server's, any order). */
export function nextVisitOf(visits: AgendaVisit[], now: Date): AgendaVisit | null {
  const t = now.getTime()
  return [...visits].filter((x) => Date.parse(x.start) > t).sort((a, b) => Date.parse(a.start) - Date.parse(b.start))[0] ?? null
}

const DAYS: DayKey[] = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']
const SHORT = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom']
const time = (s: string) => s.replace(/^0(\d)/, '$1')
const and = (xs: string[]) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} y ${xs[xs.length - 1]}`)

/** «Lun a sáb · 9:00 a 18:00» — the days he shows houses and, when every one is the same, the hours. */
export function hoursSummary(h: VisitHours | null): string {
  if (!h) return W.noHoursYet
  const open = DAYS.map((k, i) => ({ i, ranges: h.weekly[k] ?? [] })).filter((d) => d.ranges.length > 0)
  if (open.length === 0) return W.noHoursYet
  const idx = open.map((d) => d.i)
  const run = idx.length >= 3 && idx.every((d, j) => j === 0 || d === idx[j - 1]! + 1)
  const words = idx.map((i, j) => (j === 0 ? SHORT[i]! : SHORT[i]!.toLowerCase()))
  const days = run ? `${words[0]} a ${words[words.length - 1]}` : and(words)
  const key = (r: VisitHours['weekly'][DayKey]) => r.map((x) => `${x.from}-${x.to}`).join(',')
  const same = open.every((d) => key(d.ranges) === key(open[0]!.ranges))
  if (!same) return days
  return `${days} · ${and(open[0]!.ranges.map((r) => `${time(r.from)} a ${time(r.to)}`))}`
}

/** The three rows of his Resumen: his available listings, most shown in 30 days first. */
export function topRows(rows: Row[], n = 3): Row[] {
  const shown = (r: Row) => (r.numbers ? r.numbers.totals.shown : -1)
  return rows.filter((r) => r.status === 'active').sort((a, b) => shown(b) - shown(a)).slice(0, n)
}
