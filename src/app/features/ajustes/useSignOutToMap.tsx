import { useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { authService } from '@/services/authService'
import { useSignOutConfirm } from '@/app/components/SignOutConfirm'
import { accountExit } from './accountExit'

/**
 * DISC-11 (W-C9): Cerrar sesión asks first (the app's words), then returns to
 * the map with "Cerraste sesión". `before` runs first (closing a menu).
 */
export function useSignOutToMap(before?: () => void) {
  const navigate = useNavigate()
  return useSignOutConfirm(async () => {
    before?.()
    accountExit.start()
    try {
      await authService.logout()
      navigate('/explorar')
      toast.success('Cerraste sesión')
    } catch {
      accountExit.failed()
      toast.error('No pudimos cerrar tu sesión. Intenta de nuevo.')
    }
  })
}
