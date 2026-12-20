// VAR-02 / ADR-099 #1 — oqupa.com opens straight on the map. The landing page
// at `/` is retired while the server switch `mapFirstHome` is on; off, `/` is
// the landing page exactly as before. The welcome card (w-welcome,
// m-w-welcome) sits over the live map once per browser.
import { useSyncExternalStore } from 'react'

export const MAP_FIRST_SWITCH = 'mapFirstHome'
export const WELCOME_SEEN_KEY = 'oqupa.welcomeSeen'

export const WELCOME_WORDS = {
  bodyPhone: 'Mirar es gratis y sin cuenta. Publicar también es gratis.',
  bodyComputer: 'Casas, departamentos y terrenos en venta y alquiler. Mirar es gratis y sin cuenta. Publicar también es gratis.',
  start: 'Empezar a explorar',
  pro: '¿Eres asesor o tienes una inmobiliaria?',
  proLink: 'Mira cómo',
  /** Where «Mira cómo» goes: the asesor sign-up (a visitor signs in first and comes back to it). */
  proPath: '/app/realtor-registration',
} as const

/**
 * The drawn sentence, with the place the map opens on (ADR-096: all of Peru, so
 * no fixed city). With no place known: «Las casas, en un mapa.»
 */
export function welcomeTitle(place: string | null): string {
  const clean = place?.trim()
  return clean ? `Las casas de ${titleCase(clean)}, en un mapa.` : 'Las casas, en un mapa.'
}

const SMALL = new Set(['de', 'del', 'la', 'las', 'los', 'y'])
function titleCase(name: string): string {
  if (name !== name.toUpperCase()) return name
  return name.toLowerCase().split(' ').map((w, i) => (i > 0 && SMALL.has(w) ? w : w.charAt(0).toUpperCase() + w.slice(1))).join(' ')
}

function seenBefore(): boolean {
  try {
    return localStorage.getItem(WELCOME_SEEN_KEY) === '1'
  } catch {
    return false
  }
}

// Whether the card is on screen right now. The cookie card waits for it.
let showing = false
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())

export function isWelcomeShowing(): boolean {
  return showing
}

/** The map is on screen and this browser has not seen the welcome. */
export function openWelcomeIfFirstVisit(): void {
  if (showing || seenBefore()) return
  showing = true
  emit()
}

export function closeWelcome(): void {
  try {
    localStorage.setItem(WELCOME_SEEN_KEY, '1')
  } catch {
    /* storage blocked: the card is closed for this visit only */
  }
  if (!showing) return
  showing = false
  emit()
}

/** Leaving the page without answering: not "seen", only gone from the screen. */
export function hideWelcome(): void {
  if (!showing) return
  showing = false
  emit()
}

export function useWelcomeShowing(): boolean {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    () => showing,
    () => false,
  )
}

export function __resetWelcomeForTests(): void {
  showing = false
}
