// RATE-03 — one website switch, `webRatings`, off until it is turned on. Ratings
// also need the server's own `asesorRatings` (RATE-01) and the command gateway,
// as in the app (`appRatings` + `asesorRatings` + `commandGateway`). Off, every
// page is exactly as before and no ratings read is made.
import { useCapabilitySwitch } from '@/lib/capabilitySwitches'

export const RATINGS_SWITCH = 'webRatings'

export function useRatingsOn(): boolean {
  const web = useCapabilitySwitch(RATINGS_SWITCH)
  const server = useCapabilitySwitch('asesorRatings')
  const gateway = useCapabilitySwitch('commandGateway')
  return web && server && gateway
}
