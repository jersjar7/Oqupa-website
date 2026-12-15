// DISC-25 — an asesor's public profile, oqupa.com/a/<slug> (concept w-agent,
// B11): photo, name, his inmobiliaria (or «Asesor independiente»), where he
// works, his MVCS number only once TEAM-04 confirmed it, his listings. No
// phone and no email: buyers write from a listing, through its contact window.
// No stars line until RATE-02/RATE-03 (ADR-084: only once 5 different people
// rated). Behind the `asesorProfiles` switch.
import { useEffect, useState } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'
import { BadgeCheck } from 'lucide-react'
import NotFoundPage from '@/pages/NotFoundPage'
import Avatar from '@/app/components/ui/Avatar'
import Button from '@/app/components/ui/Button'
import { ListingTileSkeleton } from '@/app/components/ui/ListingTile'
import { FOCUS_RING } from '@/app/components/ui/states'
import ExplorarListCard from '@/components/explore/explorar/ExplorarListCard'
import { namesOf } from '@/app/features/inmobiliaria/lib/officialDistricts'
import { useCapabilitySwitchState } from '@/lib/capabilitySwitches'
import { useDocumentMeta } from '@/hooks/useDocumentMeta'
import { profilePhoto } from '@/lib/imageUrl'
import type { ListingWithProperty } from '@/types/explore'
import ReportPageButton from '../components/ReportPageButton'
import { asesorPath, propertiesWord, siteOrigin, type AsesorProfile } from '../lib/publicPages'
import { publicPagesService } from '../services/publicPagesService'

const FIRST = 6

type State =
  | { status: 'loading' }
  | { status: 'not_found' }
  | { status: 'error' }
  | { status: 'redirect'; to: string }
  | { status: 'ready'; profile: AsesorProfile }

export default function AsesorProfilePage() {
  const { slug = '' } = useParams()
  const on = useCapabilitySwitchState('asesorProfiles')
  const [state, setState] = useState<State>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (on === 'loading') return
    if (!on) { setState({ status: 'not_found' }); return }
    let live = true
    setState({ status: 'loading' })
    ;(async (): Promise<State> => {
      const rec = await publicPagesService.resolveSlug(slug)
      if (!rec || !rec.targetId) return { status: 'not_found' }
      if (rec.kind === 'inmobiliaria') return { status: 'redirect', to: `/${slug}` }
      const profile = await publicPagesService.getProfile(rec.targetId)
      if (!profile || !profile.slug) return { status: 'not_found' }
      // Always his current address (an old one keeps working).
      if (profile.slug !== slug) return { status: 'redirect', to: asesorPath(profile.slug) }
      return { status: 'ready', profile }
    })()
      .then((s) => { if (live) setState(s) })
      .catch(() => { if (live) setState({ status: 'error' }) })
    return () => { live = false }
  }, [on, slug, attempt])

  if (state.status === 'redirect') return <Navigate to={state.to} replace />
  if (state.status === 'not_found') return <NotFoundPage />
  if (state.status === 'error') {
    return (
      <div className="flex min-h-[70vh] flex-col items-center justify-center gap-4 px-4 pt-20 text-center">
        <p className="font-serif text-[22px] text-ink">No pudimos abrir este perfil.</p>
        <Button variant="outline" onClick={() => setAttempt((n) => n + 1)}>Reintentar</Button>
      </div>
    )
  }
  if (state.status === 'loading') {
    return (
      <div className="min-h-screen bg-background pt-20" aria-busy="true">
        <div className="mx-auto grid max-w-6xl gap-6 px-4 py-8 sm:px-6 md:grid-cols-[300px_1fr]">
          <div className="h-[380px] animate-pulse rounded-card bg-surface-muted" />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{[0, 1, 2].map((i) => <ListingTileSkeleton key={i} />)}</div>
        </div>
      </div>
    )
  }
  return <AsesorView profile={state.profile} />
}

