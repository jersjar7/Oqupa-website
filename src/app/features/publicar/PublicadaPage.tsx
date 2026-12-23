// PUB-08 — Publicada (concept w-pubdone, m-w-pubdone): one confirmation, the
// card as buyers will see it, VER EN EL MAPA and COMPARTIR side by side, and
// Mis propiedades as a link. COMPARTIR opens the share kit (IA-02 / LST-06)
// where its switch is on, the older share window where it is off.
//
// Reached right after publishing (the card comes with the navigation) or
// from a refresh (read again from the listing, which its owner can read).
//
// PUB-21b (D15 w-pubjoin-refused): when she chose «Es la misma» / SÍ,
// OFRECERLA TAMBIÉN and the server did not add her offer to that house, the
// page says so — «No pudimos sumarla a esa casa», the server's own reason —
// and REVISAR MI PUBLICACIÓN takes the place of VER EN EL MAPA.
import { lazy, Suspense, useEffect, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { ArrowRight, Check, Info, Share2 } from 'lucide-react'
import logo from '@/assets/images/Oqupa_FullLogo_multicolor.webp'
import { Button, ListingTile } from '@/app/components/ui'
import { FOCUS_RING } from '@/app/components/ui/states'
import { useCapabilitySwitch } from '@/lib/capabilitySwitches'
import { firestoreService } from '@/services/firestoreService'
import { card as cardImage } from '@/lib/imageUrl'
import ShareFormatModal from '@/components/ShareFormatModal'
import type { Listing } from '@/types/listing'
import type { Property } from '@/types/property'
import type { PropertyType } from '@/types/enums'
import { useAuthStore } from '@/stores/authStore'
import Avatar from '@/app/components/ui/Avatar'
import { profilePhoto } from '@/lib/imageUrl'
import { useOwnPhotoRef } from '@/app/features/profilePhoto/profilePhotoSwitch'
import { usePhonePublicar } from './phonePublicar'
import { previewCard, publishedSentence, type PreviewCard } from './wizardModel'
import { INITIAL_DATA as INITIAL_FORM_DATA } from '@/stores/listingFormStore'
import { JOIN_REFUSED_TITLE, joinRefusedLine } from './sharedHouse/houseMatch'
import { joinAnswerFor, ownerWaitFor } from './sharedHouse/houseService'
import OwnerDniDialog from '@/app/features/sharedHouseOwner/OwnerDniDialog'
import { ownerDniIntentFor } from '@/app/features/sharedHouseOwner/ownerIntent'
import { WAITING_DNI_WORDS, deadlineLine } from '@/app/features/sharedHouseOwner/ownerWords'

const ShareWindow = lazy(() => import('@/app/features/share/ShareWindow'))

export interface PublishedState {
  listingId: string
  card: PreviewCard
  photoKey: string | null
  point: { lat: number; lng: number }
  propertyType: PropertyType | ''
  wantsHelp: boolean
  byLine: string
  byCompany: boolean
}

/** The same card and words, rebuilt from the saved listing (after a refresh). */
export function publishedFromDocs(listingId: string, listing: Listing, property: Property): PublishedState {
  const loc = property.location
  const card = previewCard({
    ...INITIAL_FORM_DATA,
    propertyType: property.propertyType,
    operationType: property.operationType,
    rentalDurationType: property.rentalDurationType ?? '',
    bedroomCount: property.specs?.bedroomCount ?? null,
    bathroomCount: property.specs?.bathroomCount ?? null,
    totalAreaInSquareMeters: property.specs?.totalAreaInSquareMeters ?? null,
    calle: loc?.calle ?? '',
    distrito: loc?.distrito ?? '',
    showExactLocation: listing.showExactLocation !== false,
    amount: listing.price?.amount ?? null,
    currency: listing.price?.currency ?? 'PEN',
  })
  const company = typeof (listing as { inmId?: unknown }).inmId === 'string'
  return {
    listingId,
    card,
    photoKey: listing.media?.photoKeys?.[0] ?? property.media?.photoKeys?.[0] ?? null,
    point: { lat: loc?.latitude ?? 0, lng: loc?.longitude ?? 0 },
    propertyType: property.propertyType,
    wantsHelp: !!listing.wantsRealtorHelp,
    byLine: company ? (listing.ownerDisplayName ?? 'Inmobiliaria') : 'Dueño directo',
    byCompany: company,
  }
}

export default function PublicadaPage() {
  const { id = '' } = useParams()
  const location = useLocation()
  const navigate = useNavigate()
  const fromNav = (location.state as PublishedState | null)?.listingId === id ? (location.state as PublishedState) : null
  const [state, setState] = useState<PublishedState | null>(fromNav)
  const [docs, setDocs] = useState<{ listing: Listing; property: Property } | null>(null)
  const [missing, setMissing] = useState(false)
  const [sharing, setSharing] = useState(false)
  const shareKitOn = useCapabilitySwitch('shareKit')
  // VAR-06 (m-w-pubdone): on a phone the card comes right after the words, and her avatar is in the header.
  const phone = usePhonePublicar()
  const { user } = useAuthStore()
  const ownPhoto = useOwnPhotoRef(user)
  // PUB-21b: the server's answer to her join, when one was sent from this tab.
  const [joinRefused, setJoinRefused] = useState<string | null>(null)
  useEffect(() => {
    const answer = joinAnswerFor(id)
    if (!answer) return
    let live = true
    void answer.then((out) => { if (live && out.kind === 'refused') setJoinRefused(joinRefusedLine(out.message)) })
    return () => { live = false }
  }, [id])

  // PUB-41: «Sí, soy el dueño» — the offer waits for her DNI (not on the map until then). CONTINUAR on D13 opens the check.
  const [ownerWait, setOwnerWait] = useState<{ houseId: string | null; deadline: Date | null } | null>(null)
  const [dniOpen, setDniOpen] = useState(false)
  useEffect(() => {
    const answer = ownerWaitFor(id)
    if (!answer) return
    let live = true
    void answer.then((out) => {
      if (!live || !out.ok || out.state !== 'waiting') return
      setOwnerWait({ houseId: out.houseId, deadline: out.deadline })
      if (ownerDniIntentFor(id)) setDniOpen(true)
    })
    return () => { live = false }
  }, [id])

  // The listing itself: for COMPARTIR, and for the card after a refresh.
  useEffect(() => {
    let live = true
    firestoreService.getListingWithProperty(id)
      .then((r) => {
        if (!live) return
        if (!r) { if (!fromNav) setMissing(true); return }
        setDocs({ listing: r.listing, property: r.property })
        if (!fromNav) setState(publishedFromDocs(id, r.listing, r.property))
      })
      .catch(() => { if (live && !fromNav) setMissing(true) })
    return () => { live = false }
  }, [id, fromNav])

  const toMap = () => {
    if (!state) return
    navigate('/explorar', { state: { focusLat: state.point.lat, focusLng: state.point.lng, focusOperation: state.card.operation } })
  }

  return (
    <div className="min-h-dvh bg-cream">
      <header className="border-b border-border bg-white">
        <div className="mx-auto flex h-16 w-full max-w-[640px] items-center px-4 sm:px-6 lg:h-[72px] lg:max-w-[1000px]">
        <Link to="/" aria-label="Oqupa, inicio" className="rounded-md focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-secondary">
          <img src={logo} alt="Oqupa" className="h-7 w-auto lg:h-8" />
        </Link>
        {phone && user && (
          <span data-testid="publicada-avatar" className="ml-auto">
            <Avatar name={user.name?.trim() || user.email || ''} photoUrl={ownPhoto ? profilePhoto(ownPhoto) : undefined} size={44} />
          </span>
        )}
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-[640px] flex-col px-4 pb-16 pt-7 sm:px-6 lg:min-h-[calc(100dvh-72px)] lg:max-w-[1000px] lg:flex-row lg:items-center lg:gap-16 lg:py-12">
        {missing ? (
          <div className="flex flex-col items-start gap-4">
            <h1 className="font-serif text-[28px] font-normal text-ink">No encontramos esta publicación</h1>
            <Link to="/app/listings" className={`font-sans text-base font-medium text-secondary underline underline-offset-2 ${FOCUS_RING}`}>Ir a Mis propiedades</Link>
          </div>
        ) : state ? (
          <>
            <div data-testid="publicada-copy" className={phone ? 'contents' : 'flex flex-col lg:w-[440px] lg:shrink-0'}>
              <span aria-hidden="true" className="flex size-[72px] items-center justify-center rounded-full bg-secondary lg:size-[88px]">
                <Check className="h-9 w-9 text-white lg:h-11 lg:w-11" strokeWidth={2.6} />
              </span>
              <h1 className="mt-5 font-serif text-[34px] font-normal leading-10 text-ink lg:text-[40px] lg:leading-[46px]">{ownerWait ? WAITING_DNI_WORDS.chip : 'Publicada'}</h1>
              <p className="mt-2 text-[17px] leading-[26px] text-ink-secondary">
                {ownerWait
                  ? [WAITING_DNI_WORDS.line, deadlineLine(ownerWait.deadline)].filter(Boolean).join(' ')
                  : publishedSentence(state.propertyType, state.wantsHelp)}
              </p>
              {joinRefused && (
                <div role="status" className="mt-4 flex items-start gap-3 rounded-[14px] bg-yellow-soft px-4 py-3.5">
                  <Info aria-hidden="true" className="mt-0.5 h-[22px] w-[22px] flex-none text-ink" strokeWidth={2} />
                  <div className="min-w-0">
                    <p className="font-sans text-base font-medium text-ink">{JOIN_REFUSED_TITLE}</p>
                    <p className="font-sans text-[15px] leading-5 text-ink">{joinRefused}</p>
                  </div>
                </div>
              )}
              <div className={`order-last mt-6 grid gap-2.5 sm:flex sm:flex-wrap lg:order-none ${joinRefused ? 'grid-cols-1' : 'grid-cols-2'}`}>
                {joinRefused
                  ? <Button variant="main" onClick={() => navigate(`/app/listings/${id}/edit`)} className="w-full sm:w-auto">Revisar mi publicación</Button>
                  : ownerWait
                    ? <Button variant="main" onClick={() => setDniOpen(true)} className="w-full sm:w-auto">{WAITING_DNI_WORDS.action}</Button>
                    : <Button variant="main" onClick={toMap} className="w-full sm:w-auto">Ver en el mapa</Button>}
                <Button variant="outline" onClick={() => setSharing(true)} disabled={!docs} className="w-full sm:w-auto">
                  <Share2 aria-hidden="true" className="h-[18px] w-[18px]" strokeWidth={2} />Compartir
                </Button>
              </div>
              <Link
                to="/app/listings"
                className={`order-last mt-5 inline-flex min-h-11 items-center justify-center gap-1.5 self-center font-sans text-base font-medium text-secondary sm:self-start lg:order-none ${FOCUS_RING}`}
              >
                Ir a Mis propiedades<ArrowRight aria-hidden="true" className="hidden h-4 w-4 lg:block" strokeWidth={2.2} />
              </Link>
            </div>
            <div data-testid="publicada-card" className={`mt-6 w-full lg:mt-0 lg:w-[380px] ${phone ? 'order-5' : ''}`}>
              <ListingTile
                listing={{ href: `/property/${state.listingId}`, photoUrl: state.photoKey ? cardImage(state.photoKey) : undefined, ...state.card }}
                preview={{ badge: 'Nuevo', byLine: state.byLine, byCompany: state.byCompany, photoClassName: 'h-[180px] sm:h-[230px]' }}
              />
            </div>
          </>
        ) : null}
      </main>

      {ownerWait && (
        <OwnerDniDialog
          open={dniOpen}
          listingId={id}
          houseId={ownerWait.houseId}
          onClose={() => setDniOpen(false)}
          onConfirmed={() => setOwnerWait(null)}
        />
      )}

      {docs && sharing && (shareKitOn ? (
        <Suspense fallback={null}>
          <ShareWindow isOpen onClose={() => setSharing(false)} listing={docs.listing} property={docs.property} />
        </Suspense>
      ) : (
        <ShareFormatModal isOpen onClose={() => setSharing(false)} listing={docs.listing} property={docs.property} justPublished />
      ))}
    </div>
  )
}
