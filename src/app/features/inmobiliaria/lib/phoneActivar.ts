// VAR-11 — «Activar Oqupa Negocio · Datos de la empresa» at phone width
// (concept m-w-createagency). One server switch, `phoneActivar`, off until it
// is turned on; off, the page is exactly as NEG-11 built it. The phone /
// computer split is the screen's width (usePhoneWidth), so the computer layout
// never changes.
import { useCapabilitySwitch } from '@/lib/capabilitySwitches'
import { usePhoneWidth } from '@/app/components/shell/phoneShell'

export const PHONE_ACTIVAR_SWITCH = 'phoneActivar'

/** The switch is on and the screen is a phone's. */
export function usePhoneActivar(): boolean {
  const on = useCapabilitySwitch(PHONE_ACTIVAR_SWITCH)
  const phone = usePhoneWidth()
  return on && phone
}
