// DISC-33 — Guardados with its two views as one control (concept w-guardados,
// w-x-saved, w-guardempty, w-guardempty-quiet, w-saved-empty): Propiedades (the
// saved houses; the heart takes one out, with Deshacer) and Siguiendo (who she
// follows, and what is new from them). No saved searches (ADR-085).
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ChevronRight, CircleAlert, Heart, Plus, Users } from 'lucide-react'
import { useAuthStore } from '@/stores/authStore'
import { useFavoritesStore } from '@/stores/favoritesStore'
import { useListListings } from '@/hooks/useListListings'
import { useSetPageMeta } from '@/app/components/shell/pageMetaContext'
import Avatar from '@/app/components/ui/Avatar'
import ListingTile, { ListingTileSkeleton } from '@/app/components/ui/ListingTile'
import SegmentedControl from '@/app/components/ui/SegmentedControl'
import { FOCUS_RING } from '@/app/components/ui/states'
import SaveButton from '@/components/lists/SaveButton'
import { usePhoneDirectory } from '@/app/features/phoneDirectory/phoneDirectory'
import { explorarTile } from '@/lib/map/explorar'
import { profilePhoto } from '@/lib/imageUrl'
import type { ListingWithProperty } from '@/types/explore'
import {
  agoLabel, isNuevo, newCountOf, newLine, quietLine, sourceHref,
  type Feed, type FeedItem, type FeedSource, type GuardadosView,
} from './guardadosModel'
import { FEED_FAILED, readFeed } from './guardadosService'

const PILL = 'inline-flex h-12 items-center justify-center rounded-full bg-secondary px-6 font-sans text-sm font-bold uppercase tracking-[1px] text-white transition-opacity hover:opacity-90'
const GRID = 'grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4'
// VAR-16 (m-w-guardados): two columns of small cards on a phone.
const GRID_PHONE = 'grid grid-cols-2 gap-3'
const photoOf = (s: FeedSource) => (s.photoKey ? profilePhoto(s.photoKey) : undefined)

function Empty({ icon, title, line, to, action }: { icon: React.ReactNode; title: string; line: string; to: string; action: string }) {
  return (
    <div className="flex flex-col items-center px-4 py-16 text-center">
      {icon}
      <h2 className="mt-5 font-serif text-[24px] font-normal leading-8 text-ink">{title}</h2>
      <p className="mt-2 max-w-[440px] font-sans text-base text-ink-secondary">{line}</p>
      <Link to={to} className={`mt-6 ${PILL} ${FOCUS_RING}`}>{action}</Link>
    </div>
  )
}

// C92 / L130: the failed card. A computer gets one wide row; a phone gets the
// icon circle, the line and Reintentar, centred.
function LoadFailed({ text, onRetry, phone }: { text: string; onRetry: () => void; phone: boolean }) {
  const retry = (
    <button type="button" onClick={onRetry}
      className="min-h-11 shrink-0 rounded-full border-[1.5px] border-secondary px-6 font-sans text-xs font-bold uppercase tracking-[1px] text-secondary">Reintentar</button>
  )
  if (phone) {
    return (
      <div data-testid="load-failed" className="flex flex-col items-center px-4 py-12 text-center">
        <span aria-hidden="true" className="flex size-[56px] items-center justify-center rounded-full bg-secondary/10 text-secondary"><CircleAlert className="size-7" strokeWidth={1.8} /></span>
        <p className="mt-4 max-w-[280px] font-sans text-sm text-ink">{text}</p>
        <div className="mt-4">{retry}</div>
      </div>
    )
  }
  return (
    <div data-testid="load-failed" role="alert" className="flex items-center gap-3 rounded-card bg-white p-3 shadow-card">
      <span aria-hidden="true" className="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-error/10 text-error"><CircleAlert className="size-5" strokeWidth={1.8} /></span>
      <p className="min-w-0 flex-1 font-sans text-sm text-ink">{text}</p>
      {retry}
    </div>
  )
}

const iconCircle = (child: React.ReactNode) => (
  <span aria-hidden="true" className="flex size-[88px] items-center justify-center rounded-full bg-secondary/10 text-secondary">{child}</span>
)

function SavedTile({ item, phone }: { item: ListingWithProperty; phone?: boolean }) {
  const tile = explorarTile(item)
  return (
    <div className="relative" data-testid="saved-tile">
      <ListingTile listing={tile} className="h-full" compact={phone} photoClassName={phone ? 'h-[132px]' : undefined} />
      <SaveButton listingId={item.listing.id} variant="plain" savedTone="green" className={`absolute right-2 top-2 z-10 h-[38px]! w-[38px]! bg-white shadow-card ${phone ? "before:absolute before:-inset-[3px] before:content-['']" : ''}`} />
    </div>
  )
}

