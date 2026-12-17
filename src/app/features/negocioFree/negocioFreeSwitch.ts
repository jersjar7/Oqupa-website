// PRO-14 — the website's Negocio without the plan, part 1 (concept batch C):
// an independent asesor's side menu and Resumen (F45), Visitas with none yet
// (F50), and the logo and cover crop with the too-small and failed states
// (F56–F59). Behind `webNegocioFree` in config/capabilities, on only when
// literally `true`; off, every screen is exactly as before.
//
// Who is independent comes from NEG-13's account context (a verified asesor
// who is not a member; read only while `inmobiliarias` is on). This decides
// what is SHOWN; every read is checked again by the server and the rules.
import { useCapabilitySwitchState } from '@/lib/capabilitySwitches'
import { useAccountContext } from '@/app/features/account/accountContext'
import { useViewAsOrSelf } from '@/app/components/shell/viewAsContext'

import { NEGOCIO_FREE_SWITCH } from './negocioFreeWords'

export { NEGOCIO_FREE_SWITCH }

/** The switch alone (Visitas and the crop are for everyone who reaches them). */
export function useNegocioFreeSwitch(): boolean | 'loading' {
  return useCapabilitySwitchState(NEGOCIO_FREE_SWITCH)
}

/** An independent asesor's Negocio: 'on' only with the switch on and the account read as independent. */
export function useIndepNegocio(): 'loading' | 'off' | 'on' {
  const on = useCapabilitySwitchState(NEGOCIO_FREE_SWITCH)
  const { ctx, settled } = useAccountContext()
  const viewAs = useViewAsOrSelf()
  if (on === 'loading') return 'loading'
  if (!on || viewAs !== 'self') return 'off'
  if (!settled) return 'loading'
  return ctx?.kind === 'independent' ? 'on' : 'off'
}
