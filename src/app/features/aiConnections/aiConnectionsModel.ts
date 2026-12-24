// IA-22 — what Ajustes → Conexiones de IA decides, as plain functions (no React): reading the server's list and
// grant answers, which action each state's row offers (the drawn board b-ia-states), the permission switches'
// limits (b-ia-switch), and the dates in the words the drawings use. The server decides everything; these only
// show its answers and never invent a state.

import {
  AI_CONNECTION_STATES, isAiConnectionState, providerName, type AiConnectionState, type AiProvider,
} from '@/app/features/aiHelp/aiConnectionWords'
import { AI_CONSENT_PATH, GROUP_ROWS } from '@/app/features/aiConsent/consentWords'
import {
  MODE_ORDER, type Grant, type GrantMode, type Mode, type ModesInfo, type Resource,
} from '@/app/features/aiConsent/consentModel'
import { CHAT_DRAFT_NOTE, PROPS, ROLE_LINE } from './aiConnectionsWords'

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
const str = (v: unknown): string | null => (typeof v === 'string' && v ? v : null)
const ms = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null)
const ID = /^[A-Za-z0-9_-]{1,128}$/

export interface ConnectionRow {
  /** null for a consent that was never finished or was refused (no connection yet). */
  connectionId: string | null
  provider: AiProvider
  providerName: string
  status: AiConnectionState
  label: string
  line: string
  statusReason: string | null
  statusUrl: string | null
  account: 'personal' | 'company'
  inmId: string | null
  pausedBy: 'admin' | 'person' | null
  createdAtMs: number | null
  lastUsedAtMs: number | null
  expiresAtMs: number | null
  statusAtMs: number | null
  finishByMs: number | null
  /** FIX-IA22: her own unfinished consent request, which Continuar / Autorizar otra vez reopens; null when there is none. */
  requestId: string | null
}

const REQUEST_ID = /^[A-Za-z0-9_-]{20,100}$/

/** Where Continuar / Autorizar otra vez goes: the consent page of her own request, or null (then the steps open). */
export function consentLinkOf(row: Pick<ConnectionRow, 'requestId'>): string | null {
  return row.requestId ? `${AI_CONSENT_PATH}?req=${row.requestId}` : null
}

function providerOf(v: unknown): AiProvider {
  return v === 'claude' || v === 'chatgpt' ? v : 'other'
}

/** The server's `aiConnection.list`, read carefully: a row it does not understand is dropped, never guessed. */
export function parseConnections(data: unknown): ConnectionRow[] {
  const raw = isObj(data) && Array.isArray(data.connections) ? data.connections : []
  const rows: ConnectionRow[] = []
  for (const r of raw) {
    if (!isObj(r) || !isAiConnectionState(r.status)) continue
    const id = r.connectionId === null ? null : str(r.connectionId)
    if (id !== null && !ID.test(id)) continue
    if (id === null && r.status !== 'requested' && r.status !== 'denied') continue
    const provider = providerOf(r.provider)
    const words = AI_CONNECTION_STATES[r.status]
    rows.push({
      connectionId: id,
      provider,
      providerName: providerName(provider),
      status: r.status,
      label: words.label,
      line: words.line,
      statusReason: str(r.statusReason),
      statusUrl: safeStatusUrl(r.statusUrl),
      account: r.account === 'company' ? 'company' : 'personal',
      inmId: str(r.inmId),
      pausedBy: r.pausedBy === 'admin' ? 'admin' : r.pausedBy === 'person' ? 'person' : null,
      createdAtMs: ms(r.createdAtMs),
      lastUsedAtMs: ms(r.lastUsedAtMs),
      expiresAtMs: ms(r.expiresAtMs),
      statusAtMs: ms(r.statusAtMs),
      finishByMs: ms(r.finishByMs),
      requestId: typeof r.requestId === 'string' && REQUEST_ID.test(r.requestId) ? r.requestId : null,
    })
  }
  return rows
}

/** The provider's status page, only as a plain https address (it is shown as a link). */
export function safeStatusUrl(v: unknown): string | null {
  if (typeof v !== 'string') return null
  try {
    const u = new URL(v)
    return u.protocol === 'https:' ? u.toString() : null
  } catch {
    return null
  }
}

// ---- the board of states ----

export type Tone = 'good' | 'warn' | 'neutral' | 'bad'

/** Amarillo: tú lo arreglas. Gris: nada pasa hasta que actúes. Rojo: lo decidió Oqupa. Verde: activa. */
export function toneOf(status: AiConnectionState): Tone {
  switch (status) {
    case 'active': return 'good'
    case 'paused': case 'provider_unavailable': case 'reauth_needed': case 'role_changed': return 'warn'
    case 'denied': case 'suspended': return 'bad'
    default: return 'neutral'
  }
}

