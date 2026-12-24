// IA-20 — what the consent pages decide, as plain functions: the permission
// table's behaviour, the grant sent with the yes, the summary lines, and the
// addresses the page may follow. No React here, so each rule has a unit test.

import { GROUP_ROWS, COPY } from './consentWords'

export type Mode = 'ver' | 'preparar' | 'ejecutar'
export type GrantMode = Mode | 'none'
export const MODE_ORDER: Mode[] = ['ver', 'preparar', 'ejecutar']
const RANK: Record<GrantMode, number> = { none: 0, ver: 1, preparar: 2, ejecutar: 3 }

/** The server's own words (POST /oauth/options). */
export interface AccountInfo { accountKey: string; kind: 'personal' | 'inmobiliaria'; name: string | null; role: 'admin' | 'asesor' | null }
export interface ModesInfo { offered: Mode[]; allowed: Mode[] }
export interface ListingChoice { id: string; title: string; price: string | null; photoKey: string | null }
export interface AccountDetail {
  accountKey: string
  modes: Record<string, ModesInfo>
  resources: { allKind: 'personal' | 'company' | 'portfolio'; listings: ListingChoice[]; groups: { id: string; name: string }[]; truncated: boolean }
}
export interface Grant {
  groups: Record<string, GrantMode>
  resources: { scope: 'all' | 'listings' | 'groups'; listingIds: string[]; groupIds: string[] }
}
export interface OptionsAnswer {
  accounts: AccountInfo[]
  days: number
  reconsent: { accountKey: string; accountName: string | null; since: number | null; had: Grant | null; wants: Grant; connectionId: string; grantVersion: number } | null
  account: AccountDetail | null
}

export const MAX_LISTINGS = 50

/** Which cells of a row are lit: every offered mode up to the chosen one (Preparar includes Ver). */
export function litModes(offered: Mode[], chosen: GrantMode): Mode[] {
  return offered.filter((m) => RANK[m] <= RANK[chosen] && chosen !== 'none')
}

/**
 * Tapping a cell. The chosen mode is the highest lit one: tapping above it
 * raises it; tapping the chosen one steps down to the next offered mode below
 * (or off). A mode the policy takes away never changes anything.
 */
export function tapMode(info: ModesInfo, current: GrantMode, tapped: Mode): GrantMode {
  if (!info.offered.includes(tapped) || !info.allowed.includes(tapped)) return current
  if (current !== tapped) return tapped
  const below = info.offered.filter((m) => RANK[m] < RANK[tapped] && info.allowed.includes(m))
  return below[below.length - 1] ?? 'none'
}

/** The rows to draw: only groups the server offers for this account, in the drawn order. */
export function visibleRows(detail: AccountDetail) {
  return GROUP_ROWS.filter((r) => detail.modes[r.group])
}

/** The small line under a row that the inmobiliaria's policy limits (concept: «Ejecutar: tu inmobiliaria no lo permite»). */
export function blockedLine(info: ModesInfo): string | null {
  const blocked = info.offered.filter((m) => !info.allowed.includes(m))
  if (!blocked.length) return null
  if (!info.allowed.length) return COPY.blockedAll
  return COPY.blockedMode(COPY.modes[blocked[0] as Mode] ?? '')
}

export type Resource =
  | { kind: 'all' }
  | { kind: 'listings'; ids: string[] }
  | { kind: 'groups'; ids: string[] }

/** The grant the yes carries: the groups she lit, and the properties she chose. Nothing else. */
export function buildGrant(modes: Record<string, GrantMode>, resource: Resource): Grant {
  const groups: Record<string, GrantMode> = {}
  for (const [g, m] of Object.entries(modes)) if (m !== 'none') groups[g] = m
  const resources: Grant['resources'] =
    resource.kind === 'listings' ? { scope: 'listings', listingIds: [...new Set(resource.ids)], groupIds: [] }
      : resource.kind === 'groups' ? { scope: 'groups', listingIds: [], groupIds: [...new Set(resource.ids)] }
        : { scope: 'all', listingIds: [], groupIds: [] }
  return { groups, resources }
}