type Loaded = ReturnType<typeof useListListings>

function Propiedades({ uid, ids, loaded, phone }: { uid: string; ids: string[]; loaded: Loaded; phone: boolean }) {
  const grid = phone ? GRID_PHONE : GRID
  const loading = useFavoritesStore((s) => s.isLoading)
  const loadFailed = useFavoritesStore((s) => s.loadFailed)
  const { items, isLoading, failedIds = [], retry } = loaded
  const couldNotLoad = !isLoading && items.length === 0 && failedIds.length > 0

  if (loadFailed || couldNotLoad) {
    return <LoadFailed phone={phone}
      text={loadFailed ? 'No pudimos cargar tus guardados. Vuelve a intentarlo.' : 'Sin conexión. Revisa tu internet y vuelve a intentarlo.'}
      onRetry={loadFailed ? () => useFavoritesStore.getState().initialize(uid) : retry} />
  }
  if (loading || (isLoading && items.length === 0)) {
    return <div className={grid}>{[0, 1, 2, 3].map((i) => <ListingTileSkeleton key={i} />)}</div>
  }
  if (ids.length === 0) {
    return <Empty icon={iconCircle(<Heart className="size-10" strokeWidth={1.8} />)} title="Aún no tienes guardados" line="Toca el corazón en las propiedades que te gusten." to="/explorar" action="Ver el mapa" />
  }
  return <div className={grid}>{items.map((it) => <SavedTile key={it.listing.id} item={it} phone={phone} />)}</div>
}

function SourceMark({ s, size }: { s: FeedSource; size: number }) {
  return <Avatar name={s.name} photoUrl={photoOf(s)} size={size} square={s.kind === 'inmobiliaria'} className="font-serif" />
}

const sourceCount = (n: number) => (n === 1 ? 'Sigues a 1 cuenta' : `Sigues a ${n} cuentas`)

// L129: «Sigues a 3 cuentas», their faces, then what is new in two columns.
function SiguiendoPhone({ feed, rows, now, loading }: { feed: Feed; rows: { f: FeedItem; item: ListingWithProperty }[]; now: number; loading: boolean }) {
  return (
    <div>
      <h2 className="font-sans text-sm text-ink-secondary">{sourceCount(feed.sources.length)}</h2>
      <ul className="mt-3 flex gap-4 overflow-x-auto" aria-label="Sigues a">
        {feed.sources.map((s) => {
          const href = sourceHref(s)
          const body = (<><SourceMark s={s} size={52} /><span className="mt-1 block w-[84px] truncate text-center font-sans text-xs text-ink-secondary">{s.name}</span></>)
          return <li key={s.key} className="shrink-0">{href ? <Link to={href} className={`flex flex-col items-center rounded-[12px] ${FOCUS_RING}`}>{body}</Link> : <div className="flex flex-col items-center">{body}</div>}</li>
        })}
      </ul>
      <h3 className="mt-5 font-sans text-xs font-medium uppercase tracking-[1px] text-ink-secondary">Nuevas de quienes sigues</h3>
      {loading
        ? <div className={`mt-3 ${GRID_PHONE}`}>{[0, 1].map((i) => <ListingTileSkeleton key={i} />)}</div>
        : (
          <ul className={`mt-3 ${GRID_PHONE}`}>
            {rows.map(({ f, item }) => (
              <li key={f.listingId} className="min-w-0">
                <div className="relative" data-testid="siguiendo-tile">
                  <ListingTile listing={{ ...explorarTile(item), destacado: f.boosted }} badge={isNuevo(f.publishedAt, now) ? 'Nuevo' : undefined} className="h-full" compact photoClassName="h-[132px]" />
                  <SaveButton listingId={item.listing.id} variant="plain" savedTone="green" className="absolute right-2 top-2 z-10 h-[38px]! w-[38px]! bg-white shadow-card before:absolute before:-inset-[3px] before:content-['']" />
                </div>
              </li>
            ))}
          </ul>
        )}
    </div>
  )
}

