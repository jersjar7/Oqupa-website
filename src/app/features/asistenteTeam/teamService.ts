// ASI-15 — Asistente · el equipo, the server half (AS-11, platform spec 06
// §22). Five runCommand commands, all in the company's own account
// (`inm_<inmId>`, target {kind: 'inmobiliaria', id: inmId}):
//
//   asistente.team         each seated asesor's asistente and this week's numbers
//   asistente.teamUsage    this month, per asesor, and the last 7 days
//   asistente.teamSwitch   {uid, on}       turn one off / on
//   asistente.teamPause    {paused}        pause / resume all
//   asistente.teamRemind   {uid, kind}     the ASI-14 emails; the server picks
//                                          the address from the uid
//
// The server never sends a buyer's name, number or words, nor an email
// address; this file keeps only the typed fields it knows.
import { getFunctions, httpsCallable } from 'firebase/functions'
import { newIdempotencyKey } from '@/app/features/activity/services/undoService'
import { COPY } from './teamWords'

/** `plan_ended` (ASI-19): she paid for la asistente and the plan stopped it — drawn «En pausa». */
export type MemberState = 'no_plan' | 'plan_ended' | 'not_set_up' | 'off' | 'team_paused' | 'whatsapp_off' | 'paused' | 'capped' | 'drafts' | 'on'
export const STATES: MemberState[] = ['no_plan', 'plan_ended', 'not_set_up', 'off', 'team_paused', 'whatsapp_off', 'paused', 'capped', 'drafts', 'on']
export type WhatsappState = 'connected' | 'pending' | 'disconnected' | 'not_connected'
export type CalendarState = 'connected' | 'needs_reconnect' | 'missing_permission' | 'not_connected'
export type RemindKind = 'setup' | 'disconnected'
export interface Range { from: string; to: string }
export type Weekly = Record<'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun', Range[]>

export interface WeekNumbers {
  conversations: number
  visits: number
  visitsByAsistente: number
  waiting: number
  handedOff: number
  visitsChanged: number
}

export interface Member {
  uid: string
  name: string
  photoKey: string | null
  you: boolean
  state: MemberState
  enabled: boolean
  canSwitch: boolean
  whatsapp: { state: WhatsappState; phone: string | null }
  calendar: { state: CalendarState }
  week: WeekNumbers | null
  hours: Weekly | null
  remind: { kind: RemindKind; sentToday: boolean } | null
}

export interface Team {
  name: string
  week: { from: string; to: string }
  paused: boolean
  /** ASI-19 (J52): the plan stopped every paid asistente of the team — «La asistente terminó», RENOVAR. */
  planEnded: boolean
  totals: { members: number; withAsistente: number; conversations: number; visits: number; visitsByAsistente: number; waiting: number }
  members: Member[]
  truncated: boolean
}

export interface UsageMember {
  uid: string
  name: string
  photoKey: string | null
  hasAsistente: boolean
  conversations: number | null
  visitsByAsistente: number | null
  handedOff: number | null
  messages: { count: number; cap: number } | null
}

export interface TeamUsage {
  month: { from: string; to: string }
  totals: { conversations: number; visitsByAsistente: number; handedOff: number; messages: number }
  members: UsageMember[]
  days: { date: string; visits: number }[]
  truncated: boolean
}

export type Out<T> = { ok: true; value: T } | { ok: false; code: string; message: string }

export const obj = (v: unknown): Record<string, unknown> | null => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null)
export const str = (v: unknown): string | null => (typeof v === 'string' && v ? v : null)
export const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0)
const DAY = /^\d{4}-\d{2}-\d{2}$/
const HHMM = /^\d{2}:\d{2}$/
const DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const

function weekly(v: unknown): Weekly | null {
  const o = obj(v)
  if (!o) return null
  const out = {} as Weekly
  for (const d of DAYS) {
    out[d] = Array.isArray(o[d])
      ? (o[d] as unknown[]).flatMap((r) => {
          const x = obj(r)
          return x && typeof x.from === 'string' && HHMM.test(x.from) && typeof x.to === 'string' && HHMM.test(x.to) ? [{ from: x.from, to: x.to }] : []
        })
      : []
  }
  return out
}

function weekNumbers(v: unknown): WeekNumbers | null {
  const o = obj(v)
  if (!o) return null
  return {
    conversations: num(o.conversations), visits: num(o.visits), visitsByAsistente: num(o.visitsByAsistente),
    waiting: num(o.waiting), handedOff: num(o.handedOff), visitsChanged: num(o.visitsChanged),
  }
}

function member(v: unknown): Member | null {
  const o = obj(v)
  if (!o || !str(o.uid)) return null
  const wa = obj(o.whatsapp) ?? {}
  const cal = obj(o.calendar) ?? {}
  const r = obj(o.remind)
  const waStates: WhatsappState[] = ['connected', 'pending', 'disconnected', 'not_connected']
  const calStates: CalendarState[] = ['connected', 'needs_reconnect', 'missing_permission', 'not_connected']
  return {
    uid: o.uid as string,
    name: str(o.name) ?? COPY.noName,
    photoKey: str(o.photoKey),
    you: o.you === true,
    state: STATES.includes(o.state as MemberState) ? (o.state as MemberState) : 'no_plan',
    enabled: o.enabled === true,
    canSwitch: o.canSwitch === true,
    whatsapp: { state: waStates.includes(wa.state as WhatsappState) ? (wa.state as WhatsappState) : 'not_connected', phone: str(wa.phone) },
    calendar: { state: calStates.includes(cal.state as CalendarState) ? (cal.state as CalendarState) : 'not_connected' },
    week: weekNumbers(o.week),
    hours: weekly(o.hours),
    remind: r && (r.kind === 'setup' || r.kind === 'disconnected') ? { kind: r.kind, sentToday: r.sentToday === true } : null,
  }
}

