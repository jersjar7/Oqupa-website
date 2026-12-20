// The signed-in Guardados. With the `guardadosWeb` switch on (DISC-33) it is
// the two-view page, Propiedades and Siguiendo; off (the default) it is the one
// flat list it has always been.
import { useCapabilitySwitchState } from '@/lib/capabilitySwitches'
import { GUARDADOS_SWITCH } from '../guardadosModel'
import LegacyGuardados from './LegacyGuardados'
import GuardadosViews from '../GuardadosViews'

export default function AccountGuardadosPage() {
  const on = useCapabilitySwitchState(GUARDADOS_SWITCH)
  if (on === 'loading') return null
  return on ? <GuardadosViews /> : <LegacyGuardados />
}
