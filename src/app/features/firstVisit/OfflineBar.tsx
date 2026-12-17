// GAP-01 (concept F81, w-offline): a computer that lost its connection keeps
// the page it was on, with one dark bar on top — «Sin conexión», «Te
// mostramos lo último que viste.», what could not be done (offlineNotice),
// and REINTENTAR. Phones keep VAR-01's own «Sin conexión» screen.
import { useEffect } from 'react'
import { WifiOff } from 'lucide-react'
import { useOfflineNotice } from './offlineNotice'

export default function OfflineBar({ onRetry, className = '' }: { onRetry: () => void; className?: string }) {
  const failure = useOfflineNotice((s) => s.failure)
  // The bar counts itself in, so a page only hands it what failed while it is
  // on the screen; what failed belongs to this spell offline, gone with it.
  useEffect(() => {
    useOfflineNotice.setState((s) => ({ bars: s.bars + 1 }))
    return () => {
      useOfflineNotice.setState((s) => ({ bars: Math.max(0, s.bars - 1) }))
      useOfflineNotice.getState().clear()
    }
  }, [])
  return (
    <div
      role="status"
      className={`flex items-center gap-3.5 rounded-[var(--radius-card)] bg-ink px-[18px] py-3.5 text-white ${className}`}
    >
      <WifiOff aria-hidden="true" className="h-[22px] w-[22px] flex-none" strokeWidth={2} />
      <div className="min-w-0 flex-1">
        <p className="font-sans text-base font-medium text-white">Sin conexión</p>
        <p className="font-sans text-sm leading-5 text-white/80">
          Te mostramos lo último que viste.{failure ? ` ${failure}` : ''}
        </p>
      </div>
      <button
        type="button"
        onClick={onRetry}
        className="inline-flex h-[46px] flex-none items-center rounded-full bg-white px-[18px] font-sans text-[13px] font-bold uppercase tracking-[1px] text-ink transition-colors hover:bg-cream focus:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-ink"
      >
        Reintentar
      </button>
    </div>
  )
}
