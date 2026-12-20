// VAR-09 — Mis propiedades at phone width (concept m-w-misprops). One server
// switch, `phoneMisPropiedades`, off until it is turned on; off, the page is
// exactly as PUB-14 built it. The phone / computer split is the screen's width
// (usePhoneWidth), so the computer table never changes.
import { useCapabilitySwitch } from '@/lib/capabilitySwitches'
import { usePhoneWidth } from '@/app/components/shell/phoneShell'

export const PHONE_MIS_PROPIEDADES_SWITCH = 'phoneMisPropiedades'

/** The switch is on and the screen is a phone's. */
export function usePhoneMisPropiedades(): boolean {
  const on = useCapabilitySwitch(PHONE_MIS_PROPIEDADES_SWITCH)
  const phone = usePhoneWidth()
  return on && phone
}
