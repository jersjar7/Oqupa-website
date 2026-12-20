// NEG-17 — the words and small sums of Equipo on the website (concept w-team,
// w-x-membermenu, w-invite, w-agentremove; spec 03 §2.2, §2.4, §2.6).
//
// Gender: Oqupa does not record a person's gender, so every role reads in the
// masculine generic («Asesor», «Administrador · atiende»), as the rest of the
// website already does (NEG-13's «Asesor independiente»). The concept writes
// «Asesora» / «Administradora» for women; that needs a recorded gender first.
import type { Places, Role, Team, TeamMember, TeamRequest } from '../services/membershipService'

/** Invitations and requests last 7 days from the moment they are made (03 §2.1). */
export const INVITE_DAYS_MS = 7 * 24 * 60 * 60 * 1000

export const firstName = (name: string) => name.trim().split(/\s+/)[0] || name

/** "Asesor", "Administrador · atiende", "Administrador · no atiende" (03 §2.2 "Roles shown"). */
export function roleBadge(m: { role: Role; attends: boolean }): string {
  if (m.role === 'asesor') return 'Asesor'
  return m.attends ? 'Administrador · atiende' : 'Administrador · no atiende'
}

/** "5 personas · 1 invitación pendiente". */
export function teamSubtitle(team: Pick<Team, 'members' | 'invitations'>): string {
  const n = team.members.length
  const parts = [`${n} ${n === 1 ? 'persona' : 'personas'}`]
  const i = team.invitations.length
  if (i > 0) parts.push(`${i} ${i === 1 ? 'invitación pendiente' : 'invitaciones pendientes'}`)
  return parts.join(' · ')
}

/** "hace 1 hora", "hace 3 días", "hace un momento". */
export function ago(ms: number | null, now: number): string {
  if (ms === null) return ''
  const s = Math.max(0, Math.floor((now - ms) / 1000))
  const min = Math.floor(s / 60)
  const h = Math.floor(min / 60)
  const d = Math.floor(h / 24)
  if (min < 1) return 'hace un momento'
  if (h < 1) return `hace ${min} ${min === 1 ? 'minuto' : 'minutos'}`
  if (d < 1) return `hace ${h} ${h === 1 ? 'hora' : 'horas'}`
  return `hace ${d} ${d === 1 ? 'día' : 'días'}`
}

/** An invitation is made 7 days before it expires (the server sets both). */
export const invitationCreatedAt = (expiresAt: number | null): number | null =>
  expiresAt === null ? null : expiresAt - INVITE_DAYS_MS

/** "vence en 6 días", "vence en 5 horas", "vence hoy" (A-I113, the app's own words). */
export function endsIn(at: number, now: number): string {
  const min = Math.floor((at - now) / 60000)
  if (min < 60) return 'vence hoy'
  const h = Math.floor(min / 60)
  if (h < 24) return `vence en ${h} ${h === 1 ? 'hora' : 'horas'}`
  const d = Math.floor(h / 24)
  return `vence en ${d} ${d === 1 ? 'día' : 'días'}`
}

/** "Enviada hace 1 día · vence en 6 días" — a pending invitation's line (A-I113). */
export function inviteSentLine(expiresAt: number | null, now: number): string {
  const made = invitationCreatedAt(expiresAt)
  const parts = [made !== null ? `Enviada ${ago(made, now)}` : null, expiresAt !== null ? endsIn(expiresAt, now) : null].filter(Boolean)
  return parts.length ? parts.join(' · ') : 'Invitación'
}

/** The toast after an administrador's «También atiende compradores» (A-I114). */
export const attendsToast = (name: string, now: boolean): string =>
  now ? `${firstName(name)} atiende compradores` : `${firstName(name)} ya no atiende compradores`

/** "(7 lugares: 5 en uso, 1 guardado para una invitación)" — the request card's count. */
export function placesInBrackets(p: Places): string {
  const parts = [`${p.used} en uso`]
  if (p.held > 0) parts.push(`${p.held} ${p.held === 1 ? 'guardado para una invitación' : 'guardados para invitaciones'}`)
  return `(${p.seats} ${p.seats === 1 ? 'lugar' : 'lugares'}: ${parts.join(', ')})`
}

