// PUB-41 — the callable `ownerHouse` (functions lib/owner-house.js, spec 02 §2.3 / 20 §10b). The server decides
// everything (the switches, whose listing it is, whether her DNI check is really approved); this only carries the
// answer. Only the server's known Spanish sentences reach the screen; anything else is the generic line.
import { getFunctions, httpsCallable } from 'firebase/functions'

const REGION = 'southamerica-east1'
export const OWNER_HOUSE_GENERIC = 'No pudimos completar el pedido. Intenta de nuevo.'

// owner-house.js MESSAGES, word for word.
const KNOWN = new Set([
  'Inicia sesión.',
  'Esta función todavía no está disponible.',
  'Revisa tu pedido e inténtalo de nuevo.',
  'No encontramos esta publicación.',
  'Esta publicación no es tuya.',
  'Primero confirma que eres el dueño con tu DNI.',
  'Podrás volver a reservar la casa en unos días.',
  OWNER_HOUSE_GENERIC,
])

export type OwnerWaitState = 'none' | 'alone' | 'waiting' | 'confirmed' | 'review' | 'lapsed' | 'void'

export interface HouseReservation {
  /** When the whole house was reserved. */
  at: Date | null
  /** The day she is asked again (14 days after the last answer). */
  askAgain: Date | null
  /** «¿Sigue reservado?» is waiting for her answer. */
  askDue: boolean
}

export interface OwnerHouseAnswer {
  state: OwnerWaitState
  /** When an offer waiting for the DNI turns off. */
  deadline: Date | null
  houseId: string | null
  reserved: HouseReservation | null
  /** How many other offers the server told after a reservation. */
  told: number
}

export type OwnerHouseResult = ({ ok: true } & OwnerHouseAnswer) | { ok: false; message: string }

const STATES: readonly string[] = ['none', 'alone', 'waiting', 'confirmed', 'review', 'lapsed', 'void']
const dateOf = (ms: unknown): Date | null => (typeof ms === 'number' && Number.isFinite(ms) && ms > 0 ? new Date(ms) : null)

function reservationOf(raw: unknown): HouseReservation | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  return { at: dateOf(r.atMs), askAgain: dateOf(r.askAgainMs), askDue: r.askDue === true }
}

export function parseAnswer(data: unknown): OwnerHouseAnswer | null {
  if (!data || typeof data !== 'object') return null
  const d = data as Record<string, unknown>
  // «reserve» answers state 'reserved', «release» 'available': both leave her confirmed owner.
  const state = d.state === 'reserved' || d.state === 'available' ? 'confirmed' : d.state
  if (typeof state !== 'string' || !STATES.includes(state)) return null
  return {
    state: state as OwnerWaitState,
    deadline: dateOf(d.deadlineMs),
    houseId: typeof d.houseId === 'string' ? d.houseId : null,
    reserved: d.state === 'available' ? null : reservationOf(d.reserved),
    told: typeof d.told === 'number' && Number.isInteger(d.told) && d.told >= 0 ? d.told : 0,
  }
}

function fail(e: unknown): { ok: false; message: string } {
  const raw = (e as { message?: unknown } | null)?.message
  const m = typeof raw === 'string' ? raw.replace(/\s*\[\d{3}\]$/, '') : ''
  return { ok: false, message: KNOWN.has(m) ? m : OWNER_HOUSE_GENERIC }
}

export type OwnerHouseAction = 'wait' | 'confirm' | 'reserve' | 'release' | 'state'

export async function callOwnerHouse(action: OwnerHouseAction, listingId: string): Promise<OwnerHouseResult> {
  try {
    const call = httpsCallable<unknown, unknown>(getFunctions(undefined, REGION), 'ownerHouse')
    const { data } = await call({ action, listingId })
    const answer = parseAnswer(data)
    return answer ? { ok: true, ...answer } : fail(null)
  } catch (e) {
    return fail(e)
  }
}
