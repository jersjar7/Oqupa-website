// PAY-04 — the website's half of choosing who has la asistente on a Negocio plan (platform spec 03 §6.9). One callable
// on the server; this file only sends and reads. The add-on card and "¿Quién tendrá la asistente?" are ASI-18 / NEG-29;
// none is built here.
//
//   previewAsistente → what the change would cost: charged today for the days that remain, the monthly total with la
//                      asistente, and the date a removal ends; writes nothing
//   setAsistente     → adds (charged now, a failing card buys nothing) and/or removes (no credit; she keeps it until
//                      the period already paid ends). `requestId` is one per click: a second click is the same request.
//
// `add` and `remove` are what CHANGES, never the whole list, so a stale tab cannot undo someone else's change. Who has
// it comes from the plan document, never from these answers. Server messages are Spanish and safe; anything else
// reads as the generic line.
import { getFunctions, httpsCallable } from 'firebase/functions'

export { newSeatRequestId as newAsistenteRequestId } from './negocioSeatsService'

export const GENERIC_ERROR = 'No pudimos cambiar la asistente. Vuelve a intentarlo.'

export interface AsistentePreview {
  status: 'preview' | 'unchanged'
  /** One asesor a month, in US$ cents, IGV included. */
  unitCents: number
  /** New asesores charged today. */
  charged: number
  /** Asesores put back before their end (free). */
  restored: number
  /** Asesores whose la asistente would end. */
  ending: number
  /** Charged today for the days that remain, in US$ cents, IGV included. */
  prorationCents: number
  /** La asistente's part of every invoice from the next one. */
  asistenteMonthlyCents: number
  /** The whole plan a month with the places it has and la asistente as chosen. */
  monthlyCents: number
  /** The next charge, in ms; null when unknown. */
  renewsAt: number | null
  /** When a removal ends (ms), null when nothing is removed. */
  endsAt: number | null
  /** How many asesores will hold la asistente after the change. */
  quantity: number
}

export interface AsistenteChange {
  status: 'applied' | 'unchanged'
  added: string[]
  restored: string[]
  ending: string[]
  endsAt: number | null
  quantity: number
}

export interface Failure {
  ok: false
  /** The server's reason (not_a_member, payment_failed, plan_ending, payment_pending, no_subscription, busy, unavailable) or 'error'. */
  reason: string
  message: string
}

const generic = (): Failure => ({ ok: false, reason: 'error', message: GENERIC_ERROR })
const fail = (e: unknown): Failure => {
  const err = e as { details?: { reason?: unknown }; message?: unknown } | null
  const reason = typeof err?.details?.reason === 'string' ? err.details.reason : null
  if (!reason) return generic()
  return { ok: false, reason, message: typeof err?.message === 'string' && err.message ? err.message : GENERIC_ERROR }
}

const num = (v: unknown) => typeof v === 'number' && Number.isFinite(v)
const strings = (v: unknown): string[] | null => (Array.isArray(v) && v.every((x) => typeof x === 'string') ? (v as string[]) : null)
const callable = (name: string) => httpsCallable<unknown, unknown>(getFunctions(undefined, 'southamerica-east1'), name)

interface Pick { inmId: string; add?: string[]; remove?: string[] }
const nothingChosen = ({ add = [], remove = [] }: Pick) => add.length + remove.length === 0

export async function previewAsistente(pick: Pick): Promise<{ ok: true; data: AsistentePreview } | Failure> {
  if (nothingChosen(pick)) return generic()
  try {
    const { data } = (await callable('manageNegocioAsistente')({
      action: 'preview', inmId: pick.inmId, add: pick.add ?? [], remove: pick.remove ?? [], client: { app: 'web' },
    })) as { data: Partial<AsistentePreview> | null }
    const ok = data && (data.status === 'preview' || data.status === 'unchanged')
      && num(data.unitCents) && num(data.charged) && num(data.prorationCents) && num(data.asistenteMonthlyCents) && num(data.monthlyCents) && num(data.quantity)
    if (!ok) return generic()
    return {
      ok: true,
      data: {
        status: data.status as AsistentePreview['status'],
        unitCents: data.unitCents as number,
        charged: data.charged as number,
        restored: num(data.restored) ? (data.restored as number) : 0,
        ending: num(data.ending) ? (data.ending as number) : 0,
        prorationCents: data.prorationCents as number,
        asistenteMonthlyCents: data.asistenteMonthlyCents as number,
        monthlyCents: data.monthlyCents as number,
        renewsAt: num(data.renewsAt) ? (data.renewsAt as number) : null,
        endsAt: num(data.endsAt) ? (data.endsAt as number) : null,
        quantity: data.quantity as number,
      },
    }
  } catch (e) {
    return fail(e)
  }
}

export async function setAsistente(pick: Pick & { requestId: string }): Promise<{ ok: true; data: AsistenteChange } | Failure> {
  if (nothingChosen(pick)) return generic()
  try {
    const { data } = (await callable('manageNegocioAsistente')({
      action: 'set', inmId: pick.inmId, add: pick.add ?? [], remove: pick.remove ?? [], requestId: pick.requestId, client: { app: 'web' },
    })) as { data: Partial<AsistenteChange> | null }
    const added = strings(data?.added)
    const restored = strings(data?.restored)
    const ending = strings(data?.ending)
    if (!data || (data.status !== 'applied' && data.status !== 'unchanged') || !added || !restored || !ending || !num(data.quantity)) return generic()
    return {
      ok: true,
      data: {
        status: data.status, added, restored, ending, endsAt: num(data.endsAt) ? (data.endsAt as number) : null, quantity: data.quantity as number,
      },
    }
  } catch (e) {
    return fail(e)
  }
}
