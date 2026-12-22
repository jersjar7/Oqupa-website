// PLN-01 — the words of the Plan page (concept F66–F73, Web PDF pp. 380–387). Fixed here: nothing the server or Stripe
// says is shown as received; an unknown refusal reads as the generic line. Dates are Lima's.
export const GENERIC_PLAN_ERROR = 'No pudimos cambiar el plan. Vuelve a intentarlo.'

const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']

function limaParts(ms: number): { day: number; month: number } {
  const p = new Intl.DateTimeFormat('en-US', { day: 'numeric', month: 'numeric', timeZone: 'America/Lima' }).formatToParts(new Date(ms))
  return { day: Number(p.find((x) => x.type === 'day')?.value ?? 0), month: Number(p.find((x) => x.type === 'month')?.value ?? 1) }
}

/** «7 de enero». */
export function longDate(ms: number): string {
  const { day, month } = limaParts(ms)
  return `${day} de ${MONTHS[month - 1]}`
}

/** «7 ene». */
export function shortMonthDate(ms: number): string {
  const { day, month } = limaParts(ms)
  return `${day} ${MONTHS[month - 1]!.slice(0, 3)}`
}

/** The days that remain until `untilMs`, counting a started day, never fewer than one. Only a count of days: no amount. */
export function daysLeft(untilMs: number, nowMs: number): number {
  return Math.max(1, Math.ceil((untilMs - nowMs) / 86_400_000))
}

/** «Lucía y Diego»: first names only. */
export function firstNames(names: string[]): string {
  const firsts = names.map((n) => n.trim().split(/\s+/)[0] ?? '').filter(Boolean)
  if (firsts.length <= 1) return firsts.join('')
  return `${firsts.slice(0, -1).join(', ')} y ${firsts[firsts.length - 1]}`
}

interface Counts { used: number; held: number; free: number }

const heldWord = (n: number) => `${n} guardado${n === 1 ? '' : 's'}`
const freeWord = (n: number) => `${n} libre${n === 1 ? '' : 's'}`

/** «5 en uso · 1 guardado · 1 libre». */
export function placesLine({ used, held, free }: Counts): string {
  return `${used} en uso · ${heldWord(held)} · ${freeWord(free)}`
}

/** «Hoy: 7 lugares · 5 en uso · 1 guardado para una invitación · 1 libre». */
export function placesSubtitle({ seats, used, held, free }: Counts & { seats: number }): string {
  return `Hoy: ${seats} ${seats === 1 ? 'lugar' : 'lugares'} · ${used} en uso · ${heldWord(held)} para ${held === 1 ? 'una invitación' : 'invitaciones'} · ${freeWord(free)}`
}

/** Why the places cannot go lower (F72). */
export function floorNotice({ minimum, used, held }: { minimum: number; used: number; held: number }): string {
  const people = used === 1 ? '1 persona atiende' : `${used} personas atienden`
  const invites = held === 1 ? '1 invitación tiene un lugar guardado' : `${held} invitaciones tienen un lugar guardado`
  if (used > 0 && held > 0) return `${minimum} es lo mínimo hoy: ${people} y ${invites}. Primero quita a alguien o cancela una invitación.`
  if (used > 0) return `${minimum} es lo mínimo hoy: ${people}. Primero quita a alguien.`
  if (held > 0) return `${minimum} es lo mínimo hoy: ${invites}. Primero cancela una invitación.`
  return `${minimum} es lo mínimo: el plan siempre tiene un lugar.`
}

/** The confirm button of «Lugares de tu plan». */
export function seatsButton(now: number, target: number): string {
  const n = Math.abs(target - now)
  if (n === 0) return 'Cambiar lugares'
  return `${target > now ? 'Agregar' : 'Quitar'} ${n} ${n === 1 ? 'lugar' : 'lugares'}`
}

const LINES: Record<string, string> = {
  seats_in_use: 'No puedes bajar de los lugares que están en uso o guardados. Primero quita a alguien o cancela una invitación.',
  plan_ending: 'Tu plan termina pronto: ya no se pueden hacer cambios.',
  payment_pending: 'Tu último pago sigue pendiente. Inténtalo cuando se confirme.',
  no_subscription: 'No encontramos un plan de pago para cambiar.',
  busy: 'Estamos aplicando otro cambio. Inténtalo en un momento.',
  unavailable: 'Esta opción todavía no está disponible.',
  plan_ended: 'Tu plan ya terminó. Puedes contratar Negocio otra vez.',
  closing: 'Este plan termina porque la inmobiliaria se está cerrando.',
  reduction_waiting: 'Antes de cancelar, toca Deshacer en la baja de lugares que está esperando.',
}

export const planRefusal = (reason: string): string => (Object.prototype.hasOwnProperty.call(LINES, reason) ? LINES[reason]! : GENERIC_PLAN_ERROR)

const BRANDS: Record<string, string> = {
  visa: 'Visa', mastercard: 'Mastercard', amex: 'American Express', diners: 'Diners Club', discover: 'Discover', jcb: 'JCB', unionpay: 'UnionPay', cartes_bancaires: 'Cartes Bancaires',
}

/** «Visa •••• 4242»: the card of the plan, from the brand and the last four the server gives. */
export function cardLine(card: { brand: string; last4: string }): string {
  const brand = BRANDS[card.brand] ?? card.brand.split('_').map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')
  return `${brand} •••• ${card.last4}`
}

const DAY = 86_400_000

/** «7 dic – 6 ene»: the days one payment covers (the period's end is the first day of the next one). */
export function periodRange(startMs: number, endMs: number): string {
  return `${shortMonthDate(startMs)} – ${shortMonthDate(endMs - DAY)}`
}
