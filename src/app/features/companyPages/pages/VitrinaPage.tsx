// DISC-25 — Modo vitrina (concept w-vitrina, B15): the office TV shows the
// inmobiliaria's map and goes through its listings one by one, each with a
// QR to take it on the phone. A Negocio extra (feed.extras); without it the
// address shows the page instead.
//
// Built to run unattended for hours: one timer, the feed re-read every
// 10 minutes (a failed read keeps what is on screen), the screen kept awake
// where the browser allows it, the pointer hidden, and a full reload every
// 6 hours between two listings to start clean. The QR is always this site's
// own listing page for an id the feed names — never an address from data.
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Navigate, useParams } from 'react-router-dom'
import NotFoundPage from '@/pages/NotFoundPage'
import Avatar from '@/app/components/ui/Avatar'
import DestacadoBadge from '@/app/components/ui/DestacadoBadge'
import { listingFacts } from '@/app/components/ui/ListingTile'
import { explorarTile } from '@/lib/map/explorar'
import { fullSize, profilePhoto } from '@/lib/imageUrl'
import type { ListingWithProperty } from '@/types/explore'
import QrCode from '../components/QrCode'
import { useCompanyPage } from '../hooks/useCompanyPage'
import { companyPath, initialsName, propertiesWord, siteOrigin, vitrinaQrText, type PublicCompany, type VitrinaShow } from '../lib/publicPages'
import { publicPagesService } from '../services/publicPagesService'
import { boundsOf } from '../lib/mapBounds'

const ExploreMap = lazy(() => import('@/components/explore/ExploreMap'))

export const VITRINA_SLIDE_MS = 12_000
export const VITRINA_REFRESH_MS = 10 * 60_000
export const VITRINA_RELOAD_MS = 6 * 60 * 60_000
const MAX_DOTS = 12

/** The listings Modo vitrina goes through: the feed's vitrina ids, in its order, that are on the page. */
export function vitrinaItems(items: ListingWithProperty[], vitrinaIds: readonly string[]): ListingWithProperty[] {
  const byId = new Map(items.map((i) => [i.listing.id, i]))
  return vitrinaIds.map((id) => byId.get(id)).filter((i): i is ListingWithProperty => !!i)
}

/** What the settings' «Mostrar» keeps: all of them, or only those for sale / for rent. */
export function vitrinaShown(items: ListingWithProperty[], show: VitrinaShow): ListingWithProperty[] {
  return show === 'todas' ? items : items.filter((i) => i.listing.operationType === show)
}

/** "Casa en El Chipe": the type word and the public place (district), never the street of a hidden address. */
function titleOf(item: ListingWithProperty): string {
  const tile = explorarTile(item)
  const place = item.property.location?.distrito
  return place ? `${tile.typeLabel} en ${place}` : tile.typeLabel
}

export default function VitrinaPage() {
  const { inmId = '' } = useParams()
  // Its address is /inmobiliaria/<id>/vitrina: no move to the page's slug.
  const page = useCompanyPage({ inmId }, { withTeam: false, canonical: false })
  if (page.status === 'loading') return <div className="h-dvh w-full bg-background" aria-busy="true" />
  if (page.status === 'not_found') return <NotFoundPage />
  if (page.status === 'error') return <VitrinaRetry onRetry={page.retry} />
  if (page.status === 'redirect') return <Navigate to={page.to} replace />
  // Without the Negocio extras, or switched off in «Tu página y QR», the address shows the page instead.
  if (!page.feed.extras || !page.company.vitrina.on) return <Navigate to={companyPath(page.company)} replace />
  const { show, seconds } = page.company.vitrina
  return (
    <Vitrina
      company={page.company}
      initial={vitrinaShown(vitrinaItems(page.items, page.feed.vitrinaIds), show)}
      listingCount={page.feed.listingCount}
      show={show}
      slideMs={seconds * 1000}
    />
  )
}

function VitrinaRetry({ onRetry }: { onRetry: () => void }) {
  // A TV has nobody to press a button: try again on its own.
  useEffect(() => {
    const t = window.setTimeout(onRetry, 30_000)
    return () => window.clearTimeout(t)
  }, [onRetry])
  return (
    <div className="flex h-dvh w-full items-center justify-center bg-background px-8 text-center">
      <p className="font-serif text-[28px] text-ink">Sin conexión. Volvemos a intentar en unos segundos…</p>
    </div>
  )
}

function useWakeLock() {
  useEffect(() => {
    type Sentinel = { release: () => Promise<void> }
    const nav = navigator as Navigator & { wakeLock?: { request: (t: 'screen') => Promise<Sentinel> } }
    let sentinel: Sentinel | null = null
    const take = () => { nav.wakeLock?.request('screen').then((s) => { sentinel = s }).catch(() => {}) }
    const again = () => { if (document.visibilityState === 'visible') take() }
    take()
    document.addEventListener('visibilitychange', again)
    return () => {
      document.removeEventListener('visibilitychange', again)
      sentinel?.release().catch(() => {})
    }
  }, [])
}

