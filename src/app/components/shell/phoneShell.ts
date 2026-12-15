// VAR-01 — the phone website's shell (concept section L, "La web en el celular").
//
// Everything here is behind one server switch, `phoneShell`, off on production
// until it is turned on there. Off, every page looks exactly as before.
//
// The phone/computer split is CSS (`md:` = 768 px and up), so a computer never
// changes, whatever the switch says. The few things that need JavaScript
// (which photo size to fetch) ask `usePhoneShell()`.
import { useEffect, useSyncExternalStore } from 'react'
import { useCapabilitySwitch } from '@/lib/capabilitySwitches'

export const PHONE_SHELL_SWITCH = 'phoneShell'

/** The phone width: below Tailwind's `md` (768 px). No tablet-specific design. */
export const PHONE_QUERY = '(max-width: 767.98px)'

/** Whether the switch is on (any width). */
export function usePhoneShellSwitch(): boolean {
  return useCapabilitySwitch(PHONE_SHELL_SWITCH)
}

function subscribeWidth(cb: () => void) {
  if (typeof window === 'undefined' || !window.matchMedia) return () => {}
  const mq = window.matchMedia(PHONE_QUERY)
  mq.addEventListener?.('change', cb)
  return () => mq.removeEventListener?.('change', cb)
}

function isPhoneWidth(): boolean {
  try {
    return window.matchMedia(PHONE_QUERY).matches
  } catch {
    return false
  }
}

/** True at phone width. */
export function usePhoneWidth(): boolean {
  return useSyncExternalStore(subscribeWidth, isPhoneWidth, () => false)
}

/** The shell is in force: switch on and a phone-width screen. */
export function usePhoneShell(): boolean {
  const on = usePhoneShellSwitch()
  const phone = usePhoneWidth()
  return on && phone
}

/**
 * Marks <html data-phone-shell> while the switch is on, so CSS can reserve
 * the tab bar's height at phone width (`--phone-tabbar`, src/index.css).
 * `withTabs: false` (a listing, whose own contact bar takes the bottom)
 * leaves the height at 0.
 */
export function usePhoneShellRoot(on: boolean, withTabs: boolean) {
  useEffect(() => {
    const root = document.documentElement
    if (on && withTabs) root.setAttribute('data-phone-shell', '')
    else root.removeAttribute('data-phone-shell')
    return () => root.removeAttribute('data-phone-shell')
  }, [on, withTabs])
}

/** Pages whose bottom already belongs to the page: a listing's contact bar (as in the concept, m-w-listing). */
export function hidesTabBar(pathname: string): boolean {
  return pathname.startsWith('/property/')
}
