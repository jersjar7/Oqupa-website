// STU-UX-NAV — each Estudio page names itself in the browser tab («Mis proyectos · Estudio IA - Oqupa»). Set by the route, so it is
// right from the first paint and replaces whatever an earlier page (a 404, say) left there.
import { useEffect } from 'react'
import { estudioTitle } from './nav'

export function useEstudioTitle(page: string): void {
  useEffect(() => { document.title = estudioTitle(page) }, [page])
}
