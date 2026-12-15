import { useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { authService } from '@/services/authService'
import { useSignOutConfirm } from '@/app/components/SignOutConfirm'
import { accountExit } from './accountExit'
import { accountToast } from './accountToast'

/**
 * DISC-11 (W-C9): Cerrar sesión asks first (the app's words), then returns to
 * the map with "Cerraste sesión". `after` runs once signed out (closing the
 * phone menu): closing it earlier would take the confirmation it holds away
 * mid-way (review round 1, L9).
 */
export function useSignOutToMap(after?: () => void) {
  const navigate = useNavigate()
  return useSignOutConfirm(async () => {
    accountExit.start()
    try {
      await authService.logout()
      accountExit.done()
      navigate('/explorar')
      after?.()
      accountToast('Cerraste sesión')
    } catch {
      accountExit.failed()
      toast.error('No pudimos cerrar tu sesión. Intenta de nuevo.')
    }
  })
}