export type RowAction = 'view' | 'resume' | 'reauth' | 'howToAdd' | 'status' | 'support' | 'none'

/**
 * The one action a row offers (b-ia-states). Solicitada and Vencida / Volver a autorizar reopen her own consent
 * page when the server handed her its request (`consentLinkOf`); with none, the «Agregar una conexión» steps open. Revocada's drawn «Quitar de la lista»
 * has no server command, so it offers nothing.
 */
export function rowAction(row: Pick<ConnectionRow, 'status' | 'pausedBy' | 'statusUrl'>): RowAction {
  switch (row.status) {
    case 'active': case 'role_changed': return 'view'
    case 'paused': return row.pausedBy === 'admin' ? 'view' : 'resume'
    case 'expired': case 'reauth_needed': case 'requested': return 'reauth'
    case 'denied': return 'howToAdd'
    case 'provider_unavailable': return row.statusUrl ? 'status' : 'view'
    case 'suspended': return 'support'
    default: return 'none'
  }
}

/** The buttons on a connection's own page, in drawn order: the main one, then Desconectar. */
export interface DetailActions { main: 'pause' | 'resume' | 'reauth' | null; disconnect: boolean }

export function detailActions(row: Pick<ConnectionRow, 'status' | 'pausedBy'>): DetailActions {
  switch (row.status) {
    // A pause by the administradora stays hers even while the provider is flagged down (the row then reads «no disponible»).
    case 'provider_unavailable': return { main: row.pausedBy === 'admin' ? null : 'pause', disconnect: true }
    case 'active': return { main: 'pause', disconnect: true }
    case 'paused': return { main: row.pausedBy === 'admin' ? null : 'resume', disconnect: true }
    case 'expired': case 'reauth_needed': return { main: 'reauth', disconnect: true }
    case 'suspended': return { main: null, disconnect: true }
    // Cambió tu rol already ended; the drawn Desconectar takes it off her list (the server accepts it, FIX-IA22).
    case 'role_changed': return { main: null, disconnect: true }
    default: return { main: null, disconnect: false }
  }
}

/** Can she still change what it may do? Only a live connection takes a new grant. */
export function canEditGrant(status: AiConnectionState): boolean {
  return status === 'active' || status === 'paused' || status === 'reauth_needed'
}

// ---- the grant ----

export interface GrantRead {
  grant: Grant
  effective: Record<string, GrantMode>
  policy: { maxMode: 'off' | Mode; groups: string[] | null } | null
  needsReconsent: boolean
  grantVersion: number
}

const MODES: GrantMode[] = ['none', 'ver', 'preparar', 'ejecutar']
const asMode = (v: unknown): GrantMode => (MODES.includes(v as GrantMode) ? (v as GrantMode) : 'none')

export function parseGrantRead(data: unknown): GrantRead | null {
  if (!isObj(data) || !isObj(data.grant)) return null
  const g = data.grant
  const groupsRaw = isObj(g.groups) ? g.groups : {}
  const groups: Record<string, GrantMode> = {}
  for (const row of GROUP_ROWS) groups[row.group] = asMode(groupsRaw[row.group])
  const r = isObj(g.resources) ? g.resources : {}
  const ids = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && ID.test(x)) : [])
  const scope = r.scope === 'listings' || r.scope === 'groups' ? r.scope : 'all'
  const effRaw = isObj(data.effective) ? data.effective : {}
  const effective: Record<string, GrantMode> = {}
  for (const row of GROUP_ROWS) effective[row.group] = asMode(effRaw[row.group])
  const p = isObj(data.policy) ? data.policy : null
  const maxMode = p && (p.maxMode === 'off' || p.maxMode === 'ver' || p.maxMode === 'preparar' || p.maxMode === 'ejecutar') ? p.maxMode : null
  const version = typeof data.grantVersion === 'number' && Number.isInteger(data.grantVersion) && data.grantVersion >= 1 ? data.grantVersion : 1
  return {
    grant: { groups, resources: { scope, listingIds: ids(r.listingIds), groupIds: ids(r.groupIds) } },
    effective,
    policy: maxMode ? { maxMode, groups: Array.isArray(p!.groups) ? (p!.groups as unknown[]).filter((x): x is string => typeof x === 'string') : null } : null,
    needsReconsent: data.needsReconsent === true,
    grantVersion: version,
  }
}

