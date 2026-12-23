// ACC-05 on the website — joining an inmobiliaria and its team, through the
// command gateway (runCommand). The server decides everything; these only
// carry the answers to the screens.
//
//   The admin's (account inm_<id>, target the inmobiliaria):
//     membership.team, .invite, .cancelInvite, .decide, .changeRole,
//     .remove, .setDefault
//   The person's own (account = her uid, target herself):
//     membership.invitation, .accept, .request, .withdraw, .mine
//
// Every refusal comes back as {ok: false, code, reason, message}: the message
// is Spanish and safe to show as it is. A thrown error or a timeout is
// `thrown: true` and is retried with the SAME idempotency key.
import { getFunctions, httpsCallable } from 'firebase/functions'
import { newIdempotencyKey } from '@/app/features/activity/services/undoService'

export { newIdempotencyKey }

const REGION = 'southamerica-east1'
export const FAILED = 'No pudimos completar esto. Vuelve a intentarlo.'

export type Role = 'asesor' | 'admin'
export type Answer = 'yes' | 'later' | 'no'

export interface Places {
  plan: 'negocio' | 'gratis' | 'paused'
  seats: number
  used: number
  held: number
  free: number
}

export interface TeamMember {
  uid: string
  name: string
  photoKey: string | null
  role: Role
  attends: boolean
  titular: boolean
  defaultAssignee: boolean
  /** When she became a member (ms); null when unknown. */
  since?: number | null
}

export interface TeamInvitation {
  inviteId: string
  maskedPhone: string
  role: Role
  attends: boolean
  expiresAt: number | null
  invitedBy: string
}

export interface TeamRequest {
  uid: string
  name: string
  photoKey: string | null
  requestedAt: number | null
  expiresAt: number | null
  laterBy: string | null
}

export interface Team {
  name: string
  me: { uid: string; titular: boolean }
  places: Places
  canInvite: boolean
  canInviteNonAttendingAdmin: boolean
  members: TeamMember[]
  invitations: TeamInvitation[]
  requests: TeamRequest[]
}

export interface Refusal {
  ok: false
  thrown: boolean
  code: string
  reason: string | null
  message: string
  extra: Record<string, unknown>
}

export type Result<T> = ({ ok: true } & T) | Refusal

const text = (v: unknown): string => (typeof v === 'string' ? v : '')
const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null)
const bool = (v: unknown): boolean => v === true

/** One gateway command; every answer (refusals included) as a Result. Also NEG-20's Propiedades. */
export async function call(envelope: Record<string, unknown>): Promise<Result<{ data: Record<string, unknown> }>> {
  const fn = httpsCallable<unknown, Record<string, unknown> | null>(getFunctions(undefined, REGION), 'runCommand')
  let data: Record<string, unknown> | null | undefined
  try {
    ;({ data } = await fn({ ...envelope, client: { app: 'web' } }))
  } catch {
    return { ok: false, thrown: true, code: 'error', reason: null, message: FAILED, extra: {} }
  }
  // LST-05: a bulk action that went through for some listings answers 'partial',
  // with each listing's result.
  if (data?.status === 'ok' || data?.status === 'applied' || data?.status === 'partial') return { ok: true, data }
  if (data?.status === 'refused') {
    const r = (data.refusal ?? {}) as Record<string, unknown>
    const { status: _s, refusal: _r, ...extra } = data
    return {
      ok: false,
      thrown: false,
      code: text(r.code) || 'invalid',
      reason: text(r.reason) || null,
      message: text(r.message) || FAILED,
      extra,
    }
  }
  return { ok: false, thrown: true, code: 'error', reason: null, message: FAILED, extra: {} }
}

const adminEnvelope = (inmId: string, command: string, args: Record<string, unknown>, idempotencyKey: string) => ({
  command,
  accountKey: `inm_${inmId}`,
  target: { kind: 'inmobiliaria', id: inmId },
  args,
  idempotencyKey,
})

const ownEnvelope = (uid: string, command: string, args: Record<string, unknown>, idempotencyKey: string) => ({
  command,
  accountKey: uid,
  target: { kind: 'user', id: uid },
  args,
  idempotencyKey,
})