function Vitrina({ company, initial, listingCount, show = 'todas', slideMs = VITRINA_SLIDE_MS }: {
  company: PublicCompany; initial: ListingWithProperty[]; listingCount: number; show?: VitrinaShow; slideMs?: number
}) {
  const origin = siteOrigin()
  const [items, setItems] = useState(initial)
  const [count, setCount] = useState(listingCount)
  const [index, setIndex] = useState(0)
  const startedAt = useRef(Date.now())
  useWakeLock()

  useEffect(() => {
    document.title = `${company.name} · Modo vitrina`
  }, [company.name])

  // The feed again every 10 minutes; a failed read keeps the screen as it is.
  useEffect(() => {
    const t = window.setInterval(() => {
      ;(async () => {
        const feed = await publicPagesService.getFeed(company.id)
        if (!feed) return
        const fresh = vitrinaShown(vitrinaItems(await publicPagesService.getCompanyListings(company.id, feed.listingIds), feed.vitrinaIds), show)
        setItems(fresh)
        setCount(feed.listingCount)
      })().catch(() => {})
    }, VITRINA_REFRESH_MS)
    return () => window.clearInterval(t)
  }, [company.id, show])

  const advance = useCallback(() => {
    if (Date.now() - startedAt.current > VITRINA_RELOAD_MS) { window.location.reload(); return }
    setIndex((i) => i + 1)
  }, [])
  useEffect(() => {
    const t = window.setInterval(advance, slideMs)
    return () => window.clearInterval(t)
  }, [advance, slideMs])

  const current = items.length > 0 ? items[index % items.length] : null
  const currentId = current?.listing.id ?? null

  const qr = currentId ? vitrinaQrText(origin, currentId) : null
  const photoRef = current?.property.media?.photoKeys?.[0] ?? current?.property.media?.propertyPhotoUrls?.[0]
  const tile = current ? explorarTile(current) : null
  const dots = Math.min(items.length, MAX_DOTS)
  const dotOn = items.length > 0 ? index % items.length % dots : 0
  const noop = useMemo(() => () => {}, [])
  // All of them in view; the one on screen is the lit pin.
  const [bounds] = useState(() => boundsOf(initial))

  return (
    <div className="flex h-dvh w-full cursor-none overflow-hidden bg-background" data-testid="vitrina">
      <div className="relative min-w-0 flex-1">
        <Suspense fallback={null}>
          <ExploreMap
            items={items}
            selectedId={currentId}
            hoveredId={null}
            onSelect={noop}
            onHover={noop}
            showPreviewCard={false}
            isVenta={current?.listing.operationType !== 'alquiler'}
            emphasizedId={currentId}
            ownBounds={bounds}
          />
        </Suspense>
      </div>
      <aside className="flex w-[36%] min-w-[340px] max-w-[640px] flex-col gap-[2.2vh] overflow-hidden bg-background p-[3vh]">
        <div className="flex items-center gap-3">
          <Avatar name={initialsName(company.name)} photoUrl={company.logoKey ? profilePhoto(company.logoKey) : undefined} size={52} square />
          <div className="min-w-0">
            <p className="truncate font-serif text-[clamp(22px,3vh,40px)] leading-tight text-ink">{company.name}</p>
            <p className="font-sans text-[clamp(15px,2.4vh,30px)] text-ink-secondary">{propertiesWord(count)} en Oqupa</p>
          </div>
        </div>
        {current && tile ? (
          <>
            <div className="relative min-h-0 w-full flex-1 overflow-hidden rounded-card bg-surface-muted shadow-card">
              {photoRef && <img key={currentId} src={fullSize(photoRef)} alt="" className="h-full w-full object-cover" />}
              {tile.destacado && <div className="absolute left-[1.5vh] top-[1.5vh] origin-top-left scale-[1.6]"><DestacadoBadge /></div>}
            </div>
            <div>
              <p className="font-serif text-[clamp(34px,6vh,80px)] leading-none text-secondary">{tile.price}</p>
              <p className="mt-[1vh] font-serif text-[clamp(22px,3.6vh,46px)] leading-tight text-ink">{titleOf(current)}</p>
              <p className="mt-1 font-sans text-[clamp(16px,2.6vh,34px)] text-ink-secondary">{listingFacts(tile)}</p>
            </div>
            <div className="flex flex-none gap-1.5" aria-hidden="true">
              {Array.from({ length: dots }, (_, i) => (
                <span key={i} className={`h-[0.6vh] min-h-1 flex-1 rounded-full ${i === dotOn ? 'bg-secondary' : 'bg-border'}`} />
              ))}
            </div>
            {qr && (
              <div className="flex flex-none items-center gap-[2vh] rounded-card bg-white p-[2vh] shadow-card">
                <QrCode text={qr} label="Código QR de esta propiedad" className="h-[clamp(120px,19vh,260px)] w-[clamp(120px,19vh,260px)]" />
                <div>
                  <p className="font-sans text-[clamp(18px,3vh,40px)] font-medium text-ink">Llévatela en tu celular</p>
                  <p className="mt-1 font-sans text-[clamp(15px,2.4vh,30px)] text-ink-secondary">Escanea para verla en tu celular.</p>
                </div>
              </div>
            )}
          </>
        ) : (
          <p className="font-serif text-[clamp(22px,3vh,34px)] text-ink">Pronto verás aquí las propiedades de {company.name}.</p>
        )}
      </aside>
    </div>
  )
}
