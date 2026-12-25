// STU-WEB-PROJ — the pure rules of the screens: what state a project is in, the chips and their counts, the version list,
// what the Rehacer panel shows, and «hace 2 horas». No network, no React.
import type { ProjectDetail, ProjectRow, ProjectStatus, Version } from './projectsApi'

export type CardState = 'ready' | 'running' | 'failed' | 'cancelled' | 'draft'
/**
 * A failed re-edit leaves the project's status `failed` while the earlier video is still her current one (results.js), so a project
 * that has a current video and failed is still «Lista»; a running one with a current video is a re-edit in progress.
 */
export const cardState = (p: Pick<ProjectRow, 'status' | 'currentVersionId'>): CardState => {
  const s: ProjectStatus = p.status
  if (s === 'partial') return 'ready'
  if (s === 'failed' && p.currentVersionId) return 'ready'
  return s
}
export const isRedoing = (p: Pick<ProjectRow, 'status' | 'currentVersionId'>): boolean => p.status === 'running' && p.currentVersionId !== null

export type ChipKey = 'all' | 'video' | 'images' | 'favorites' | 'running' | 'drafts'
export const CHIP_ORDER: readonly ChipKey[] = ['all', 'video', 'images', 'favorites', 'running', 'drafts']

const inChip = (p: ProjectRow, chip: ChipKey): boolean => {
  switch (chip) {
    case 'all': return true
    case 'video': return p.kind === 'video' || p.kind === 'mixed'
    case 'images': return p.kind === 'images' || p.kind === 'mixed'
    case 'favorites': return p.favorite
    case 'running': return p.status === 'running'
    case 'drafts': return p.status === 'draft'
  }
}
export const chipCounts = (rows: ProjectRow[]): Record<ChipKey, number> =>
  Object.fromEntries(CHIP_ORDER.map((c) => [c, rows.filter((r) => inChip(r, c)).length])) as Record<ChipKey, number>
const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
/** `nameOf`: the name she sees on the card (the property's, STU-UX-NAV); the stored title by default. */
export const filterProjects = (rows: ProjectRow[], chip: ChipKey, q: string, nameOf: (r: ProjectRow) => string = (r) => r.title): ProjectRow[] => {
  const needle = fold(q.trim())
  return rows.filter((r) => inChip(r, chip) && (!needle || fold(nameOf(r)).includes(needle) || fold(r.title).includes(needle)))
}

const MIN = 60_000
const HOUR = 60 * MIN
const DAY = 24 * HOUR
/** «hace un momento», «hace 10 minutos», «hace 2 horas», «ayer», «hace 5 días»; nothing when the time is unknown. */
export function agoWords(ms: number | null, now: number): string {
  if (ms === null) return ''
  const d = Math.max(0, now - ms)
  if (d < MIN) return 'hace un momento'
  if (d < HOUR) { const m = Math.floor(d / MIN); return `hace ${m} ${m === 1 ? 'minuto' : 'minutos'}` }
  if (d < DAY) { const h = Math.floor(d / HOUR); return `hace ${h} ${h === 1 ? 'hora' : 'horas'}` }
  const days = Math.floor(d / DAY)
  if (days === 1) return 'ayer'
  if (days < 60) return `hace ${days} días`
  const months = Math.floor(days / 30)
  return `hace ${months} meses`
}

export const isReadyVersion = (v: Version): boolean => (v.status === 'ready' || v.status === 'partial') && v.deliverables.some((d) => d.kind === 'video' && d.status === 'ready' && d.url !== null)

/** The versions she can open, newest first. */
export const readyVersions = (p: ProjectDetail): Version[] => p.versions.filter(isReadyVersion).sort((a, b) => b.number - a.number)

/** The video of the current version (the one she plays, downloads and shares). */
export function currentVideo(p: ProjectDetail): { version: Version; url: string; posterUrl: string | null } | null {
  const v = p.versions.find((x) => x.versionId === p.currentVersionId && isReadyVersion(x)) ?? readyVersions(p)[0]
  const d = v?.deliverables.find((x) => x.kind === 'video' && x.status === 'ready' && x.url !== null)
  return v && d?.url ? { version: v, url: d.url, posterUrl: d.posterUrl } : null
}

/** The number the next re-edit will be saved as (a failed attempt keeps its number). */
export const nextVersionNumber = (p: ProjectDetail): number => p.versions.reduce((m, v) => Math.max(m, v.number), 0) + 1

export type RedoPanel =
  | { kind: 'free'; left: number }
  | { kind: 'running'; left: number }
  | { kind: 'failed'; left: number }
  | { kind: 'used' }

/**
 * What the Rehacer panel shows. Running wins; then a failed last attempt (newer than the current version) with changes left;
 * then the free form; no changes left says so.
 */
export function redoPanel(p: ProjectDetail): RedoPanel | null {
  const v = p.video
  const cur = currentVideo(p)
  if (!v || !cur || !v.mine) return null // an admin reading a colleague's video cannot re-edit it
  const running = v.revising || p.versions.some((x) => x.status === 'running' && x.number > cur.version.number)
  if (running) return { kind: 'running', left: v.revisionsLeft }
  if (v.revisionsLeft <= 0) return { kind: 'used' }
  const newest = [...p.versions].sort((a, b) => b.number - a.number)[0]
  if (newest && newest.number > cur.version.number && (newest.status === 'failed' || newest.status === 'cancelled')) return { kind: 'failed', left: v.revisionsLeft }
  return { kind: 'free', left: v.revisionsLeft }
}

export type PageState = 'delivered' | 'working' | 'failed' | 'cancelled' | 'draft' | 'unavailable'
export function pageState(p: ProjectDetail): PageState {
  if (currentVideo(p)) return 'delivered'
  if (p.status === 'ready' || p.status === 'partial') return 'unavailable' // delivered, but no link could be made now
  if (p.status === 'running') return 'working'
  if (p.status === 'failed') return 'failed'
  if (p.status === 'cancelled') return 'cancelled'
  return p.status === 'draft' ? 'draft' : 'working'
}

export const mmss = (sec: number): string => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`
