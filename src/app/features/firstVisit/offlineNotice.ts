// GAP-01 (concept F81, w-offline): what could not be done while the computer
// was offline, said in the offline bar next to «Te mostramos lo último que
// viste.» One line, the newest; cleared when the bar goes.
import { create } from 'zustand'
import { fmt } from '@/app/features/analytics/words'

interface OfflineNotice {
  failure: string | null
  /** How many offline bars are on the screen (the bar counts itself in and out). */
  bars: number
  clear: () => void
}

export const useOfflineNotice = create<OfflineNotice>((set) => ({
  failure: null,
  bars: 0,
  clear: () => set({ failure: null }),
}))

const offline = () => typeof navigator !== 'undefined' && navigator.onLine === false
// The bar is a computer's (768 px and up); a phone keeps its own screen and the page's words.
const wide = () => {
  try {
    return typeof window === 'undefined' || typeof window.matchMedia !== 'function' || window.matchMedia('(min-width: 768px)').matches
  } catch {
    return true
  }
}

/**
 * Puts what failed into the offline bar — only while the browser is offline,
 * a bar is on the screen and the screen is a computer's (otherwise the page
 * says it in its own words). True when the bar took it, so the page need not
 * say it again.
 */
export function reportOfflineFailure(message: string): boolean {
  if (!offline() || !wide() || useOfflineNotice.getState().bars < 1) return false
  useOfflineNotice.setState({ failure: message })
  return true
}

/** Pausar on several ticked listings, with no connection: they stay ticked. */
export function pausedWhileOffline(n: number): string {
  return n === 1 ? 'No se pudo pausar: la propiedad sigue marcada.' : `No se pudo pausar: las ${fmt(n)} siguen marcadas.`
}
