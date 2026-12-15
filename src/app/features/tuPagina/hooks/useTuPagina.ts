// NEG-22 — what «Tu página y QR» and «Editar página» read: the page, its feed
// and this month's numbers. Who may open them: useTuPaginaAccess.
import { useCallback, useEffect, useState } from 'react'
import type { CompanyFeed, PublicCompany } from '@/app/features/companyPages/lib/publicPages'
import { publicPagesService } from '@/app/features/companyPages/services/publicPagesService'
import { limaMonth } from '../lib/tuPagina'
import { readPageStats, type PageStats } from '../services/tuPaginaService'

export type TuPaginaData =
  | { status: 'loading' }
  | { status: 'error'; retry: () => void }
  /** The page is not public (yet): no feed, no address to show. */
  | { status: 'not_public' }
  | {
    status: 'ready'
    company: PublicCompany
    feed: CompanyFeed
    /** null: the numbers could not be read (the rest of the page still works). */
    stats: PageStats | null
    /** Replaces the company after a saved change, without reading it again. */
    setCompany: (c: PublicCompany) => void
    reload: () => void
  }

export function useTuPaginaData(inmId: string, opts: { withStats?: boolean } = {}): TuPaginaData {
  const withStats = opts.withStats !== false
  const [state, setState] = useState<Omit<Extract<TuPaginaData, { status: 'ready' }>, 'setCompany' | 'reload'> | 'loading' | 'error' | 'not_public'>('loading')
  const [attempt, setAttempt] = useState(0)
  const reload = useCallback(() => setAttempt((n) => n + 1), [])

  useEffect(() => {
    let live = true
    setState('loading')
    ;(async () => {
      const [company, feed] = await Promise.all([publicPagesService.getCompany(inmId), publicPagesService.getFeed(inmId)])
      if (!company || !feed) return 'not_public' as const
      const stats = withStats ? await readPageStats(inmId, limaMonth(Date.now())).catch(() => null) : null
      return { status: 'ready' as const, company, feed, stats }
    })()
      .then((s) => { if (live) setState(s) })
      .catch(() => { if (live) setState('error') })
    return () => { live = false }
  }, [inmId, attempt, withStats])

  const setCompany = useCallback((company: PublicCompany) => {
    setState((s) => (typeof s === 'object' ? { ...s, company } : s))
  }, [])

  if (state === 'loading') return { status: 'loading' }
  if (state === 'error') return { status: 'error', retry: reload }
  if (state === 'not_public') return { status: 'not_public' }
  return { ...state, setCompany, reload }
}

export { useTuPaginaAccess } from './useTuPaginaAccess'