function placesFrom(raw: unknown): Places {
  const p = (raw ?? {}) as Record<string, unknown>
  const plan = p.plan === 'negocio' || p.plan === 'paused' ? p.plan : 'gratis'
  return { plan, seats: num(p.seats) ?? 0, used: num(p.used) ?? 0, held: num(p.held) ?? 0, free: num(p.free) ?? 0 }
}

const role = (v: unknown): Role => (v === 'admin' ? 'admin' : 'asesor')

export async function readTeam(inmId: string): Promise<Result<{ team: Team }>> {
  const out = await call(adminEnvelope(inmId, 'membership.team', {}, newIdempotencyKey()))
  if (!out.ok) return out
  const d = out.data
  const inm = (d.inmobiliaria ?? {}) as Record<string, unknown>
  const me = (d.me ?? {}) as Record<string, unknown>
  const list = (v: unknown) => (Array.isArray(v) ? (v as Record<string, unknown>[]) : [])
  return {
    ok: true,
    team: {
      name: text(inm.name),
      me: { uid: text(me.uid), titular: bool(me.titular) },
      places: placesFrom(d.places),
      canInvite: bool(d.canInvite),
      canInviteNonAttendingAdmin: bool(d.canInviteNonAttendingAdmin),
      members: list(d.members).map((m) => ({
        uid: text(m.uid),
        name: text(m.name) || 'Sin nombre',
        photoKey: text(m.photoKey) || null,
        role: role(m.role),
        attends: bool(m.attends),
        titular: bool(m.titular),
        defaultAssignee: bool(m.defaultAssignee),
        since: num(m.since),
      })),
      invitations: list(d.invitations).map((i) => ({
        inviteId: text(i.inviteId),
        maskedPhone: text(i.maskedPhone),
        role: role(i.role),
        attends: bool(i.attends),
        expiresAt: num(i.expiresAt),
        invitedBy: text(i.invitedBy),
      })),
      requests: list(d.requests).map((r) => ({
        uid: text(r.uid),
        name: text(r.name) || 'Sin nombre',
        photoKey: text(r.photoKey) || null,
        requestedAt: num(r.requestedAt),
        expiresAt: num(r.expiresAt),
        laterBy: text(r.laterBy) || null,
      })),
    },
  }
}

export interface InviteLink {
  inviteId: string
  link: string
  whatsappUrl: string
  maskedPhone: string
  expiresAt: number | null
  places: Places
}

export async function invite(inmId: string, args: { phone: string; role: Role; attends: boolean }, key: string): Promise<Result<{ invite: InviteLink }>> {
  const out = await call(adminEnvelope(inmId, 'membership.invite', args, key))
  if (!out.ok) return out
  const d = out.data
  return {
    ok: true,
    invite: {
      inviteId: text(d.inviteId),
      link: text(d.link),
      whatsappUrl: text(d.whatsappUrl),
      maskedPhone: text(d.maskedPhone),
      expiresAt: num(d.expiresAt),
      places: placesFrom(d.places),
    },
  }
}

export async function cancelInvite(inmId: string, inviteId: string, key: string): Promise<Result<object>> {
  const out = await call(adminEnvelope(inmId, 'membership.cancelInvite', { inviteId }, key))
  return out.ok ? { ok: true } : out
}

export async function decide(inmId: string, uid: string, answer: Answer, key: string): Promise<Result<object>> {
  const out = await call(adminEnvelope(inmId, 'membership.decide', { uid, answer }, key))
  return out.ok ? { ok: true } : out
}

export async function changeRole(inmId: string, args: { uid: string; role: Role; attends: boolean }, key: string): Promise<Result<object>> {
  const out = await call(adminEnvelope(inmId, 'membership.changeRole', args, key))
  return out.ok ? { ok: true } : out
}

export async function removeMember(inmId: string, args: { uid: string; assignTo: string | null }, key: string): Promise<Result<{ moved: number }>> {
  const out = await call(adminEnvelope(inmId, 'membership.remove', args.assignTo ? args : { uid: args.uid }, key))
  return out.ok ? { ok: true, moved: num(out.data.moved) ?? 0 } : out
}

/**
 * SALIR (ACC-13): she leaves on her own, in her company account. Everything
 * she answered goes to the default asesor; her access ends at once. The
 * titular (and the only admin while others remain) is refused with the
 * server's own words.
 */
