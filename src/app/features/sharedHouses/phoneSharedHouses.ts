// VAR-13 — shared houses at phone width (concept m-w-offerers, m-w-reportar, m-w-reportar-mine-ios, m-w-pubdup,
// m-w-offerclosed). One server switch, `phoneSharedHouses`, off until it is turned on; off, every screen is exactly
// as DISC-27, DISC-37 and PUB-21 built it. The phone / computer split is CSS plus usePhoneWidth, so a computer never
// changes. The sheets, the report list and the join screen already exist; this switch dresses them as drawn
// (grab bar, no ×, centred hint, the stacked house card) and turns «¿Es tu propiedad?» into one page.
import { useCapabilitySwitch } from '@/lib/capabilitySwitches'
import { usePhoneWidth } from '@/app/components/shell/phoneShell'

export const PHONE_SHARED_HOUSES_SWITCH = 'phoneSharedHouses'

/** The switch is on and the screen is a phone's. */
export function usePhoneSharedHouses(): boolean {
  const on = useCapabilitySwitch(PHONE_SHARED_HOUSES_SWITCH)
  const phone = usePhoneWidth()
  return on && phone
}

/** «Casa en Los Ejidos · Calle Los Robles» → the card's two lines. */
export function placeLines(place: string | null): { title: string; sub: string | null } | null {
  if (!place) return null
  const [title, ...rest] = place.split(' · ')
  return { title: title!, sub: rest.length ? rest.join(' · ') : null }
}