function SiguiendoSkeleton({ phone }: { phone: boolean }) {
  const bar = 'rounded-md bg-surface-strong'
  const dot = 'rounded-full bg-surface-strong'
  if (phone) {
    return (
      <div aria-hidden="true" data-testid="siguiendo-skeleton-sources">
        <div className={`h-3 w-28 ${bar}`} />
        <div className="mt-3 flex gap-4">{[0, 1, 2].map((i) => <div key={i} className="flex flex-col items-center gap-2"><div className={`size-[52px] ${dot}`} /><div className={`h-2.5 w-14 ${bar}`} /></div>)}</div>
        <div className={`mt-5 h-3 w-40 ${bar}`} />
        <div className={`mt-3 ${GRID_PHONE}`}>{[0, 1].map((i) => <ListingTileSkeleton key={i} />)}</div>
      </div>
    )
  }
  return (
    <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
      <aside aria-hidden="true" data-testid="siguiendo-skeleton-sources" className="w-full shrink-0 rounded-card bg-white p-5 shadow-card lg:w-[360px]">
        {[0, 1, 2].map((i) => (
          <div key={i} className="flex items-center gap-3 py-3">
            <div className={`size-[52px] shrink-0 ${dot}`} />
            <div className="flex-1"><div className={`h-3.5 w-3/5 ${bar}`} /><div className={`mt-2 h-3 w-2/5 opacity-60 ${bar}`} /></div>
          </div>
        ))}
      </aside>
      <div className="min-w-0 flex-1 grid gap-x-4 gap-y-6 sm:grid-cols-2 xl:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <div key={i}><div className={`mb-2 h-3 w-1/2 ${bar}`} /><ListingTileSkeleton /></div>
        ))}
      </div>
    </div>
  )
}