/** At least one group is on (the server refuses an empty grant). */
export function hasAnyPermission(modes: Record<string, GrantMode>): boolean {
  return Object.values(modes).some((m) => m !== 'none')
}

/** Can the choice go on? A limited choice needs at least one item, never more than the server takes. */
export function resourceReady(r: Resource): boolean {
  if (r.kind === 'all') return true
  return r.ids.length >= 1 && (r.kind === 'groups' || r.ids.length <= MAX_LISTINGS)
}

/** «ver y preparar», «preparar», «ver» — the summary's words for one group. */
export function modeWords(mode: GrantMode): string {
  if (mode === 'none') return ''
  if (mode === 'ver') return 'ver'
  if (mode === 'preparar') return 'ver y preparar'
  return 'ver, preparar y ejecutar'
}

export interface SummaryLine { group: string; label: string; words: string }
/** One line per group that is on, in the drawn order, with the mode in words (the review step and «Ya tiene»). */
export function summaryLines(grant: Grant | null | undefined): SummaryLine[] {
  if (!grant) return []
  return GROUP_ROWS.flatMap((r) => {
    const m = (grant.groups[r.group] ?? 'none') as GrantMode
    return m === 'none' ? [] : [{ group: r.group, label: r.label, words: modeWords(m) }]
  })
}

export function resourcesWithin(next: Grant['resources'], prev: Grant['resources'] | undefined): boolean {
  if (!prev) return false
  if (prev.scope === 'all') return true
  if (next.scope !== prev.scope) return false
  const key = prev.scope === 'listings' ? 'listingIds' : 'groupIds'
  return next[key].every((id) => prev[key].includes(id))
}

/** What a re-consent adds: groups whose mode rose, and whether the properties widened. */
export function whatIsNew(had: Grant | null, wants: Grant): { groups: SummaryLine[]; resources: boolean } {
  const groups = GROUP_ROWS.flatMap((r) => {
    const before = (had?.groups[r.group] ?? 'none') as GrantMode
    const after = (wants.groups[r.group] ?? 'none') as GrantMode
    return RANK[after] > RANK[before] ? [{ group: r.group, label: r.label, words: modeWords(after) }] : []
  })
  // Wider unless every property the new grant reaches was already reached: «all» covers everything, a different scope covers nothing.
  const widened = !resourcesWithin(wants.resources, had?.resources)
  return { groups, resources: widened }
}

/** «Mi cartera asignada» and its kin: the line for the properties in the review. */
export function propertiesLine(
  kind: AccountDetail['resources']['allKind'], resource: Resource, count: number, groupNames: string[],
): string {
  if (resource.kind === 'listings') return `${COPY.count(resource.ids.length)} que elegiste`
  if (resource.kind === 'groups') return groupNames.length === 1 ? `El grupo ${groupNames[0]}` : `Los grupos ${groupNames.join(', ')}`
  if (kind === 'company') return 'Toda la inmobiliaria'
  if (kind === 'portfolio') return count ? `Tus ${count} propiedades asignadas y las que te asignen después` : 'Tu cartera asignada, también las que te asignen después'
  return count ? `Tus ${count} propiedades y las que publiques después` : 'Tus propiedades, también las que publiques después'
}

/**
 * Where the browser may be sent after an answer. The server's yes goes only to
 * its own /oauth/finish; a no goes only to the callback host the page showed.
 * Anything else is dropped (a page must never become an open redirect).
 */
export function safeFinish(to: unknown, serverBase: string): string | null {
  if (typeof to !== 'string') return null
  try {
    const u = new URL(to)
    const b = new URL(serverBase)
    return u.origin === b.origin && u.pathname === '/oauth/finish' && u.protocol === b.protocol ? u.toString() : null
  } catch {
    return null
  }
}
export function safeDenied(to: unknown, redirectHost: string): string | null {
  if (typeof to !== 'string') return null
  try {
    const u = new URL(to)
    return (u.protocol === 'https:' || (u.protocol === 'http:' && u.hostname === 'localhost')) && u.host === redirectHost ? u.toString() : null
  } catch {
    return null
  }
}
