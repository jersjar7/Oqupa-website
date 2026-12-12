/**
 * Tiny context that lets child pages set the dashboard Topbar's title + subtitle.
 * Usage: call `useSetPageMeta({ title, subtitle })` from inside a page component.
 */
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { AccessArea } from '@/app/features/access/people'

type PageMeta = {
  title: string
  subtitle?: string
  /**
   * Set this on a page whose access is restricted to a roster. The Topbar then
   * shows a quiet button next to the title listing who can reach the page.
   * Reads from the one access list, so it can never disagree with the guard.
   */
  accessArea?: AccessArea
}

type Ctx = {
  meta: PageMeta
  /** The address the meta belongs to; a page's own title is kept for it only. */
  pathname: string
  setMeta: (m: PageMeta) => void
}

const PageMetaContext = createContext<Ctx | null>(null)

/**
 * `fallback` is the default title for `pathname`. A page's own title (set with
 * useSetPageMeta) is remembered together with the address it was set on, so
 * it never sticks to the next page: there the default shows until that page
 * sets its own. (It used to keep the first title it was given forever — the
 * "Oqupa" on Mi perfil after Google, and "Mi perfil" on Pagos.)
 */
export function PageMetaProvider({
  children,
  pathname,
  fallback,
}: {
  children: ReactNode
  pathname: string
  fallback: PageMeta
}) {
  const [own, setOwn] = useState<{ pathname: string; meta: PageMeta } | null>(null)
  const meta = own && own.pathname === pathname ? own.meta : fallback
  const value = useMemo(
    () => ({ meta, pathname, setMeta: (m: PageMeta) => setOwn({ pathname, meta: m }) }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [own, pathname, fallback.title, fallback.subtitle, fallback.accessArea],
  )
  return <PageMetaContext.Provider value={value}>{children}</PageMetaContext.Provider>
}

export function usePageMeta(): PageMeta {
  const ctx = useContext(PageMetaContext)
  if (!ctx) throw new Error('usePageMeta must be used inside <PageMetaProvider>')
  return ctx.meta
}

/** Call this from a page to set its title + optional subtitle. */
export function useSetPageMeta(meta: PageMeta) {
  const ctx = useContext(PageMetaContext)
  useEffect(() => {
    ctx?.setMeta(meta)
    // The address is a dependency so a page that stays mounted while the
    // address changes sets its title again for the new address.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [meta.title, meta.subtitle, meta.accessArea, ctx?.pathname])
}
