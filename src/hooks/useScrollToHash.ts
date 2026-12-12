import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'

/**
 * A link to a section of this page ("/#caracteristicas", "/privacy#cookies")
 * lands on it. The layout scrolls to the top on every route change after this
 * runs, so the jump waits a moment.
 */
export function useScrollToHash() {
  // The key changes on every navigation: a second click on the same link scrolls again.
  const { hash, key } = useLocation()
  useEffect(() => {
    if (!hash) return
    const id = window.setTimeout(() => {
      let id = hash.slice(1)
      try { id = decodeURIComponent(id) } catch { /* a malformed address: use it as written */ }
      document.getElementById(id)?.scrollIntoView({ block: 'start' })
    }, 50)
    return () => window.clearTimeout(id)
  }, [hash, key])
}