/** The modes each group has (a dash marks one it does not have), as the server offers them (consent-options.js). */
export const OFFERED: Record<string, Mode[]> = {
  explorar: ['ver', 'ejecutar'],
  publicaciones: ['ver', 'preparar', 'ejecutar'],
  negocio: ['ver', 'preparar', 'ejecutar'],
  analitica: ['ver', 'preparar'],
  contactos: ['ver', 'preparar', 'ejecutar'],
}
const PERSONAL_GROUPS = ['explorar', 'publicaciones', 'analitica', 'contactos']
const RANK: Record<string, number> = { off: 0, none: 0, ver: 1, preparar: 2, ejecutar: 3 }

export const groupsFor = (company: boolean): string[] => (company ? GROUP_ROWS.map((r) => r.group) : PERSONAL_GROUPS)

/** The groups to draw for an account: the server's own list of what that account has, in the drawn order. */
export function rowsFor(company: boolean) {
  const has = groupsFor(company)
  return GROUP_ROWS.filter((r) => has.includes(r.group))
}

/**
 * What the group's switches may do for this connection: every mode the group has, and those the
 * inmobiliaria's policy lets through (the cap, and the groups it removes). A personal connection has no policy.
 */
export function modesInfo(group: string, policy: GrantRead['policy']): ModesInfo {
  const offered = OFFERED[group] ?? []
  if (!policy) return { offered, allowed: [...offered] }
  if (policy.groups && !policy.groups.includes(group)) return { offered, allowed: [] }
  return { offered, allowed: offered.filter((m) => RANK[m]! <= RANK[policy.maxMode]!) }
}

/** What she asked for, as a list of modes per group, in the order the drawing shows the switches. */
export function litOf(groupMode: GrantMode, offered: Mode[]): Mode[] {
  return MODE_ORDER.filter((m) => offered.includes(m) && RANK[m]! <= RANK[groupMode]! && groupMode !== 'none')
}

/** A grant is wider when any group rises or the properties reach more than before: then the AI must be accepted again. */
export function modesWiden(next: Record<string, GrantMode>, had: Record<string, GrantMode>): boolean {
  return Object.keys(next).some((g) => RANK[next[g] ?? 'none']! > RANK[had[g] ?? 'none']!)
}

/** The groups a connection holds (not 'none'), and those it does not (the «No tiene permiso para:» line). */
export function splitGroups(company: boolean, groups: Record<string, GrantMode>) {
  const rows = rowsFor(company)
  return {
    held: rows.filter((r) => (groups[r.group] ?? 'none') !== 'none'),
    notHeld: rows.filter((r) => (groups[r.group] ?? 'none') === 'none'),
  }
}

export function resourceOfGrant(r: Grant['resources']): Resource {
  if (r.scope === 'listings') return { kind: 'listings', ids: r.listingIds }
  if (r.scope === 'groups') return { kind: 'groups', ids: r.groupIds }
  return { kind: 'all' }
}

// ---- who she is for this connection ----

export interface AccountFacts {
  /** Her inmobiliaria now, when she has one. */
  member: { inmId: string; inmName: string; role: 'admin' | 'asesor' } | null
  /** She works on her own (no inmobiliaria): «Asesor independiente». */
  independent?: boolean
}

/** «Sol del Norte · Administrador» for a company connection, «Cuenta personal» for her own. */
export function accountName(row: Pick<ConnectionRow, 'account' | 'inmId' | 'statusReason'>, facts: AccountFacts): string {
  if (row.account !== 'company') return ROLE_LINE.personal
  if (facts.member && facts.member.inmId === row.inmId) return facts.member.inmName
  const fromReason = /(?:Saliste de|Ya no eres parte de|Tu rol en|Volviste a)\s+(.+?)(?: cambió)?[.]?$/.exec(row.statusReason ?? '')
  return fromReason?.[1]?.trim() || 'Inmobiliaria'
}

export function roleLine(row: Pick<ConnectionRow, 'account' | 'inmId' | 'status'>, facts: AccountFacts): string {
  if (row.account !== 'company') return ROLE_LINE.personal
  if (facts.member && facts.member.inmId === row.inmId && row.status !== 'role_changed') return facts.member.role === 'admin' ? ROLE_LINE.admin : ROLE_LINE.asesor
  // She is not in that inmobiliaria now: say what she is, or nothing (never «Cuenta personal» for a company connection).
  return facts.independent ? ROLE_LINE.independent : ''
}