function SiguiendoList({ feed, phone }: { feed: Feed; phone: boolean }) {
  const [now] = useState(() => Date.now())
  const ids = useMemo(() => feed.items.map((i) => i.listingId), [feed])
  const { items: loaded, isLoading } = useListListings(ids)
  const byId = useMemo(() => new Map(loaded.map((l) => [l.listing.id, l])), [loaded])
  const sourceByKey = useMemo(() => new Map(feed.sources.map((s) => [s.key, s])), [feed])
  const rows = feed.items
    .map((f: FeedItem) => ({ f, item: byId.get(f.listingId), src: sourceByKey.get(f.source.key) }))
    .filter((r): r is { f: FeedItem; item: ListingWithProperty; src: FeedSource | undefined } => !!r.item)

  if (phone) return <SiguiendoPhone feed={feed} rows={rows} now={now} loading={isLoading && rows.length === 0} />
  return (
    <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
      <aside className="w-full shrink-0 rounded-card bg-white p-5 shadow-card lg:w-[360px]" aria-label="Sigues a">
        <h2 className="font-sans text-sm font-medium uppercase tracking-[1px] text-ink-secondary">Sigues a</h2>
        <ul className="mt-2">
          {feed.sources.map((s) => {
            const href = sourceHref(s)
            const body = (
              <>
                <SourceMark s={s} size={52} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-sans text-[17px] font-medium leading-6 text-ink">{s.name}</span>
                  <span className="block text-[15px] leading-5 text-ink-secondary">{newLine(newCountOf(feed.items, s.key))}</span>
                </span>
                {href && <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-ink-secondary" />}
              </>
            )
            return (
              <li key={s.key} className="border-b border-border/70 last:border-0">
                {href
                  ? <Link to={href} className={`flex items-center gap-3 rounded-[12px] py-3 ${FOCUS_RING}`}>{body}</Link>
                  : <div className="flex items-center gap-3 py-3">{body}</div>}
              </li>
            )
          })}
        </ul>
        <Link to="/inmobiliarias" className={`mt-2 flex items-center gap-3 rounded-[12px] py-2 ${FOCUS_RING}`}>
          <span aria-hidden="true" className="flex size-[34px] items-center justify-center rounded-[10px] bg-secondary/10 text-secondary"><Plus className="size-5" /></span>
          <span className="font-sans text-[17px] font-medium text-secondary">Buscar inmobiliarias</span>
        </Link>
      </aside>
      <div className="min-w-0 flex-1">
        <p className="font-sans text-base text-ink-secondary">Lo nuevo de quienes sigues, lo más reciente primero</p>
        {isLoading && rows.length === 0
          ? <div className="mt-3 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{[0, 1, 2].map((i) => <ListingTileSkeleton key={i} />)}</div>
          : (
            <ul className="mt-3 grid gap-x-4 gap-y-6 sm:grid-cols-2 xl:grid-cols-3">
              {rows.map(({ f, item, src }) => {
                const tile = explorarTile(item)
                return (
                  <li key={f.listingId} className="min-w-0">
                    {src && (
                      <p className="mb-2 flex min-w-0 items-start gap-2 font-sans text-[14px] leading-6 text-ink-secondary">
                        <span className="shrink-0"><SourceMark s={src} size={24} /></span>
                        <span className="flex min-w-0 whitespace-nowrap"><span className="min-w-0 truncate font-medium text-ink">{src.name}</span><span className="shrink-0">&nbsp;publicó · {agoLabel(f.publishedAt, now)}</span></span>
                      </p>
                    )}
                    <div className="relative" data-testid="siguiendo-tile">
                      <ListingTile listing={{ ...tile, destacado: f.boosted || tile.destacado }}
                        badge={isNuevo(f.publishedAt, now) ? 'Nuevo' : undefined}
                        by={src ? { name: src.name, photoUrl: photoOf(src), company: src.kind === 'inmobiliaria' } : undefined}
                        className="h-full" />
                      <SaveButton listingId={item.listing.id} variant="plain" savedTone="green" className="absolute right-2 top-2 z-10 h-[38px]! w-[38px]! bg-white shadow-card" />
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
      </div>
    </div>
  )
}

function Siguiendo({ feed, failed, retry, phone }: { feed: Feed | null; failed: boolean; retry: () => void; phone: boolean }) {
  if (failed) return <LoadFailed phone={phone} text={FEED_FAILED} onRetry={retry} />
  if (!feed) return <SiguiendoSkeleton phone={phone} />
  if (!feed.following || feed.sources.length === 0) {
    return <Empty icon={iconCircle(<Users className="size-10" strokeWidth={1.8} />)} title="Todavía no sigues a nadie"
      line="Sigue a una inmobiliaria o a un asesor y sus propiedades nuevas aparecerán aquí, la más reciente primero." to="/inmobiliarias" action="Ver inmobiliarias" />
  }
  if (feed.items.length === 0) {
    const faces = feed.sources.slice(0, feed.sources.length >= 3 ? 3 : 2)
    return <Empty
      icon={<span aria-hidden="true" data-testid="quiet-faces" className="flex items-center">{faces.map((s, i) => (
        <span key={s.key} className={i > 0 ? '-ml-2 rounded-full ring-4 ring-background' : ''}><SourceMark s={s} size={64} /></span>))}</span>}
      title="Nada nuevo por ahora" line={quietLine(feed.sources)} to="/inmobiliarias" action="Ver inmobiliarias" />
  }
  return <SiguiendoList feed={feed} phone={phone} />
}

export default function GuardadosViews() {
  useSetPageMeta({ title: 'Guardados' })
  const firebaseUser = useAuthStore((s) => s.firebaseUser)
  const ids = useFavoritesStore((s) => s.ids)
  const loaded = useListListings(ids)
  const [params, setParams] = useSearchParams()
  const view: GuardadosView = params.get('vista') === 'siguiendo' ? 'siguiendo' : 'propiedades'
  const [feed, setFeed] = useState<Feed | null>(null)
  const [failed, setFailed] = useState(false)
  const uid = firebaseUser?.uid
  const phone = usePhoneDirectory()
  const load = useCallback(() => {
    if (!uid) return
    setFailed(false)
    void readFeed(uid).then((f) => { if (f) setFeed(f); else setFailed(true) })
  }, [uid])
  useEffect(load, [load])

  if (!uid) return null
  // The count is the cards drawn: a saved house that was removed, hidden or
  // blocked is not drawn, so it is not counted (as on the app). While loading,
  // or when nothing could load, the saved total stands.
  const unsettled = loaded.isLoading || (loaded.items.length === 0 && (loaded.failedIds ?? []).length > 0)
  const savedCount = unsettled ? ids.length : loaded.items.length
  const followCount = feed ? feed.sources.length : null
  return (
    <div className="mx-auto max-w-[1280px] px-4 py-6 sm:px-6">
      <div className="mb-6 flex justify-end">
        <SegmentedControl<GuardadosView>
          label="Guardados" className="w-full sm:w-[420px]" value={view}
          onChange={(v) => setParams(v === 'siguiendo' ? { vista: 'siguiendo' } : {}, { replace: true })}
          options={[
            { value: 'propiedades', label: phone || !feed ? 'Propiedades' : `Propiedades · ${savedCount}` },
            { value: 'siguiendo', label: phone || followCount === null ? 'Siguiendo' : `Siguiendo · ${followCount}` },
          ]}
        />
      </div>
      {view === 'propiedades' ? <Propiedades uid={uid} ids={ids} loaded={loaded} phone={phone} /> : <Siguiendo feed={feed} failed={failed} retry={load} phone={phone} />}
    </div>
  )
}
