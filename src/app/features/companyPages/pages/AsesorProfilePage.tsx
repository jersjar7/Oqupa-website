// DISC-25 — an asesor's public profile, oqupa.com/a/<slug> (concept w-agent,
// B11): photo, name, his inmobiliaria (or «Asesor independiente»), where he
// works, his MVCS number only once TEAM-04 confirmed it, his listings. No
// phone and no email: buyers write from a listing, through its contact window.
// His stars line (RATE-03, ADR-084: only once 5 different people rated) and
// «Tu calificación» show only while `webRatings` is on. Behind the `asesorProfiles` switch.
//
// PRO-11 (behind `webProfileStates` too): an asesor with no listings yet reads
// «Propiedades» and «Aún no publica propiedades» (w-agent-empty); a link to an
// asesor who left — his profile gone with his approval, his address kept for
// his return — shows «Este asesor ya no está en Oqupa» with VER ASESORES. A
// retired address (account deleted) stays Página no encontrada (spec 03 §4.2)
// (w-gone-agent); and the asesor himself sees «Así ven tu perfil» and, below 5,
// how many people rated him (w-agent-own). Nobody else reads that count.
import { useEffect, useState } from 'react'
import { SkeletonBlock } from '@/app/components/ui/EmptyState'
import { Link, Navigate, useParams } from 'react-router-dom'
import { BadgeCheck } from 'lucide-react'
import NotFoundPage from '@/pages/NotFoundPage'
import Avatar from '@/app/components/ui/Avatar'
import Button from '@/app/components/ui/Button'
import { ListingTileSkeleton } from '@/app/components/ui/ListingTile'
import { FOCUS_RING } from '@/app/components/ui/states'
import ExplorarListCard from '@/components/explore/explorar/ExplorarListCard'
import { useDistrictNames } from '@/app/features/inmobiliaria/lib/officialDistricts'
import { useCapabilitySwitchState } from '@/lib/capabilitySwitches'
import { useAuthStore } from '@/stores/authStore'
import { useDocumentMeta } from '@/hooks/useDocumentMeta'
import { profilePhoto } from '@/lib/imageUrl'
import type { ListingWithProperty } from '@/types/explore'
import ReportPageButton from '../components/ReportPageButton'
import { NoListingsYet, OwnProfileBanner, OwnRatingCount, PageGone, RATERS_TO_SHOW } from '../components/ProfileStates'
import { asesorPath, propertiesWord, siteOrigin, type AsesorProfile } from '../lib/publicPages'
import { publicPagesService } from '../services/publicPagesService'
import { useAboutOn } from '@/app/features/asesorProfile/asesorProfileSwitch'
import MiniListingCard from '@/app/features/phoneListing/MiniListingCard'
import { tileOf } from '@/app/features/listings/detail/ListingClosed'
import { FollowButton } from '@/app/features/directory/DirectoryPage'
import { useFollowTarget } from '@/app/features/directory/useFollowTarget'
import { usePhoneProfiles } from '../lib/phoneProfiles'
import { useRatingsOn } from '@/app/features/ratings/ratingsSwitch'
import { MyRatingCard, PublicStarsLine } from '@/app/features/ratings/RatingParts'

const FIRST = 6

type State =
  | { status: 'loading' }
  | { status: 'not_found'; gone?: boolean }
  | { status: 'error' }
  | { status: 'redirect'; to: string }
  | { status: 'ready'; profile: AsesorProfile }

export default function AsesorProfilePage() {
  const { slug = '' } = useParams()
  const on = useCapabilitySwitchState('asesorProfiles')
  const states = useCapabilitySwitchState('webProfileStates') === true
  const [state, setState] = useState<State>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (on === 'loading') return
    if (!on) { setState({ status: 'not_found' }); return }
    let live = true
    setState({ status: 'loading' })
    ;(async (): Promise<State> => {
      const rec = await publicPagesService.resolveSlug(slug)
      if (!rec) return { status: 'not_found' }
      if (rec.kind === 'inmobiliaria') return { status: 'redirect', to: `/${slug}` }
      // A retired address (account deleted) stays "not found" (spec 03 §1.3/§4.2:
      // it is made from his name). No profile while the address still points
      // to him (approval withdrawn, address kept for his return): he left.
      if (!rec.targetId) return { status: 'not_found' }
      const profile = await publicPagesService.getProfile(rec.targetId)
      if (!profile) return { status: 'not_found', gone: true }
      if (!profile.slug) return { status: 'not_found' }
      // Always his current address (an old one keeps working).
      if (profile.slug !== slug) return { status: 'redirect', to: asesorPath(profile.slug) }
      return { status: 'ready', profile }
    })()
      .then((s) => { if (live) setState(s) })
      .catch(() => { if (live) setState({ status: 'error' }) })
    return () => { live = false }
  }, [on, slug, attempt])

  if (state.status === 'redirect') return <Navigate to={state.to} replace />
  if (state.status === 'not_found') return states && state.gone ? <PageGone kind="asesor" /> : <NotFoundPage />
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
          <SkeletonBlock as="div" className="h-[380px] rounded-card" />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{[0, 1, 2].map((i) => <ListingTileSkeleton key={i} />)}</div>
        </div>
      </div>
    )
  }
  return <AsesorView profile={state.profile} states={states} />
}

