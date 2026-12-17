// PLN-03 — the server switches its screens wait for (config/capabilities).
// A light module: the pages that place PLN-03's screens import only this.
import { useCapabilitySwitch } from '@/lib/capabilitySwitches'

export const CLOSE_SWITCHES = ['commandGateway', 'inmobiliarias', 'inmobiliariaClose'] as const
/** The no-titular notice needs ACC-12's hand-over (`titularExit`): it is the only way in. */
export const TITULAR_SWITCHES = ['inmobiliarias', 'titularExit'] as const

export function useCloseOn(): boolean {
  const a = useCapabilitySwitch(CLOSE_SWITCHES[0])
  const b = useCapabilitySwitch(CLOSE_SWITCHES[1])
  const c = useCapabilitySwitch(CLOSE_SWITCHES[2])
  return a && b && c
}

export function useTitularNoticeOn(): boolean {
  const a = useCapabilitySwitch(TITULAR_SWITCHES[0])
  const b = useCapabilitySwitch(TITULAR_SWITCHES[1])
  return a && b
}

/** The navigation state that carries a close just made to Mis propiedades (F71). */
export const CLOSED_STATE_KEY = 'pln03Closed'