/** Whether SÍ, ES DE MI EQUIPO is offered: only with a free place (03 §2.2 "Never a charge on accepting"). */
export const canSayYes = (team: Pick<Team, 'places'>): boolean => team.places.plan === 'negocio' && team.places.free > 0

/**
 * What the request card says about places, and nothing about a price while a
 * place is free (prices arrive with NEG-41).
 *   free, the last one   «Usará el último lugar libre de tu plan (…).»
 *   free, more than one  nothing
 *   Negocio, none free   «Tu plan no tiene un lugar libre para Pedro.» + «Agrega un lugar en Plan.»
 *   Gratis               «Para sumar asesores, Sol del Norte necesita Negocio.»
 *   paused               «Sol del Norte no puede sumar personas por ahora.»
 */
export function requestPlaceLines(team: Pick<Team, 'places' | 'name'>, r: Pick<TeamRequest, 'name'>): string[] {
  const p = team.places
  const inm = team.name || 'Tu inmobiliaria'
  if (p.plan === 'paused') return [`${inm} no puede sumar personas por ahora.`]
  if (p.plan === 'gratis') return [`Para sumar asesores, ${inm} necesita Negocio.`]
  if (p.free === 1) return [`Usará el último lugar libre de tu plan ${placesInBrackets(p)}.`]
  if (p.free > 1) return []
  return [`Tu plan no tiene un lugar libre para ${firstName(r.name)}.`, 'Agrega un lugar en Plan.']
}

/**
 * The invite sheet's warning (w-invite): someone asked to join and the place
 * this invitation would hold is the last one.
 */
export function lastPlaceWarning(team: Pick<Team, 'places' | 'requests'>, holdsPlace: boolean): string | null {
  if (!holdsPlace || team.places.plan !== 'negocio' || team.places.free !== 1) return null
  const r = team.requests[0]
  if (!r) return null
  const others = team.requests.length - 1
  const who = others > 0 ? `${r.name} y ${others} más piden` : `${r.name} pide`
  return `${who} unirse y ${others > 0 ? 'esperan' : 'espera'} el último lugar libre. Si invitas, ese lugar será para esta invitación.`
}

export interface PersonListings {
  count: number
  districts: string[]
}

/** Each person's listings (by who answers them) and their districts, most listings first. */
export function listingsByPerson(rows: Array<{ asesorUid: string | null; district: string | null }>): Map<string, PersonListings> {
  const out = new Map<string, { count: number; d: Map<string, number> }>()
  for (const r of rows) {
    if (!r.asesorUid) continue
    let e = out.get(r.asesorUid)
    if (!e) { e = { count: 0, d: new Map() }; out.set(r.asesorUid, e) }
    e.count += 1
    if (r.district) e.d.set(r.district, (e.d.get(r.district) ?? 0) + 1)
  }
  const res = new Map<string, PersonListings>()
  for (const [uid, e] of out) {
    const districts = [...e.d.entries()]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'es'))
      .map(([name]) => name)
    res.set(uid, { count: e.count, districts })
  }
  return res
}

/** "Piura, Castilla" — at most three, then "y 2 más". */
export function districtsLine(d: string[]): string {
  if (d.length <= 3) return d.join(', ')
  return `${d.slice(0, 3).join(', ')} y ${d.length - 3} más`
}

/**
 * Who takes a removed person's listings when the admin does not pick: the
 * default asesor, else (she was the default) the seated member with the
 * longest time in the team — the server's own fallback (03 §2.4.1).
 */
export function fallbackAssignee(members: TeamMember[], leavingUid: string): TeamMember | null {
  const others = members.filter((m) => m.attends && m.uid !== leavingUid)
  const def = others.find((m) => m.defaultAssignee)
  if (def) return def
  return [...others].sort((a, b) => (a.since ?? 0) - (b.since ?? 0) || (a.uid < b.uid ? -1 : 1))[0] ?? null
}

