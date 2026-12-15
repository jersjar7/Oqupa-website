import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'

/**
 * A link to a section of this page ("/#caracteristicas", "/privacy#cookies")
 * lands on it. The layout scrolls to the top on every route change after this
 * runs, so the jump waits a moment. It also waits for the web fonts: jumping
 * while they load lands short, because the text grows taller once they arrive
 * (Chrome on staging stopped 1,400 px above Cookies, 2026-12-15).
 */
export function useScrollToHash() {
  // The key changes on every navigation: a second click on the same link scrolls again.
  const { hash, key } = useLocation()
  useEffect(() => {
    if (!hash) return
    let cancelled = false
    const jump = () => {
      if (cancelled) return
      let id = hash.slice(1)
      try { id = decodeURIComponent(id) } catch { /* a malformed address: use it as written */ }
      document.getElementById(id)?.scrollIntoView({ block: 'start' })
    }
    const timer = window.setTimeout(() => {
      const fonts = (document as { fonts?: { ready?: Promise<unknown> } }).fonts
      if (fonts?.ready) fonts.ready.then(jump, jump)
      else jump()
    }, 50)
    return () => { cancelled = true; window.clearTimeout(timer) }
  }, [hash, key])
}