export function parseTeam(data: unknown): Team | null {
  const d = obj(data)
  const w = obj(d?.week)
  if (!d || d.status !== 'ok' || !w || !DAY.test(String(w.from)) || !DAY.test(String(w.to)) || !Array.isArray(d.members)) return null
  const t = obj(d.totals) ?? {}
  return {
    name: str(obj(d.inmobiliaria)?.name) ?? '',
    week: { from: w.from as string, to: w.to as string },
    paused: d.paused === true,
    planEnded: d.planEnded === true,
    totals: {
      members: num(t.members), withAsistente: num(t.withAsistente), conversations: num(t.conversations),
      visits: num(t.visits), visitsByAsistente: num(t.visitsByAsistente), waiting: num(t.waiting),
    },
    members: (d.members as unknown[]).map(member).filter((m): m is Member => m !== null),
    truncated: d.truncated === true,
  }
}

export function parseUsage(data: unknown): TeamUsage | null {
  const d = obj(data)
  const m = obj(d?.month)
  if (!d || d.status !== 'ok' || !m || !DAY.test(String(m.from)) || !Array.isArray(d.members) || !Array.isArray(d.days)) return null
  const t = obj(d.totals) ?? {}
  const n = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : null)
  return {
    month: { from: m.from as string, to: String(m.to) },
    totals: { conversations: num(t.conversations), visitsByAsistente: num(t.visitsByAsistente), handedOff: num(t.handedOff), messages: num(t.messages) },
    members: (d.members as unknown[]).flatMap((x) => {
      const o = obj(x)
      if (!o || !str(o.uid)) return []
      const msg = obj(o.messages)
      return [{
        uid: o.uid as string,
        name: str(o.name) ?? COPY.noName,
        photoKey: str(o.photoKey),
        hasAsistente: o.hasAsistente === true,
        conversations: n(o.conversations),
        visitsByAsistente: n(o.visitsByAsistente),
        handedOff: n(o.handedOff),
        messages: msg ? { count: num(msg.count), cap: num(msg.cap) || 950 } : null,
      }]
    }),
    days: (d.days as unknown[]).flatMap((x) => {
      const o = obj(x)
      return o && typeof o.date === 'string' && DAY.test(o.date) ? [{ date: o.date, visits: num(o.visits) }] : []
    }),
    truncated: d.truncated === true,
  }
}

/** One runCommand in the company's own account (IA-12's Canales reads through it too). */
export async function call(inmId: string, command: string, args: Record<string, unknown>, fallback: string): Promise<Out<Record<string, unknown>>> {
  let data: unknown
  try {
    const fn = httpsCallable<unknown, unknown>(getFunctions(undefined, 'southamerica-east1'), 'runCommand')
    ;({ data } = await fn({
      command,
      accountKey: `inm_${inmId}`,
      target: { kind: 'inmobiliaria', id: inmId },
      args,
      idempotencyKey: newIdempotencyKey(),
      client: { app: 'web' },
    }))
  } catch {
    return { ok: false, code: 'error', message: fallback }
  }
  const d = obj(data)
  if (d?.status === 'refused') {
    const r = obj(d.refusal)
    return { ok: false, code: str(r?.code) ?? 'error', message: str(r?.message) ?? fallback }
  }
  if (d?.status === 'ok') return { ok: true, value: d }
  return { ok: false, code: 'error', message: fallback }
}

/** Not hers to see (no longer an admin, another account, switched off): leave the page. */
export const isGone = (code: string): boolean => ['forbidden', 'wrong_account', 'not_available', 'invalid'].includes(code)

export async function readTeam(inmId: string): Promise<Out<Team>> {
  const out = await call(inmId, 'asistente.team', {}, COPY.loadError)
  if (!out.ok) return out
  const team = parseTeam(out.value)
  return team ? { ok: true, value: team } : { ok: false, code: 'error', message: COPY.loadError }
}

export async function readTeamUsage(inmId: string): Promise<Out<TeamUsage>> {
  const out = await call(inmId, 'asistente.teamUsage', {}, COPY.loadError)
  if (!out.ok) return out
  const usage = parseUsage(out.value)
  return usage ? { ok: true, value: usage } : { ok: false, code: 'error', message: COPY.loadError }
}

/** 'turned_off' | 'turned_on' | 'already'. */
export async function switchMember(inmId: string, uid: string, on: boolean): Promise<Out<string>> {
  const out = await call(inmId, 'asistente.teamSwitch', { uid, on }, COPY.changeFailed)
  return out.ok ? { ok: true, value: str(out.value.result) ?? 'already' } : out
}

/** 'paused' | 'resumed' | 'already'. */
export async function pauseAll(inmId: string, paused: boolean): Promise<Out<string>> {
  const out = await call(inmId, 'asistente.teamPause', { paused }, COPY.changeFailed)
  return out.ok ? { ok: true, value: str(out.value.result) ?? 'already' } : out
}

/** 'queued' | 'duplicate' | 'off' | 'no_address' | 'failed' | 'not_needed'. */
export async function remindMember(inmId: string, uid: string, kind: RemindKind): Promise<Out<string>> {
  const out = await call(inmId, 'asistente.teamRemind', { uid, kind }, COPY.remindFailed)
  return out.ok ? { ok: true, value: str(out.value.result) ?? 'failed' } : out
}
