// DISC-25 — loads an inmobiliaria's public page from its address.
//
// `oqupa.com/<slug>` reads `slugs/<slug>`: an asesor's address goes to
// `/a/<slug>`, a retired or unknown one is "not found", an old address of a
// renamed page goes to the current one. `/inmobiliaria/<id>` goes to the
// page's address when it has one. The page itself comes from the
// inmobiliaria's own document and its feed, never from anything in the link.
import { useCallback, useEffect, useState } from 'react'
import { useCapabilitySwitchState } from '@/lib/capabilitySwitches'
import type { ListingWithProperty } from '@/types/explore'
import { companyPath, teamOf, type AsesorProfile, type CompanyFeed, type PublicCompany } from '../lib/publicPages'
import { publicPagesService } from '../services/publicPagesService'

export type CompanyRoute = { slug: string } | { inmId: string }

export type CompanyPageState =
  | { status: 'loading' }
  /**
   * `gone` (PRO-11): the address still points at an inmobiliaria whose page
   * is not public any more (it closed). Only the `oqupa.com/<slug>` form can
   * tell; the id form cannot.
   */
  | { status: 'not_found'; gone?: 'inmobiliaria' }
  | { status: 'error'; retry: () => void }
  /** Go here instead (replace): the current address, or an asesor's profile. */
  | { status: 'redirect'; to: string }
  | {
    status: 'ready'
    company: PublicCompany
    feed: CompanyFeed
    items: ListingWithProperty[]
    /** Only with the Negocio extras; null while it loads. */
    team: AsesorProfile[] | null
  }

export function useCompanyPage(route: CompanyRoute, opts: { withTeam?: boolean; canonical?: boolean } = {}): CompanyPageState {
  const on = useCapabilitySwitchState('companyPages')
  const key = 'slug' in route ? `s:${route.slug}` : `i:${route.inmId}`
  const withTeam = opts.withTeam !== false
  const canonical = opts.canonical !== false
  const [state, setState] = useState<CompanyPageState>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)
  const retry = useCallback(() => setAttempt((n) => n + 1), [])

  useEffect(() => {
    if (on === 'loading') return
    if (!on) { setState({ status: 'not_found' }); return }
    let live = true
    setState({ status: 'loading' })
    ;(async () => {
      let inmId: string
      if ('slug' in route) {
        const rec = await publicPagesService.resolveSlug(route.slug)
        // A retired address (its person deleted the account) stays "not found"
        // (spec 03 §1.3/§4.2): it is made from a name, so «ya no está» would
        // confirm that person had an account.
        if (!rec || !rec.targetId) return { status: 'not_found' } as const
        if (rec.kind === 'asesor') return { status: 'redirect', to: `/a/${route.slug}` } as const
        inmId = rec.targetId
      } else {
        inmId = route.inmId
      }
      const [company, feed] = await Promise.all([publicPagesService.getCompany(inmId), publicPagesService.getFeed(inmId)])
      if (!company && 'slug' in route) return { status: 'not_found', gone: 'inmobiliaria' } as const
      if (!company || !feed) return { status: 'not_found' } as const
      // Always the page's own current address (an old one, or the id form).
      const here = 'slug' in route ? `/${route.slug}` : `/inmobiliaria/${route.inmId}`
      if (canonical && companyPath(company) !== here) return { status: 'redirect', to: companyPath(company) } as const
      const items = await publicPagesService.getCompanyListings(inmId, feed.listingIds)
      return { status: 'ready', company, feed, items, team: feed.extras && withTeam ? null : [] } as const
    })()
      .then(async (s) => {
        if (!live) return
        setState(s)
        if (s.status !== 'ready' || s.team !== null) return
        // Su equipo: the asesores in charge of its listings whose profile names this inmobiliaria.
        const uids = s.items.map((i) => i.listing.representationUid)
        const profiles = await publicPagesService.getProfiles(uids.filter((u): u is string => !!u)).catch(() => new Map())
        if (live) setState({ ...s, team: teamOf(s.company.id, uids, profiles) })
      })
      .catch(() => { if (live) setState({ status: 'error', retry }) })
    return () => { live = false }
    // `key` stands for the route.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [on, key, attempt, withTeam, canonical, retry])

  return state
}