export async function leaveInmobiliaria(inmId: string, key: string): Promise<Result<{ moved: number; assignedTo: string | null }>> {
  const out = await call(adminEnvelope(inmId, 'membership.leave', {}, key))
  return out.ok ? { ok: true, moved: num(out.data.moved) ?? 0, assignedTo: text(out.data.assignedTo) || null } : out
}

export interface ListedMember {
  name: string
  role: Role
  attends: boolean
  titular: boolean
  defaultAssignee: boolean
}

/** The team as any member reads it (ACC-01's membership.list): names and roles only. */
export async function readTeamList(inmId: string): Promise<Result<{ members: ListedMember[]; plan: Places['plan'] | null }>> {
  const out = await call({
    command: 'membership.list',
    accountKey: `inm_${inmId}`,
    target: { kind: 'inmobiliaria', id: inmId },
    args: {},
    idempotencyKey: newIdempotencyKey(),
  })
  if (!out.ok) return out
  const list = Array.isArray(out.data.members) ? (out.data.members as Record<string, unknown>[]) : []
  // NEG-32: the plan by name (a server that does not say, or says something else, is «unknown»: nothing is shown).
  const planName = (out.data.inmobiliaria as { plan?: unknown } | undefined)?.plan
  return {
    ok: true,
    plan: planName === 'negocio' || planName === 'gratis' || planName === 'paused' ? planName : null,
    members: list.map((m) => ({
      name: text(m.name) || 'Sin nombre',
      role: role(m.role),
      attends: bool(m.attends),
      titular: bool(m.titular),
      defaultAssignee: bool(m.defaultAssignee),
    })),
  }
}

export async function setDefault(inmId: string, uid: string, key: string): Promise<Result<object>> {
  const out = await call(adminEnvelope(inmId, 'membership.setDefault', { uid }, key))
  return out.ok ? { ok: true } : out
}

export type Viewer = 'ok' | 'phone_required' | 'wrong_phone' | 'member_here' | 'member_elsewhere' | 'not_joinable' | 'plan_paused'

export interface Invitation {
  inmName: string
  invitedBy: string | null
  role: Role
  attends: boolean
  maskedPhone: string
  expiresAt: number | null
  state: 'open' | 'used' | 'cancelled' | 'expired'
  viewer: Viewer
  memberOf: string | null
  /** The inmobiliaria's logo (R2 key), when it has one. */
  logoKey?: string | null
  /** NEG-15: everything that moves with the yes (ADR-086 #5); only while the server's membershipApp is on. */
  moves?: InvitationMoves | null
}

export interface InvitationMoves {
  listings: number
  boosts: number
  ownersChose: number
  /** The other inmobiliaria her open request goes to, which accepting cancels. */
  requestTo: string | null
}

const count = (v: unknown): number => (typeof v === 'number' && Number.isInteger(v) && v > 0 ? v : 0)

function movesFrom(raw: unknown): InvitationMoves | null {
  if (!raw || typeof raw !== 'object') return null
  const m = raw as Record<string, unknown>
  // Without a real count the page says it in general rather than «nothing moves».
  if (typeof m.listings !== 'number') return null
  return { listings: count(m.listings), boosts: count(m.boosts), ownersChose: count(m.ownersChose), requestTo: text(m.requestTo) || null }
}

const VIEWERS: Viewer[] = ['ok', 'phone_required', 'wrong_phone', 'member_here', 'member_elsewhere', 'not_joinable', 'plan_paused']

export async function readInvitation(uid: string, token: string): Promise<Result<{ invitation: Invitation }>> {
  const out = await call(ownEnvelope(uid, 'membership.invitation', { token }, newIdempotencyKey()))
  if (!out.ok) return out
  const i = (out.data.invitation ?? {}) as Record<string, unknown>
  const state = i.state === 'used' || i.state === 'cancelled' || i.state === 'expired' ? i.state : 'open'
  const viewer = VIEWERS.includes(i.viewer as Viewer) ? (i.viewer as Viewer) : 'ok'
  return {
    ok: true,
    invitation: {
      inmName: text(i.inmName),
      invitedBy: text(i.invitedBy) || null,
      role: role(i.role),
      attends: bool(i.attends),
      maskedPhone: text(i.maskedPhone),
      expiresAt: num(i.expiresAt),
      state,
      viewer,
      memberOf: text(i.memberOf) || null,
      logoKey: text(i.logoKey) || null,
      moves: movesFrom(i.moves),
    },
  }
}

