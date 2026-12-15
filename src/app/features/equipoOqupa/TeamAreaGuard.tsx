import { Navigate } from 'react-router-dom'
import { useAuthStore } from '@/stores/authStore'
import { Spinner } from '@/app/components/ui'
// Who holds which area lives in ONE place — edit that file, not this one.
import { canAccess, type AccessArea } from '@/app/features/access/people'
import { teamAreasOf } from './opsWords'

/** True when the email holds any team tools area (identity … sales). */
export function hasTeamArea(email: string | undefined | null): boolean {
  return teamAreasOf(email).length > 0
}

/**
 * PUB-28: the team home's pages open only for someone with a team area of
 * people.ts — or, given `area`, that one area (Accesos: Supervisión). This
 * keeps the pages out of everyone else's way; the lock is the server, which
 * checks its own copy on every call and logs every look. The case page has no
 * guard on purpose, so a try by address reaches the server and is logged.
 */
export default function TeamAreaGuard({ area, children }: { area?: AccessArea; children: React.ReactNode }) {
  const { user, isLoading, isInitialized } = useAuthStore()

  if (!isInitialized || isLoading) {
    return (
      <div className="flex flex-1 items-center justify-center">
        <Spinner size="lg" />
      </div>
    )
  }

  const allowed = area ? canAccess(user?.email, area) : hasTeamArea(user?.email)
  if (!allowed) return <Navigate to="/app" replace />
  return <>{children}</>
}
