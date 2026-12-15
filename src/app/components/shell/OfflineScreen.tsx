import { useEffect, useState } from 'react'
import EmptyState from '@/app/components/ui/EmptyState'

/**
 * True once the connection drops after the page has loaded, until the person
 * taps REINTENTAR with the connection back (or it comes back by itself).
 * If the very first load fails, the browser shows its own offline page; ours
 * exists only once the site is open (concept m-w-offline).
 */
export function useLostConnection(): { lost: boolean; retry: () => boolean } {
  const [lost, setLost] = useState(false)
  useEffect(() => {
    const down = () => setLost(true)
    const up = () => setLost(false)
    window.addEventListener('offline', down)
    window.addEventListener('online', up)
    return () => {
      window.removeEventListener('offline', down)
      window.removeEventListener('online', up)
    }
  }, [])
  const retry = () => {
    const back = typeof navigator === 'undefined' || navigator.onLine !== false
    if (back) setLost(false)
    return back
  }
  return { lost, retry }
}

/**
 * VAR-01 — "Sin conexión" at phone width: one sentence and REINTENTAR, with
 * the header and tab bar kept (they belong to the Layout, which draws this
 * in place of the page).
 */
export default function OfflineScreen({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="flex min-h-[70vh] items-start justify-center px-7 pt-[150px] pb-10">
      <EmptyState
        icon="offline"
        title="Sin conexión"
        titleAs="h1"
        line="Revisa tu internet e inténtalo de nuevo."
        action={{ label: 'Reintentar', onClick: onRetry }}
      />
    </div>
  )
}
