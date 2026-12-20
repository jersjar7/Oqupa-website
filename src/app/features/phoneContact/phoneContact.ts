// VAR-08 — contacting at phone width (concept m-w-gate, m-w-phone1, m-w-phone2,
// m-w-phone2-ios, m-w-contact). One server switch, `phoneContact`, off until it
// is turned on; off, or on a computer, the contact flow is exactly DISC-21's.
// Presentation and input attributes only: every sign-in, SMS and server call is
// the one DISC-21 already makes, and getListingContact stays the only lock.
import { useEffect, useState } from 'react'
import { useCapabilitySwitch } from '@/lib/capabilitySwitches'
import { usePhoneWidth } from '@/app/components/shell/phoneShell'

export const PHONE_CONTACT_SWITCH = 'phoneContact'

/** The switch is on and the screen is a phone's. */
export function usePhoneContact(): boolean {
  const on = useCapabilitySwitch(PHONE_CONTACT_SWITCH)
  const phone = usePhoneWidth()
  return on && phone
}

/** m-w-gate: «Así Lucía sabe quién le escribe. Tu número nunca aparece en público.» */
export function drawnGateBody(offerer: { kind: 'owner' | 'asesor'; name: string }): string {
  const first = offerer.kind === 'asesor' && offerer.name !== 'Asesor' ? offerer.name.trim().split(/\s+/)[0] : null
  const who = first ?? (offerer.kind === 'asesor' ? 'el asesor' : 'el dueño')
  return `Así ${who} sabe quién le escribe. Tu número nunca aparece en público.`
}

/** m-w-contact: «WhatsApp se abre con un mensaje listo: “Hola, vi esta casa en Oqupa…”» (the real greeting, cut at Oqupa). */
export function drawnReadyLine(greeting: string): string {
  const cut = greeting.indexOf('Oqupa')
  const shown = cut >= 0 ? greeting.slice(0, cut + 'Oqupa'.length) : greeting
  return `WhatsApp se abre con un mensaje listo: “${shown}…”`
}

/**
 * The part of the screen the keyboard leaves free, so a page's button rides
 * just above the keyboard (m-w-phone1) on Android and iPhone alike.
 */
export function useVisibleBox(active: boolean): { top: number; height: number } | null {
  const [box, setBox] = useState<{ top: number; height: number } | null>(null)
  useEffect(() => {
    if (!active) return
    const vv = typeof window !== 'undefined' ? window.visualViewport : null
    if (!vv) return
    const update = () => setBox({ top: vv.offsetTop, height: vv.height })
    update()
    vv.addEventListener('resize', update)
    vv.addEventListener('scroll', update)
    return () => {
      vv.removeEventListener('resize', update)
      vv.removeEventListener('scroll', update)
    }
  }, [active])
  return active ? box : null
}
