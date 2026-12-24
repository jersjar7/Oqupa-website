// IA-24 — what the administradora's Conexiones de IA decides, as plain functions (no React). The server decides everything
// (platform spec 07 §8.12, §8.5); these read its answers carefully and never invent a state.
import {
  AI_CONNECTION_STATES, isAiConnectionState, providerName, type AiConnectionState, type AiProvider,
} from '@/app/features/aiHelp/aiConnectionWords'
import type { GrantMode, Mode } from '@/app/features/aiConsent/consentModel'
import { OFFERED } from '@/app/features/aiConnections/aiConnectionsModel'
import { TEAM_PAGE } from './aiTeamWords'

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
const str = (v: unknown): string | null => (typeof v === 'string' && v ? v : null)
const ms = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null)
const ID = /^[A-Za-z0-9_-]{1,128}$/

export const AI_GROUPS = ['explorar', 'publicaciones', 'analitica', 'contactos', 'negocio'] as const
export type AiGroup = (typeof AI_GROUPS)[number]
export type PolicyMax = 'off' | Mode
const POLICY_MODES: PolicyMax[] = ['off', 'ver', 'preparar', 'ejecutar']
const RANK: Record<string, number> = { off: 0, none: 0, ver: 1, preparar: 2, ejecutar: 3 }

export interface TeamRow {
  connectionId: string
  uid: string | null
  memberName: string | null
  provider: AiProvider
  providerName: string
  status: AiConnectionState
  label: string
  scope: 'all' | 'listings' | 'groups'
  groups: Record<string, GrantMode>
  pausedBy: 'admin' | 'person' | null
  createdAtMs: number | null
  lastUsedAtMs: number | null
  statusAtMs: number | null
}

export interface Policy { maxMode: PolicyMax; /** null = every group is kept. */ groups: string[] | null }
export interface TeamRead { rows: TeamRow[]; policy: Policy; inmName: string }

const providerOf = (v: unknown): AiProvider => (v === 'claude' || v === 'chatgpt' ? v : 'other')
const modeOf = (v: unknown): GrantMode => (v === 'ver' || v === 'preparar' || v === 'ejecutar' ? v : 'none')

/** The server's `aiConnection.team`, read carefully: a row it does not understand is dropped. */
export function parseTeam(data: unknown): TeamRead {
  const d = isObj(data) ? data : {}
  const raw = Array.isArray(d.connections) ? d.connections : []
  const rows: TeamRow[] = []
  for (const r of raw) {
    if (!isObj(r) || !isAiConnectionState(r.status)) continue
    const id = str(r.connectionId)
    if (!id || !ID.test(id)) continue
    const provider = providerOf(r.provider)
    const groups: Record<string, GrantMode> = {}
    if (isObj(r.groups)) for (const g of AI_GROUPS) groups[g] = modeOf(r.groups[g])
    rows.push({
      connectionId: id,
      uid: str(r.uid),
      memberName: str(r.memberName),
      provider,
      providerName: providerName(provider),
      status: r.status,
      label: AI_CONNECTION_STATES[r.status].label,
      scope: r.scope === 'listings' || r.scope === 'groups' ? r.scope : 'all',
      groups,
      pausedBy: r.pausedBy === 'admin' ? 'admin' : r.pausedBy === 'person' ? 'person' : null,
      createdAtMs: ms(r.createdAtMs),
      lastUsedAtMs: ms(r.lastUsedAtMs),
      statusAtMs: ms(r.statusAtMs),
    })
  }
  const p = isObj(d.policy) ? d.policy : null
  const maxMode = p && POLICY_MODES.includes(p.maxMode as PolicyMax) ? (p.maxMode as PolicyMax) : 'preparar'
  const groups = p && Array.isArray(p.groups) ? p.groups.filter((g): g is string => typeof g === 'string' && (AI_GROUPS as readonly string[]).includes(g)) : null
  return {
    rows,
    policy: { maxMode, groups },
    inmName: isObj(d.inmobiliaria) ? str(d.inmobiliaria.name) ?? '' : '',
  }
}

export interface TeamActions { pause: boolean; resume: boolean; disconnect: boolean }

/**
 * What the administradora may do to a row. The server moves only active → paused, a pause an administradora made →
 * active, and active / paused / suspended → disconnected; the page offers exactly that.
 */
export function teamActions(row: Pick<TeamRow, 'status' | 'pausedBy'>): TeamActions {
  switch (row.status) {
    case 'active': return { pause: true, resume: false, disconnect: true }
    case 'paused': return { pause: false, resume: row.pausedBy === 'admin', disconnect: true }
    case 'revoked': case 'role_changed': case 'denied': case 'requested': return { pause: false, resume: false, disconnect: false }
    default: return { pause: false, resume: false, disconnect: true }
  }
}

