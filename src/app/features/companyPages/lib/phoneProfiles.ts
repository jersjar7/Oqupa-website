// VAR-12 — an inmobiliaria's page and an asesor's profile at phone width
// (concepts m-w-store-ios, m-w-agent). One server switch, `phoneProfiles`, off
// until it is turned on; off, or on a computer, both pages are exactly as
// DISC-25 built them.
import { useCapabilitySwitch } from '@/lib/capabilitySwitches'
import { usePhoneWidth } from '@/app/components/shell/phoneShell'

export const PHONE_PROFILES_SWITCH = 'phoneProfiles'

/** The switch is on and the screen is a phone's. */
export function usePhoneProfiles(): boolean {
  const on = useCapabilitySwitch(PHONE_PROFILES_SWITCH)
  const phone = usePhoneWidth()
  return on && phone
}
