// ASI-18 (J42) — the menu's Asistente for an admin who is not an asesor: `locked` while no one on her Negocio team holds la
// asistente (and she can be bought: `asistenteBilling`), `open` once someone does (and she is running: `asistente`).
// Read from the allocation copies the admin may read; a failed read is «not known»: nothing is shown.
import { useEffect, useState } from 'react'
import { useCapabilitySwitch } from '@/lib/capabilitySwitches'
import { readAsistenteHolders } from '@/app/features/negocioAsistente/holders'
import { readEndingHolders } from '@/app/features/negocioAsistente/allocations'
import { ASISTENTE_BILLING_SWITCH } from '@/app/features/negocioAsistente/switches'

export function useAsistenteAdminNav(inmId: string | null, runningOn: boolean): 'locked' | 'open' | null {
  const sellOn = useCapabilitySwitch(ASISTENTE_BILLING_SWITCH)
  const [state, setState] = useState<{ inmId: string; held: boolean } | null>(null)
  useEffect(() => {
    if (!inmId || !sellOn) return
    let live = true
    void Promise.all([readAsistenteHolders(inmId), readEndingHolders(inmId)]).then(([active, ending]) => {
      if (live) setState({ inmId, held: active.length + ending.length > 0 })
    })
    return () => { live = false }
  }, [inmId, sellOn])
  if (!inmId || !sellOn || !state || state.inmId !== inmId) return null
  if (state.held) return runningOn ? 'open' : null
  return 'locked'
}