export function propsLine(row: Pick<TeamRow, 'scope' | 'status'>): string {
  if (row.status === 'revoked' || row.status === 'role_changed') return TEAM_PAGE.none
  if (row.scope === 'listings') return TEAM_PAGE.listingsChosen
  if (row.scope === 'groups') return TEAM_PAGE.groupsChosen
  return TEAM_PAGE.allProps
}

export type RoleMap = Map<string, { role: 'admin' | 'asesor' }>

const roleWord = (r: 'admin' | 'asesor') => (r === 'admin' ? TEAM_PAGE.roleAdmin : TEAM_PAGE.roleAsesor)

/** Who started the connection: her name and, below it, her role (or that she left). */
export function whoLine(row: Pick<TeamRow, 'uid' | 'memberName' | 'status'>, roles: RoleMap): { name: string; sub: string } {
  const name = row.memberName ?? TEAM_PAGE.someone
  const m = row.uid ? roles.get(row.uid) : undefined
  if (m) return { name, sub: roleWord(m.role) }
  if (row.status === 'revoked' && row.memberName) return { name, sub: TEAM_PAGE.gone }
  return { name, sub: '' }
}

const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
/** «8 de dic.» in Lima time. */
function shortDate(t: number): string {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Lima', day: 'numeric', month: 'numeric' }).formatToParts(new Date(t))
  const day = String(Number(parts.find((p) => p.type === 'day')?.value ?? '1'))
  const month = Number(parts.find((p) => p.type === 'month')?.value ?? '1')
  return `${day} de ${MONTHS[month - 1]}.`
}

/** The yellow line above the table: the latest ended connection of someone who is no longer in the team. */
export function leaverNotice(rows: TeamRow[], roles: RoleMap, inmName: string): string | null {
  const gone = rows
    .filter((r) => r.status === 'revoked' && r.memberName && r.uid && !roles.has(r.uid) && r.statusAtMs !== null)
    .sort((a, b) => (b.statusAtMs ?? 0) - (a.statusAtMs ?? 0))[0]
  if (!gone) return null
  return `${gone.memberName} salió del equipo el ${shortDate(gone.statusAtMs!)} Su conexión con ${inmName || 'la inmobiliaria'} terminó al instante.`
}

/** «Publicaciones: ver y preparar» for the second line of a working row. */
export function publicationsLine(row: Pick<TeamRow, 'groups' | 'status'>): string | null {
  if (row.status !== 'active') return null
  const m = row.groups.publicaciones
  if (!m || m === 'none') return null
  return `Publicaciones: ${m === 'ver' ? 'ver' : m === 'preparar' ? 'ver y preparar' : 'ver, preparar y ejecutar'}`
}

// ---- Política ----

export type CellState = 'on' | 'off' | 'none'
export interface PolicyCell { kept: boolean; ver: CellState; preparar: CellState; ejecutar: CellState }

/**
 * The drawn grid, from what the server keeps: ONE ceiling for every group plus the groups kept. A mode is lit when its group is kept
 * and the mode is within the ceiling; a dash where the group has no such mode (the server offers explorar only Ver and Ejecutar, …).
 */
export function policyCells(p: Policy): Record<AiGroup, PolicyCell> {
  const out = {} as Record<AiGroup, PolicyCell>
  for (const g of AI_GROUPS) {
    const kept = p.groups === null || p.groups.includes(g)
    const cell = (m: Mode): CellState => (!OFFERED[g]!.includes(m) ? 'none' : kept && RANK[m]! <= RANK[p.maxMode]! ? 'on' : 'off')
    out[g] = { kept, ver: cell('ver'), preparar: cell('preparar'), ejecutar: cell('ejecutar') }
  }
  return out
}

/** Tapping a mode sets the ceiling to it; tapping the ceiling itself lowers it one step (Ver → off). */
export function tapPolicyMode(current: PolicyMax, tapped: Mode): PolicyMax {
  if (current !== tapped) return tapped
  return tapped === 'ejecutar' ? 'preparar' : tapped === 'preparar' ? 'ver' : 'off'
}

/** The page's state from the read policy: every group listed explicitly. */
export function policyFromRead(p: Policy): { maxMode: PolicyMax; groups: string[] } {
  return { maxMode: p.maxMode, groups: p.groups === null ? [...AI_GROUPS] : [...p.groups] }
}

/** The command's arguments: the ceiling and the groups kept (all kept = null). */
export function policyToArgs(p: { maxMode: PolicyMax; groups: string[] }): { maxMode: PolicyMax; groups: string[] | null } {
  const kept = AI_GROUPS.filter((g) => p.groups.includes(g))
  return { maxMode: p.maxMode, groups: kept.length === AI_GROUPS.length ? null : kept }
}
