// PUB-14 — whether Mis propiedades shows the table. Two server switches
// (config/capabilities): `misPropiedadesTable` for the page itself, and
// `commandGateway`, which every status change in it goes through. Both off on
// production, so the cards stay there. 'loading' until the switches are read,
// so the page never flashes the cards before the table.
import { useCapabilitySwitchState } from '@/lib/capabilitySwitches'
import { COMMAND_GATEWAY_SWITCH } from '@/app/features/listings/editListingSave'
import { MIS_PROPIEDADES_TABLE_SWITCH } from './ownerTable'

export function useMisPropiedadesTable(): boolean | 'loading' {
  const table = useCapabilitySwitchState(MIS_PROPIEDADES_TABLE_SWITCH)
  const gateway = useCapabilitySwitchState(COMMAND_GATEWAY_SWITCH)
  if (table === 'loading' || gateway === 'loading') return 'loading'
  return table && gateway
}
