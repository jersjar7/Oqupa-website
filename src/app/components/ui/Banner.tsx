import { useEffect, useState, type ReactNode } from 'react'
import { WifiOff } from 'lucide-react'
import Button from './Button'

interface BannerProps {
  /** `offline`: ink, leaves by itself. `action`: soft green, stays until handled. */
  tone: 'offline' | 'action'
  children: ReactNode
  action?: { label: string; onClick: () => void }
  className?: string
}

/** A line across the top of the page (UI-03, board b-w-modal). */
export default function Banner({ tone, children, action, className = '' }: BannerProps) {
  const offline = tone === 'offline'
  return (
    <div
      role={offline ? 'status' : 'region'}
      aria-label={offline ? undefined : 'Aviso'}
      className={`flex w-full flex-wrap items-center gap-x-3 gap-y-2 rounded-[14px] px-4 py-2.5 font-sans text-base ${
        offline ? 'bg-ink text-white' : 'bg-green-soft text-ink'
      } ${className}`}
    >
      {offline && <WifiOff aria-hidden="true" className="h-5 w-5 shrink-0" />}
      <span className="min-w-0 flex-1">{children}</span>
      {action && (
        <Button variant="main" size="sm" className="h-10! px-3.5! text-sm!" onClick={action.onClick}>
          {action.label}
        </Button>
      )}
    </div>
  )
}

/** Shown while the browser is offline; leaves by itself when back online. */
export function OfflineBanner({ className = '', forceShow = false }: { className?: string; forceShow?: boolean }) {
  const [offline, setOffline] = useState(() => typeof navigator !== 'undefined' && !navigator.onLine)
  useEffect(() => {
    const up = () => setOffline(false)
    const down = () => setOffline(true)
    window.addEventListener('online', up)
    window.addEventListener('offline', down)
    return () => { window.removeEventListener('online', up); window.removeEventListener('offline', down) }
  }, [])
  if (!offline && !forceShow) return null
  return <Banner tone="offline" className={className}>Sin conexión. Te mostramos lo último que viste.</Banner>
}
