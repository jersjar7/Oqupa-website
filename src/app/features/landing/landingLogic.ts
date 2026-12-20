// LAND-W — the pure rules of the new oqupa.com landing (Batch R, A32–A55): when it
// shows, the team calculator, the Tu marca preview, the assistant chat simulation and
// the lateral story's chip <-> slide arithmetic. Ported from the approved prototype
// (landing-v14); the page only arranges them.
import { useCapabilitySwitchState } from '@/lib/capabilitySwitches'
import { useIsDesktop } from '@/hooks/useMediaQuery'
import { PRICES } from '@/app/features/inmobiliaria/lib/joinPay'

export const NEW_LANDING_SWITCH = 'newLanding'

/** Which new landing `/` shows: the computer one from 768 px up, the phone one (LAND-M) below; none while the switch is off or unread. */
export const landingKind = (switchState: boolean | 'loading', isDesktop: boolean): 'computer' | 'phone' | null =>
  switchState !== true ? null : isDesktop ? 'computer' : 'phone'

/** The computer landing's top-bar links (concept A32–A55): the page's own sections. */
export const LANDING_LINKS = [
  { label: 'Explorar', href: '#explorar' },
  { label: 'Tu marca', href: '#directorio' },
  { label: 'Negocio', href: '#pro' },
  { label: 'Asistente IA', href: '#asistente' },
  { label: 'Planes', href: '#planes' },
]

/** Whether `/` is the new landing (either layout). */
export const showNewLanding = (switchState: boolean | 'loading', isDesktop: boolean): boolean => landingKind(switchState, isDesktop) !== null

/** Whether `/` is the new landing right now (false while the switch is still being read). */
export function useNewLandingActive(): boolean {
  const state = useCapabilitySwitchState(NEW_LANDING_SWITCH)
  const isDesktop = useIsDesktop()
  return showNewLanding(state, isDesktop)
}

// ---------------------------------------------------------------- calculator

/** Monthly US$ for `seats` asesores in Negocio, `ai` of them with Asistente IA. */
export const teamMonthlyUsd = (seats: number, ai: number): number =>
  Math.round((PRICES.negocio + PRICES.extra * (seats - 1) + PRICES.asistente * ai) * 100) / 100

/** Seats 1..99; Asistentes 0..seats. */
export const clampSeats = (seats: number, ai: number): { seats: number; ai: number } => {
  const s = Math.max(1, Math.min(99, seats))
  return { seats: s, ai: Math.max(0, Math.min(s, ai)) }
}

// ------------------------------------------------------------------ Tu marca

/** «Inmobiliaria Tallán» -> «inmobiliaria-tallan»; the example link, never a real page. */
export const brandSlug = (name: string): string =>
  name.trim().normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48) || 'tu-marca'

// ----------------------------------------------------------------- chat demo

export const CHAT_OPENING = 'Hola, estoy buscando una casa en Castilla. ¿Puedo verla el sábado?'
export const CHAT_SCRIPT: readonly { from: 'incoming' | 'outgoing'; text: string }[] = [
  { from: 'outgoing', text: '¡Hola! Claro. Tenemos disponibilidad el sábado a las 10:00 o a las 11:30. ¿Qué horario prefieres?' },
  { from: 'incoming', text: 'A las 10:00, por favor.' },
  { from: 'outgoing', text: 'Perfecto, tu visita queda agendada para el sábado a las 10:00. El asesor recibirá el aviso.' },
]
export const CHAT_FIRST_BUTTON = 'Ver cómo responde →'

/** After `index` messages are shown: the next index, the button's words, and whether the play is over. */
export function nextChatStep(index: number): { index: number; button: string; done: boolean } {
  const n = Math.min(CHAT_SCRIPT.length, index + 1)
  const done = n >= CHAT_SCRIPT.length
  return { index: n, done, button: done ? '✓ Visita agendada' : n === 1 ? 'Elegir un horario →' : 'Confirmar visita →' }
}

// --------------------------------------------------------------- lateral story

const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n))

/** How far down the runway we are, in slides (0 = first slide pinned). */
export const storyPosition = (g: { rootTop: number; pinTop: number; step: number }, count: number): number =>
  clamp((g.pinTop - g.rootTop) / g.step, 0, count - 1)

/**
 * Which slide is active. A little hysteresis keeps it from flickering when the
 * scroll stops near a boundary; a large jump still lands on the matching slide.
 */
export function activeSceneFor(position: number, current: number, count: number): number {
  let active = current < 0 ? Math.round(position) : current
  if (position > active + 0.57) active = Math.round(position - 0.07)
  else if (position < active - 0.57) active = Math.round(position + 0.07)
  return clamp(active, 0, count - 1)
}

/** The page scroll that a chip press goes to: just inside its slide. */
export const chipScrollTarget = (g: { rootTop: number; scrollY: number; pinTop: number; step: number }, index: number): number =>
  g.rootTop + g.scrollY - g.pinTop + g.step * (index + 0.14)