/** "sus 9 publicaciones", "su publicación", "sus publicaciones" (count unknown). */
export function theirListings(n: number | null): string {
  if (n === null) return 'sus publicaciones'
  return n === 1 ? 'su publicación' : `sus ${n} publicaciones`
}

/** The removal sheet's first line (03 §2.4 "Removal"). */
export function removeListingsLine(n: number | null, inm: string): string {
  if (n === 0) return `Sus próximas visitas se quedan con ${inm}.`
  if (n === 1) return `Su publicación y sus próximas visitas se quedan con ${inm}.`
  const what = n === null ? 'Sus publicaciones' : `Sus ${n} publicaciones`
  return `${what} (incluidas las que trajo) y sus próximas visitas se quedan con ${inm}.`
}

/** The SALIR sheet's first line (03 §2.4 "Leaving"). */
export function leaveListingsLine(n: number | null, inm: string, to: string | null): string {
  const who = to ? ` Las atenderá ${to}.` : ''
  if (n === 0) return `Tus próximas visitas se quedan con ${inm}.${who}`
  const what = n === null ? 'Tus publicaciones' : n === 1 ? 'Tu publicación' : `Tus ${n} publicaciones`
  return `${what} y sus próximas visitas se quedan con ${inm}.${who}`
}

// ---------------------------------------------------------------------------
// COPIAR ENLACE on a pending invitation.
//
// The server never gives an invitation's link again (it keeps only its hash,
// 03 §2.3), so the link can be copied later only on the browser that made it:
// kept here, for that admin, until the invitation closes or its 7 days end.
// Anyone holding it still cannot join with it — it is bound to the number it
// was made for (phoneHash) — and the admin sends it herself anyway.
// ---------------------------------------------------------------------------

const STORE_PREFIX = 'oqupa.inviteLinks.'
type Stored = Record<string, { link: string; exp: number }>

function readStore(uid: string): Stored {
  try {
    const raw = window.localStorage.getItem(STORE_PREFIX + uid)
    const parsed = raw ? (JSON.parse(raw) as unknown) : null
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as Stored) : {}
  } catch {
    return {}
  }
}

function writeStore(uid: string, s: Stored) {
  try {
    if (Object.keys(s).length === 0) window.localStorage.removeItem(STORE_PREFIX + uid)
    else window.localStorage.setItem(STORE_PREFIX + uid, JSON.stringify(s))
  } catch { /* private window: the link is simply not kept */ }
}

const LINK = /^https:\/\/[a-z0-9.-]+\/invitacion\/[A-Za-z0-9_-]+$/

export function keepInviteLink(uid: string, inviteId: string, link: string, expiresAt: number | null) {
  if (!LINK.test(link)) return
  const s = readStore(uid)
  s[inviteId] = { link, exp: expiresAt ?? Date.now() + INVITE_DAYS_MS }
  writeStore(uid, s)
}

/** The kept links of the invitations still open; everything else is forgotten. */
export function keptInviteLinks(uid: string, openIds: string[], now: number): Map<string, string> {
  const s = readStore(uid)
  const open = new Set(openIds)
  const kept: Stored = {}
  for (const [id, v] of Object.entries(s)) {
    if (open.has(id) && v && typeof v.link === 'string' && LINK.test(v.link) && typeof v.exp === 'number' && v.exp > now) kept[id] = v
  }
  writeStore(uid, kept)
  return new Map(Object.entries(kept).map(([id, v]) => [id, v.link]))
}

export function forgetInviteLink(uid: string, inviteId: string) {
  const s = readStore(uid)
  if (!(inviteId in s)) return
  delete s[inviteId]
  writeStore(uid, s)
}

/** She is no longer an administrator here (left, removed, demoted): her kept links go. */
export function forgetInviteLinks(uid: string) {
  try { window.localStorage.removeItem(STORE_PREFIX + uid) } catch { /* nothing kept */ }
}

/** At sign-out: every kept link on this browser, whoever made it. */
export function forgetAllInviteLinks() {
  try {
    const keys: string[] = []
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i)
      if (k && k.startsWith(STORE_PREFIX)) keys.push(k)
    }
    keys.forEach((k) => window.localStorage.removeItem(k))
  } catch { /* nothing kept */ }
}
