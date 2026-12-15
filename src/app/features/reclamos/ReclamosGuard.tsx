import { Navigate } from 'react-router-dom'
import { useAuthStore } from '@/stores/authStore'
import { Spinner } from '@/app/components/ui'
// Who has the Reclamos area lives in ONE place — edit that file, not this one.
import { canAccess } from '@/app/features/access/people'

export function isReclamosEmail(email: string | undefined | null): boolean {
  return canAccess(email, 'reclamos')
}

/**
 * PUB-05: the Libro de Reclamaciones' team pages (/app/reclamos) open only for
 * the Reclamos area of people.ts. This keeps the page out of everyone else's
 * way; the lock is the server, which checks the same area (its own copy,
 * team-roster.js) on every call and logs every look. libroHojas has no client
 * rule at all.
 */
export default function ReclamosGuard({ children }: { children: React.ReactNode }) {
  const { user, isLoading, isInitialized } = useAuthStore()

  if (!isInitialized || isLoading) {
    return (
      <div className="flex flex-1 items-center justify-center">
        <Spinner size="lg" />
      </div>
    )
  }

  if (!isReclamosEmail(user?.email)) {
    return <Navigate to="/app" replace />
  }

  return <>{children}</>
}
