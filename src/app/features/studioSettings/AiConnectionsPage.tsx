import { useEffect } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { Spinner } from '@/app/components/ui'
import NotFoundPage from '@/pages/NotFoundPage'
import { useAuthStore } from '@/stores/authStore'
import { useCapabilitySwitchState } from '@/lib/capabilitySwitches'
import { useAccountContext } from '@/app/features/account/accountContext'
import AjustesShell from '@/app/features/ajustes/AjustesShell'
import { AI_CONNECTIONS_SWITCH, AI_CONNECTIONS_PATH } from '@/app/features/aiHelp/aiHelpWords'
import AiLimitCard from './AiLimitCard'
import { studioAccountKey } from './studioSettingsService'
import { AI_CONNECTIONS_TITLE, STUDIO_SETTINGS_SWITCH } from './studioSettingsWords'

/**
 * Ajustes → Conexiones de IA (w-ea-conexiones). The connection list itself is IA-22; until it lands this page holds the one
 * piece Estudio IA draws on it: «Límite de gasto mensual de tus IA». Behind `aiConnections` and `estudioSettings`: off,
 * this address is Página no encontrada, as before the page existed.
 */
export default function AiConnectionsPage() {
  const aiOn = useCapabilitySwitchState(AI_CONNECTIONS_SWITCH)
  const studioOn = useCapabilitySwitchState(STUDIO_SETTINGS_SWITCH)
  const firebaseUser = useAuthStore((s) => s.firebaseUser)
  const isInitialized = useAuthStore((s) => s.isInitialized)
  const { ctx, ready } = useAccountContext()
  const location = useLocation()
  const on = aiOn === true && studioOn === true

  useEffect(() => {
    if (on) document.title = `${AI_CONNECTIONS_TITLE} - Oqupa`
  }, [on])

  if (aiOn === false || studioOn === false) return <NotFoundPage />
  if (aiOn === 'loading' || studioOn === 'loading' || !isInitialized || !ready) {
    return <div className="flex min-h-[50vh] items-center justify-center"><Spinner size="lg" /></div>
  }
  if (!firebaseUser) return <Navigate to="/app/login" state={{ from: location }} replace />

  return (
    <AjustesShell activeTo={AI_CONNECTIONS_PATH}>
      <h2 className="font-serif text-[22px] font-normal leading-[28px] text-ink">{AI_CONNECTIONS_TITLE}</h2>
      <div className="mt-4 max-w-2xl">
        <AiLimitCard uid={firebaseUser.uid} accountKey={studioAccountKey(ctx, firebaseUser.uid)} />
      </div>
    </AjustesShell>
  )
}
