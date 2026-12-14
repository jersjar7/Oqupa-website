// ACC-03 — "Crear mi inmobiliaria" exists only while all three server switches
// (config/capabilities.switches) are literally true: the command gateway, the
// inmobiliarias capability and its create command. Missing = off, so
// production shows neither the profile link nor the page until each is on.
// (rucLookup is not one of them: with it off the form works by hand.)
import { useCapabilitySwitch, useCapabilitySwitchState } from '@/lib/capabilitySwitches'

export const INMOBILIARIA_CREATE_SWITCHES = ['commandGateway', 'inmobiliarias', 'inmobiliariaCreate'] as const

/** For the page: 'loading' until every switch has been read, then on/off. */
export function useInmobiliariaCreateState(): boolean | 'loading' {
  const a = useCapabilitySwitchState('commandGateway')
  const b = useCapabilitySwitchState('inmobiliarias')
  const c = useCapabilitySwitchState('inmobiliariaCreate')
  if (a === false || b === false || c === false) return false
  if (a === 'loading' || b === 'loading' || c === 'loading') return 'loading'
  return true
}

/** For the link: on only once all three are read and on. */
export function useInmobiliariaCreateOn(): boolean {
  const a = useCapabilitySwitch('commandGateway')
  const b = useCapabilitySwitch('inmobiliarias')
  const c = useCapabilitySwitch('inmobiliariaCreate')
  return a && b && c
}

// ACC-05 — joining an inmobiliaria (invitations, Pedir entrar, Equipo) needs
// the gateway, the inmobiliarias capability and membershipJoin, all true.
export const MEMBERSHIP_JOIN_SWITCHES = ['commandGateway', 'inmobiliarias', 'membershipJoin'] as const

export function useMembershipJoinState(): boolean | 'loading' {
  const a = useCapabilitySwitchState('commandGateway')
  const b = useCapabilitySwitchState('inmobiliarias')
  const c = useCapabilitySwitchState('membershipJoin')
  if (a === false || b === false || c === false) return false
  if (a === 'loading' || b === 'loading' || c === 'loading') return 'loading'
  return true
}

export function useMembershipJoinOn(): boolean {
  const a = useCapabilitySwitch('commandGateway')
  const b = useCapabilitySwitch('inmobiliarias')
  const c = useCapabilitySwitch('membershipJoin')
  return a && b && c
}