export async function acceptInvitation(uid: string, token: string, key: string): Promise<Result<{ name: string; role: Role }>> {
  const out = await call(ownEnvelope(uid, 'membership.accept', { token }, key))
  return out.ok ? { ok: true, name: text(out.data.name), role: role(out.data.role) } : out
}

export async function requestToJoin(uid: string, ruc: string, key: string): Promise<Result<{ inmName: string; expiresAt: number | null }>> {
  const out = await call(ownEnvelope(uid, 'membership.request', { ruc }, key))
  return out.ok ? { ok: true, inmName: text(out.data.inmName), expiresAt: num(out.data.expiresAt) } : out
}

export async function withdrawRequest(uid: string, key: string): Promise<Result<object>> {
  const out = await call(ownEnvelope(uid, 'membership.withdraw', {}, key))
  return out.ok ? { ok: true } : out
}

export interface Mine {
  member: { inmId: string; name: string; admin: boolean; attends: boolean; titular: boolean } | null
  /**
   * `noPlace` (PRO-00, only while the server's `cedePlace` is on): the Gratis
   * inmobiliaria he asked has no free place for him yet. False otherwise.
   */
  request: { inmName: string; expiresAt: number | null; noPlace: boolean } | null
  /** PRO-00 (`cedePlace` on): his last request closed on its day; null otherwise. */
  closed: { inmName: string; closedAt: number } | null
}

export async function readMine(uid: string): Promise<Result<{ mine: Mine }>> {
  const out = await call(ownEnvelope(uid, 'membership.mine', {}, newIdempotencyKey()))
  if (!out.ok) return out
  const m = out.data.member as Record<string, unknown> | null | undefined
  const r = out.data.request as Record<string, unknown> | null | undefined
  const c = out.data.closed as Record<string, unknown> | null | undefined
  const closedAt = c ? num(c.closedAt) : null
  return {
    ok: true,
    mine: {
      member: m ? {
        inmId: text(m.inmId), name: text(m.name), admin: bool(m.admin), attends: bool(m.attends), titular: bool(m.titular),
      } : null,
      request: r ? { inmName: text(r.inmName), expiresAt: num(r.expiresAt), noPlace: bool(r.noPlace) } : null,
      closed: c && closedAt !== null ? { inmName: text(c.inmName), closedAt } : null,
    },
  }
}

const LIMA = 'America/Lima'

/** "18 de diciembre" (Lima's day). */
export function dayMonth(ms: number | null): string {
  if (ms === null) return ''
  return new Intl.DateTimeFormat('es-PE', { day: 'numeric', month: 'long', timeZone: LIMA }).format(new Date(ms))
}

/** "Tu plan tiene 7 lugares: 5 en uso, 1 guardado para una invitación, 1 libre" (03 §2.2). */
export function placesLine(p: Places): string {
  const lugares = (n: number) => `${n} ${n === 1 ? 'lugar' : 'lugares'}`
  const parts = [`${p.used} en uso`]
  if (p.held > 0) parts.push(`${p.held} ${p.held === 1 ? 'guardado para una invitación' : 'guardados para invitaciones'}`)
  parts.push(`${p.free} ${p.free === 1 ? 'libre' : 'libres'}`)
  return `Tu plan tiene ${lugares(p.seats)}: ${parts.join(', ')}`
}

/** "Administradora · atiende" style role line (03 §2.2 "Roles shown"). */
export function roleLine(m: { role: Role; attends: boolean }, byDefault = false): string {
  const attends = byDefault ? 'atiende por defecto' : 'atiende'
  if (m.role === 'asesor') return byDefault ? `Asesor · ${attends}` : 'Asesor'
  return m.attends ? `Administrador · ${attends}` : 'Administrador · no atiende'
}

/**
 * PRO-00 (switch `cedePlace`): the admin who holds a Gratis inmobiliaria's one
 * place gives it to someone whose request is open; she stays administrator
 * and nothing is charged. «CEDERLE MI LUGAR» on «Sumar a un asesor» (F24).
 */
export async function cedePlaceTo(inmId: string, uid: string, key: string): Promise<Result<object>> {
  const out = await call(adminEnvelope(inmId, 'membership.cede', { uid }, key))
  return out.ok ? { ok: true } : out
}
