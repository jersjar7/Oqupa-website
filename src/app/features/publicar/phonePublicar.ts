// VAR-06 — Publicar at phone width (concept m-w-pub1, -pub2, -pub3, -pub4,
// -pubdone). One server switch, `phonePublicar`, off until it is turned on;
// off, the wizard is exactly as PUB-08 built it. The phone / computer split is
// the screen's width (usePhoneWidth), so a computer never changes.
//
// AGREGAR needs no code of its own: the photo cell opens a file chooser that
// accepts any image and sets no `capture`, so a phone offers its own photo
// library and its camera (a `capture` attribute would take the library away).
import { useCapabilitySwitch } from '@/lib/capabilitySwitches'
import { usePhoneWidth } from '@/app/components/shell/phoneShell'

export const PHONE_PUBLICAR_SWITCH = 'phonePublicar'

/** The switch is on and the screen is a phone's. */
export function usePhonePublicar(): boolean {
  const on = useCapabilitySwitch(PHONE_PUBLICAR_SWITCH)
  const phone = usePhoneWidth()
  return on && phone
}