/** The subtitle under a row's name: «Sol del Norte · Administrador», «Cuenta personal». */
export function rowAccountLine(row: ConnectionRow, facts: AccountFacts): string {
  if (row.account !== 'company') return ROLE_LINE.personal
  const name = accountName(row, facts)
  const present = facts.member && facts.member.inmId === row.inmId && row.status !== 'role_changed'
  return present ? `${name} · ${roleLine(row, facts)}` : name
}

/** The words for «Propiedades»: what the connection reaches, by its choice and her place. */
export function propertiesText(
  row: Pick<ConnectionRow, 'account' | 'inmId' | 'status'>, grant: Grant | null, facts: AccountFacts,
): string {
  if (row.status === 'role_changed') return 'Ninguna de la inmobiliaria'
  if (!grant) return ''
  const onlyExplore = Object.entries(grant.groups).every(([g, m]) => g === 'explorar' || m === 'none')
  if (onlyExplore) return PROPS.savedOnly
  const r = grant.resources
  if (r.scope === 'listings') return PROPS.chosen(r.listingIds.length)
  if (r.scope === 'groups') return PROPS.groups(r.groupIds.length)
  if (row.account !== 'company') return PROPS.allPersonal
  return facts.member && facts.member.inmId === row.inmId && facts.member.role === 'admin' ? PROPS.allCompany : PROPS.allPortfolio
}

// ---- dates (Lima) ----

const TZ = 'America/Lima'
const day = (ms_: number) => new Date(ms_).toLocaleDateString('es-PE', { day: 'numeric', month: 'long', timeZone: TZ })

/** «2 de diciembre». */
export const longDay = (ms_: number | null): string => (ms_ === null ? '—' : day(ms_))

/** «3 dic» as the activity card shows it. */
export function shortDay(ms_: number): string {
  return new Date(ms_).toLocaleDateString('es-PE', { day: 'numeric', month: 'short', timeZone: TZ }).replace('.', '').replace(' de ', ' ')
}

const ymd = (ms_: number) => new Date(ms_).toLocaleDateString('en-CA', { timeZone: TZ })

/** «Hoy 9:18», «Ayer 9:18», or «3 dic». */
export function whenWords(ms_: number | null, nowMs: number): string {
  if (ms_ === null) return '—'
  const time = new Date(ms_).toLocaleTimeString('es-PE', { hour: 'numeric', minute: '2-digit', hour12: false, timeZone: TZ })
  if (ymd(ms_) === ymd(nowMs)) return `Hoy ${time}`
  if (ymd(ms_) === ymd(nowMs - 86400000)) return `Ayer ${time}`
  return shortDay(ms_)
}

/** «10:30» — when a request that was not finished stops being valid. */
export const clockTime = (ms_: number): string => new Date(ms_).toLocaleTimeString('es-PE', { hour: 'numeric', minute: '2-digit', hour12: false, timeZone: TZ })

// ---- one row's own words ----

/** The line under a row's name on the list: what happened last, in the drawing's words. */
export function rowLine(row: ConnectionRow, nowMs: number): string {
  switch (row.status) {
    case 'paused':
      return row.statusAtMs === null ? row.line : `${row.pausedBy === 'admin' ? 'Pausada por la administradora' : 'Pausada por ti'} el ${longDay(row.statusAtMs)}`
    case 'reauth_needed': return 'Necesita tu permiso otra vez'
    case 'requested': return row.finishByMs ? `${row.providerName} pidió conectarse. Termina antes de las ${clockTime(row.finishByMs)}.` : row.line
    case 'active': return row.lastUsedAtMs === null ? 'Todavía no hizo nada.' : `Última vez: ${whenWords(row.lastUsedAtMs, nowMs)}`
    case 'expired': return row.expiresAtMs === null ? row.line : `La conexión terminó el ${longDay(row.expiresAtMs)}`
    default: return row.statusReason ?? row.line
  }
}

/** Her place now, from the account context (a person has at most one inmobiliaria). */
export function factsOf(ctx: { kind: string; inmId?: string; inmName?: string; role?: 'admin' | 'asesor' } | null | 'unknown'): AccountFacts {
  if (ctx && ctx !== 'unknown' && ctx.kind === 'member' && ctx.inmId && ctx.inmName && ctx.role) {
    return { member: { inmId: ctx.inmId, inmName: ctx.inmName, role: ctx.role } }
  }
  return { member: null, independent: !!ctx && ctx !== 'unknown' && ctx.kind === 'independent' }
}

/** ADR-111: the one line shown once «Mensajes y visitas» can prepare drafts. */
export function groupNote(group: string, chosen: GrantMode): string | null {
  return group === 'contactos' && (chosen === 'preparar' || chosen === 'ejecutar') ? CHAT_DRAFT_NOTE : null
}
