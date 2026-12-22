// VAR-04 — /tu behind the phoneAccount switch. Off, the address goes to the map
// (the Tú tab keeps its old destination while the switch is off).
import { Navigate } from 'react-router-dom'
import { Spinner } from '@/app/components/ui'
import TuPage from './TuPage'
import { usePhoneAccountState } from './phoneAccount'

export default function TuRoute() {
  const state = usePhoneAccountState()
  if (state === 'loading') return <div className="flex min-h-[50vh] items-center justify-center"><Spinner size="lg" /></div>
  if (state === false) return <Navigate to="/explorar" replace />
  return <TuPage />
}
