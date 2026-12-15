// PUB-08: which publishing wizard opens, by the `publishWizard` switch (off on
// production). On: /publicar, and the older /app/listings/new sends there.
// Off: /publicar sends to the older wizard. Nothing moves while the switch is
// still being read.
import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { useCapabilitySwitchState } from '@/lib/capabilitySwitches'
import { PUBLICAR_SWITCH } from './wizardModel'

export function PublicarGate({ children }: { children: ReactNode }) {
  const on = useCapabilitySwitchState(PUBLICAR_SWITCH)
  if (on === 'loading') return null
  return on ? <>{children}</> : <Navigate to="/app/listings/new" replace />
}

export function OldWizardGate({ children }: { children: ReactNode }) {
  const on = useCapabilitySwitchState(PUBLICAR_SWITCH)
  const { search } = useLocation()
  if (on === 'loading') return null
  return on ? <Navigate to={`/publicar${search}`} replace /> : <>{children}</>
}
