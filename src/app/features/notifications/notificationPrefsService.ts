// DISC-19 — Ajustes de notificaciones on the website: the person's choices per
// kind of notice, read and saved through `runCommand` (NOT-02, platform spec
// 13 §4): notificationPrefs.get and notificationPrefs.set, as himself
// (accountKey = his uid), target {kind: 'user', id: uid}. The server owns the
// table of kinds, their words and limits; nothing here keeps a copy of it.
// Behind the `notificationPrefs` switch: off, both answer not_available.
import { newIdempotencyKey } from '@/app/features/activity/services/undoService'
import { send, type Failure } from '@/app/features/contactos/contactosService'

export const PREFS_LOAD_ERROR = 'No pudimos cargar tus ajustes. Vuelve a intentarlo.'
export const PREFS_SAVE_ERROR = 'No pudimos guardar el cambio. Vuelve a intentarlo.'

export type Frequency = 'now' | 'daily' | 'weekly'
export type Audience = 'owner' | 'buyer' | 'agent' | 'everyone'
/** One control per kind: how often the phone is told, bell only, or off. */
export type Choice = Frequency | 'bell' | 'off'

export interface KindPrefs {
  id: string
  label: string
  hint: string
  audience: Audience
  on: boolean
  push: boolean
  frequency: Frequency
  frequencies: Frequency[]
  locked: boolean
  keepsRecord: boolean
  /** An email of its own the person may stop (server emailMode 'optional'): "También por correo". */
  emailOffered: boolean
  /** The saved email choice; shown only while the kind is on. */
  byEmail: boolean
}

export interface NotificationPrefs {
  version: number
  kinds: KindPrefs[]
}

/** The app's words for the email choice (DISC-18). */
export const EMAIL_TITLE = 'También por correo'
export const EMAIL_LINE = 'Te escribimos a tu correo.'
export const EMAIL_OFF_REASON = 'Apagadas: tampoco te escribimos.'

export const CHOICE_LABELS: Record<Choice, string> = {
  now: 'Al momento',
  daily: '1 vez al día',
  weekly: '1 vez a la semana',
  bell: 'Sin avisos al celular',
  off: 'Apagadas',
}

const FREQS: Frequency[] = ['now', 'daily', 'weekly']
const AUDIENCES: Audience[] = ['owner', 'buyer', 'agent', 'everyone']
const isFreq = (v: unknown): v is Frequency => FREQS.includes(v as Frequency)
const str = (v: unknown) => (typeof v === 'string' && v.trim() ? v : null)

function parseKind(raw: unknown): KindPrefs | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  const id = str(r.id)
  const label = str(r.label)
  const frequencies = Array.isArray(r.frequencies) ? r.frequencies.filter(isFreq) : []
  if (!id || !label || frequencies.length === 0 || !isFreq(r.frequency)) return null
  return {
    id,
    label,
    hint: str(r.hint) ?? '',
    audience: AUDIENCES.includes(r.audience as Audience) ? (r.audience as Audience) : 'everyone',
    on: r.on !== false,
    push: r.push !== false,
    frequency: r.frequency,
    frequencies,
    locked: r.locked === true,
    keepsRecord: r.keepsRecord === true,
    emailOffered: r.locked !== true && r.emailMode === 'optional',
    byEmail: r.byEmail === true,
  }
}

const target = (uid: string) => ({ kind: 'user', id: uid })

export async function getNotificationPrefs(uid: string): Promise<{ ok: true; prefs: NotificationPrefs } | Failure> {
  const out = await send('notificationPrefs.get', uid, target(uid), {}, newIdempotencyKey(), PREFS_LOAD_ERROR)
  if (!out.ok) return out
  const kinds = Array.isArray(out.data.kinds) ? out.data.kinds.map(parseKind).filter((k): k is KindPrefs => k !== null) : []
  const version = Number.isInteger(out.data.version) ? (out.data.version as number) : 0
  return { ok: true, prefs: { version, kinds } }
}

export function choiceOf(k: KindPrefs): Choice {
  if (!k.on) return 'off'
  if (!k.push) return 'bell'
  return k.frequency
}

/** The choices a kind offers, in the order the menu lists them. */
export function choicesFor(k: KindPrefs): Choice[] {
  if (k.locked) return []
  return [...k.frequencies, 'bell', ...(k.keepsRecord ? [] : ['off' as const])]
}

export function patchFor(choice: Choice): { on: boolean; push?: boolean; frequency?: Frequency } {
  if (choice === 'off') return { on: false }
  if (choice === 'bell') return { on: true, push: false }
  return { on: true, push: true, frequency: choice }
}

export async function saveKindChoice(uid: string, kindId: string, choice: Choice, expectedVersion: number,
  idempotencyKey: string): Promise<{ ok: true; version: number } | Failure> {
  const out = await send('notificationPrefs.set', uid, target(uid), { kinds: { [kindId]: patchFor(choice) } },
    idempotencyKey, PREFS_SAVE_ERROR, expectedVersion)
  if (!out.ok) return out
  const version = Number.isInteger(out.data.version) ? (out.data.version as number) : expectedVersion + 1
  return { ok: true, version }
}

export async function saveKindEmail(uid: string, kindId: string, byEmail: boolean, expectedVersion: number,
  idempotencyKey: string): Promise<{ ok: true; version: number } | Failure> {
  const out = await send('notificationPrefs.set', uid, target(uid), { kinds: { [kindId]: { byEmail } } },
    idempotencyKey, PREFS_SAVE_ERROR, expectedVersion)
  if (!out.ok) return out
  const version = Number.isInteger(out.data.version) ? (out.data.version as number) : expectedVersion + 1
  return { ok: true, version }
}