function AsesorView({ profile }: { profile: AsesorProfile }) {
  const origin = siteOrigin()
  const companiesOn = useCapabilitySwitchState('companyPages') === true
  const [items, setItems] = useState<ListingWithProperty[] | null>(null)
  const [all, setAll] = useState(false)
  const places = namesOf(profile.districts)
  const placesWords = places.length > 1 ? `${places.slice(0, -1).join(', ')} y ${places[places.length - 1]}` : places[0]

  useDocumentMeta({
    title: `${profile.name} · Asesor inmobiliario en Oqupa`,
    description: `${profile.name}${profile.inmName ? ` · ${profile.inmName}` : ''}. ${propertiesWord(profile.listingCount)} en Oqupa.`,
    url: `${origin}${asesorPath(profile.slug!)}`,
  })

  useEffect(() => {
    let live = true
    publicPagesService.getListingsByIds(profile.listingIds)
      .then((x) => { if (live) setItems(x) })
      .catch(() => { if (live) setItems([]) })
    return () => { live = false }
  }, [profile.listingIds])

  const count = items ? items.length : profile.listingCount
  const shown = items ? (all ? items : items.slice(0, FIRST)) : null

  return (
    <div className="min-h-screen bg-background pb-16 pt-20" data-testid="asesor-profile">
      <div className="mx-auto grid max-w-6xl items-start gap-6 px-4 py-6 sm:px-6 md:grid-cols-[300px_minmax(0,1fr)] md:py-8">
        <section className="flex flex-col items-center rounded-card bg-white px-5 py-6 text-center shadow-card md:sticky md:top-24">
          <Avatar name={profile.name} photoUrl={profile.photoKey ? profilePhoto(profile.photoKey) : undefined} size={112} />
          <h1 className="mt-4 font-serif text-[28px] font-normal leading-tight text-ink">{profile.name}</h1>
          <p className="mt-1 font-sans text-sm text-ink-secondary">
            {profile.inmName ? (
              <>Asesor en{' '}
                {companiesOn && profile.inmSlug ? (
                  <Link to={`/${profile.inmSlug}`} className={`rounded font-medium text-secondary hover:underline ${FOCUS_RING}`}>{profile.inmName}</Link>
                ) : <span className="font-medium text-ink">{profile.inmName}</span>}
              </>
            ) : 'Asesor independiente'}
          </p>
          {placesWords && <p className="mt-0.5 font-sans text-sm text-ink-secondary">Trabaja en {placesWords}</p>}
          {profile.mvcsNumber && (
            <p className="mt-3 inline-flex items-center gap-1.5 font-sans text-sm text-ink">
              <BadgeCheck aria-hidden="true" className="h-4 w-4 text-secondary" /> Registro MVCS N.º {profile.mvcsNumber}
            </p>
          )}
          <p className="mt-3 font-sans text-sm text-ink"><strong className="font-medium">{propertiesWord(count)}</strong> en Oqupa</p>
          <p className="mt-4 break-all font-sans text-sm text-ink-secondary">{`${origin.replace(/^https?:\/\//, '')}${asesorPath(profile.slug!)}`}</p>
          <div className="mt-3 w-full border-t border-border pt-2">
            <ReportPageButton pageKind="asesor" pageId={profile.uid} />
          </div>
        </section>
        <section aria-labelledby="sus-propiedades">
          <h2 id="sus-propiedades" className="font-serif text-[22px] font-normal text-ink">Sus propiedades · {count}</h2>
          {!shown && <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{[0, 1, 2].map((i) => <ListingTileSkeleton key={i} />)}</div>}
          {shown && shown.length === 0 && (
            <p className="mt-4 rounded-card bg-white p-6 font-sans text-base text-ink-secondary shadow-card">{profile.name} no tiene propiedades publicadas ahora.</p>
          )}
          {shown && shown.length > 0 && (
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {shown.map((item) => <ExplorarListCard key={item.listing.id} item={item} highlighted={false} />)}
            </div>
          )}
          {items && !all && items.length > FIRST && (
            <div className="mt-5 flex justify-center">
              <Button variant="outline" size="sm" onClick={() => setAll(true)}>Ver las {items.length} propiedades</Button>
            </div>
          )}
        </section>
      </div>
    </div>
  )
}