function AsesorView({ profile, states }: { profile: AsesorProfile; states: boolean }) {
  const origin = siteOrigin()
  const companiesOn = useCapabilitySwitchState('companyPages') === true
  const [items, setItems] = useState<ListingWithProperty[] | null>(null)
  const [all, setAll] = useState(false)
  const places = useDistrictNames(profile.districts, false).names // PE-06: any departamento
  const myUid = useAuthStore((s) => s.firebaseUser?.uid ?? null)
  const own = states && !!myUid && myUid === profile.uid
  // His own count, as last published (undefined while it loads, null when not readable).
  const [rated, setRated] = useState<number | null | undefined>(undefined)
  // PRO-16: «Sobre mí», only while its switches are on and he wrote one — no heading, no gap otherwise.
  const aboutOn = useAboutOn()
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

  useEffect(() => {
    if (!own) return
    let live = true
    publicPagesService.getMyRatingCount(profile.uid)
      .then((n) => { if (live) setRated(n) })
      .catch(() => { if (live) setRated(null) })
    return () => { live = false }
  }, [own, profile.uid])

  const count = items ? items.length : profile.listingCount
  const shown = items ? (all ? items : items.slice(0, FIRST)) : null
  const noneYet = states && count === 0
  // VAR-12 (m-w-agent): at phone width the card and the grid become one centred column.
  const phone = usePhoneProfiles()
  const follow = useFollowTarget('asesor', profile.uid)
  // RATE-03 (ADR-084): his stars from 5 people; «Tu calificación» only for the person who rated him. Nothing while `webRatings` is off.
  const ratingsOn = useRatingsOn()
  const ratingBlock = ratingsOn && (
    <>
      {profile.rating && <PublicStarsLine rating={profile.rating} />}
      {myUid && myUid !== profile.uid && <MyRatingCard asesorUid={profile.uid} />}
    </>
  )

  if (phone) {
    const rows = items ? (all ? items : items.slice(0, FIRST)) : null
    return (
      <div className="min-h-screen bg-background pb-16 pt-16" data-testid="asesor-profile">
        {own && <div className="px-4 pt-4"><OwnProfileBanner /></div>}
        <div data-testid="asesor-profile-phone" className="flex flex-col items-center px-4 pt-5 text-center">
          <Avatar name={profile.name} photoUrl={profile.photoKey ? profilePhoto(profile.photoKey) : undefined} size={96} />
          <h1 className="mt-3 font-serif text-[27px] font-normal leading-tight text-ink">{profile.name}</h1>
          <p className="mt-1 font-sans text-sm text-ink-secondary">
            {profile.inmName ? (
              <>Asesor en{' '}
                {companiesOn && profile.inmSlug ? (
                  <Link to={`/${profile.inmSlug}`} className={`rounded font-medium text-secondary hover:underline ${FOCUS_RING}`}>{profile.inmName}</Link>
                ) : <span className="font-medium text-ink">{profile.inmName}</span>}
              </>
            ) : 'Asesor independiente'}
          </p>
          {placesWords && <p className="font-sans text-sm text-ink-secondary">Trabaja en {placesWords}</p>}
          {ratingBlock}
          {profile.mvcsNumber && (
            <p className="mt-1 inline-flex items-center gap-1.5 font-sans text-sm text-ink-secondary">
              <BadgeCheck aria-hidden="true" className="h-4 w-4 text-secondary" /> Registro MVCS N.º {profile.mvcsNumber}
            </p>
          )}
          {!noneYet && <p className="mt-1 font-sans text-sm text-ink"><strong className="font-medium">{propertiesWord(count)}</strong></p>}
          {aboutOn && profile.about && <p data-testid="asesor-about" className="mt-3 whitespace-pre-line font-sans text-[15px] leading-6 text-ink">{profile.about}</p>}
          {own && typeof rated === 'number' && rated < RATERS_TO_SHOW && <div className="mt-4 w-full"><OwnRatingCount count={rated} /></div>}
        </div>
        {!own && (
          <div className="px-4 pt-4">
            <div className="flex"><FollowButton block name={profile.name} following={follow.following} busy={follow.busy} onToggle={follow.toggle} /></div>
            {follow.note && <p role="alert" className="mt-2 text-center font-sans text-sm text-error-strong">{follow.note}</p>}
          </div>
        )}
        <section aria-labelledby="sus-propiedades" className="px-4 pt-6">
          <div className="flex items-baseline justify-between">
            <h2 id="sus-propiedades" className="font-serif text-[22px] font-normal text-ink">{noneYet ? 'Propiedades' : 'Sus propiedades'}</h2>
            {!noneYet && <span data-testid="phone-listings-count" className="font-sans text-sm text-ink-secondary">{count}</span>}
          </div>
          {!rows && <div className="mt-3 flex flex-col gap-2.5">{[0, 1, 2].map((i) => <ListingTileSkeleton key={i} />)}</div>}
          {rows && rows.length === 0 && noneYet && <div className="mt-3"><NoListingsYet /></div>}
          {rows && rows.length === 0 && !noneYet && (
            <p className="mt-3 rounded-card bg-white p-6 font-sans text-base text-ink-secondary shadow-card">{profile.name} no tiene propiedades publicadas ahora.</p>
          )}
          {rows && rows.length > 0 && (
            <div className="mt-3 flex flex-col gap-2.5">
              {rows.map((it) => <MiniListingCard key={it.listing.id} id={it.listing.id} tile={tileOf(it)} />)}
            </div>
          )}
          {items && !all && items.length > FIRST && (
            <div className="mt-5 flex justify-center">
              <Button variant="outline" size="sm" onClick={() => setAll(true)}>Ver las {items.length} propiedades</Button>
            </div>
          )}
          {!own && <div className="mt-6 border-t border-border pt-2"><ReportPageButton pageKind="asesor" pageId={profile.uid} pageName={profile.name} /></div>}
        </section>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-background pb-16 pt-20" data-testid="asesor-profile">
      {own && <div className="mx-auto max-w-6xl px-4 pt-6 sm:px-6 md:pt-8"><OwnProfileBanner /></div>}
      <div className={`mx-auto grid max-w-6xl items-start gap-6 px-4 sm:px-6 md:grid-cols-[300px_minmax(0,1fr)] ${own ? 'pb-6 md:pb-8' : 'py-6 md:py-8'}`}>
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
          {ratingBlock}
          {profile.mvcsNumber && (
            <p className="mt-3 inline-flex items-center gap-1.5 font-sans text-sm text-ink">
              <BadgeCheck aria-hidden="true" className="h-4 w-4 text-secondary" /> Registro MVCS N.º {profile.mvcsNumber}
            </p>
          )}
          {!noneYet && <p className="mt-3 font-sans text-sm text-ink"><strong className="font-medium">{propertiesWord(count)}</strong> en Oqupa</p>}
          {aboutOn && profile.about && <p data-testid="asesor-about" className="mt-3 whitespace-pre-line font-sans text-[15px] leading-6 text-ink">{profile.about}</p>}
          {own && typeof rated === 'number' && rated < RATERS_TO_SHOW && <div className="mt-4 w-full"><OwnRatingCount count={rated} /></div>}
          <p className="mt-4 break-all font-sans text-sm text-ink-secondary">{`${origin.replace(/^https?:\/\//, '')}${asesorPath(profile.slug!)}`}</p>
          {!own && (
            <div className="mt-3 w-full border-t border-border pt-2">
              <ReportPageButton pageKind="asesor" pageId={profile.uid} pageName={profile.name} />
            </div>
          )}
        </section>
        <section aria-labelledby="sus-propiedades">
          <h2 id="sus-propiedades" className="font-serif text-[22px] font-normal text-ink">{noneYet ? 'Propiedades' : `Sus propiedades · ${count}`}</h2>
          {!shown && <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{[0, 1, 2].map((i) => <ListingTileSkeleton key={i} />)}</div>}
          {shown && shown.length === 0 && noneYet && <div className="mt-4"><NoListingsYet /></div>}
          {shown && shown.length === 0 && !noneYet && (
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
