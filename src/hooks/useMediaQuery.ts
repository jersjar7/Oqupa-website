import { useState, useEffect } from 'react'

export function useMediaQuery(query: string): boolean {
  // Some test setups and old browsers have no matchMedia: then nothing matches.
  const [matches, setMatches] = useState(() => typeof window.matchMedia === 'function' && window.matchMedia(query).matches)

  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return
    const mql = window.matchMedia(query)
    const handler = (e: MediaQueryListEvent) => setMatches(e.matches)
    mql.addEventListener('change', handler)
    setMatches(mql.matches)
    return () => mql.removeEventListener('change', handler)
  }, [query])

  return matches
}

/** Returns true when viewport width >= 768px (Tailwind md breakpoint) */
export function useIsDesktop(): boolean {
  return useMediaQuery('(min-width: 768px)')
}
