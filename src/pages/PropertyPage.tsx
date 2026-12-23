import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { openedPhrase, shownPhrase } from '@/lib/countWords'
import { bathroomsLabel, bedroomsLabel } from '@/lib/roomCounts'
import { useParams, Link, useNavigate, useLocation } from 'react-router-dom'
import { companyBack } from '@/app/features/companyPages/lib/publicPages'
import { motion, AnimatePresence } from 'framer-motion'
import { ArrowLeft, Bath, BedDouble, Car, Eye, Image as ImageIcon, LayoutGrid, MapPin, Ruler, Share2, Sparkles } from 'lucide-react'
import { useProperty } from '@/hooks/useProperty'
import { useGallery } from '@/hooks/useGallery'
import { useDocumentMeta } from '@/hooks/useDocumentMeta'
import { useCountSeenWhileOpen } from '@/hooks/useListingCounts'
import { listingCounts } from '@/lib/listingCounts'
import { arrivalVia } from '@/lib/arrival'
import { useListingsApariciones } from '@/hooks/useListingApariciones'
import { useAuthStore } from '@/stores/authStore'
import { setReturnUrl } from '@/lib/utils'
import { card as cardImage, fullSize, thumbnail } from '@/lib/imageUrl'
import ProgressivePhoto, { phonePhotoUrl } from '@/app/components/shell/ProgressivePhoto'
import { ListingSkeleton } from '@/app/components/shell/ShellSkeletons'
import { usePhoneShell, usePhoneShellSwitch, usePhoneWidth } from '@/app/components/shell/phoneShell'
import { contactGateCopy, contactReturnUrl, wantsAutoContact } from '@/app/features/listings/contactGate'
import {
  CONTACT_GATE_STEPS,
  contactAuthState,
  logContactGateStep,
  logContactRevealFailed,
  logContactTapped,
} from '@/app/features/listings/contactFunnel'
import { PROPERTY_TYPE_LABELS } from '@/types/enums'
import { BOOST_TIER_LABELS } from '@/types/boost'
import { AnalyticsLogger, priceBandFor, type ListingSegmentParams } from '@/lib/analytics'
import { AnimatedImage, Button } from '@/app/components/ui'
import PublishedSharePrompt from '@/components/PublishedSharePrompt'
import { useJustPublished } from '@/hooks/useJustPublished'
import GalleryModal from '@/app/components/GalleryModal'
import BoostPurchaseFlow from '@/app/features/boost/components/BoostPurchaseFlow'
import SaveButton from '@/components/lists/SaveButton'
import { toast } from 'sonner'
import { authService } from '@/services/authService'
import { switchAccount } from '@/app/features/auth/lib/switchAccount'
import ProfileNotFoundDialog from '@/app/features/listings/components/ProfileNotFoundDialog'
import { contactFollowUpCoordinator } from '@/lib/contactFollowUpCoordinator'
import { contactService, ContactDenied } from '@/services/contactService'
import { closedLabel, listingPageView, ownerOnlyNote } from '@/app/features/listings/listingVisibility'
import { FOCUS_RING } from '@/app/components/ui/states'
import { WhatsAppGlyph } from '@/app/features/share/WhatsAppGlyph'
import OfferersPanel from '@/app/features/listings/detail/OfferersPanel'
import ShareListingWindow from '@/app/features/listings/detail/ShareListingWindow'
import ListingClosed from '@/app/features/listings/detail/ListingClosed'
import { isReserved, listingStatusWord, reservedCard, reservedLine } from '@/lib/listingStatusWord'
import { useConceptAlign } from '@/lib/conceptAlign'
import { useAsesorName } from '@/app/features/listings/detail/useAsesorName'
import { useExploreListings } from '@/hooks/useExploreListings'
import type { Listing } from '@/types/listing'
import type { Property } from '@/types/property'
import {
  aboutHeading,
  listingShareLink,
  offererOf,
  HANDLED_BY_NOTE,
  answeringAsesorUid,
  choosingLine,
  parkingLabel,
  priceInItsCurrency,
  priceWithPeriod,
  publishedAgo,
  shareMode,
} from '@/app/features/listings/detail/listingPageWords'
import DestacadoBadge from '@/app/components/ui/DestacadoBadge'
import RevealedContact from '@/app/features/listings/components/RevealedContact'
import ReportListing from '@/app/features/listings/components/ReportListing'
import ListingMoreMenu from '@/app/features/listings/reportBlock/ListingMoreMenu'
import { LISTING_MORE_SWITCH, listingMapPoint } from '@/app/features/listings/reportBlock/reportBlockWords'
import { contactFailureMessage, whatsappGreeting } from '@/app/features/listings/contactReveal'
import { OFFLINE_MESSAGE } from '@/lib/friendlyErrors'
import { isBoostLive } from '@/lib/boostState'
import { boostDaysLeft } from '@/app/features/boost/lib/boostDaysLeft'
import { useCapabilitySwitch } from '@/lib/capabilitySwitches'
import { FIRST_VISIT_SWITCH } from '@/app/features/firstVisit/firstVisit'
import PhotoGridView from '@/app/features/firstVisit/PhotoGridView'
import ListingGone from '@/app/features/firstVisit/ListingGone'
import { LISTING_HEADER_SLOT, PHONE_LISTING_WORDS, factParts, firstPaintFor, usePhoneListing } from '@/app/features/phoneListing/phoneListing'
import PhoneListingLoading from '@/app/features/phoneListing/PhoneListingLoading'
import PhoneShareSheet from '@/app/features/phoneListing/PhoneShareSheet'
import AreaCircle from '@/app/features/phoneListing/AreaCircle'
import ReadMore from '@/app/features/phoneListing/ReadMore'
import { CONTACT_FLOW_SWITCH, contactStepForDenial, gateWords } from '@/app/features/contact/contactFlow'
import { usePhoneContact, drawnGateBody } from '@/app/features/phoneContact/phoneContact'
import { ContactSignIn } from '@/app/features/contact/signInSeam'
import { landingAfterEntrar, useWebAccount } from '@/app/features/entrar/webAccount'
import ContactPhoneWindow from '@/app/features/contact/ContactPhoneWindow'
import ContactVerifyGate from '@/app/features/contact/ContactVerifyGate'
import { canShowVerifyGate, opensVerifyGate, useContactStates } from '@/app/features/contact/contactPathStates'
import ContactWindow from '@/app/features/contact/ContactWindow'
import { useHouseRead } from '@/app/features/sharedHouses/useSharedHouses'
import { HouseOfferersPanel, HouseOffersRow, HouseOffersSheet, OfferClosedLine, SoldClaimLine, offerRowsOf } from '@/app/features/sharedHouses/HouseOfferers'
import { offerAgo, offersPriceRange } from '@/app/features/sharedHouses/sharedHouse'

/** A phone opens WhatsApp in place: a new tab opened after the server call is
 *  outside the tap, and iPhone Safari can block it silently (audit 2026-11-02). */
function isPhone(): boolean {
  try {
    return window.matchMedia('(pointer: coarse)').matches
  } catch {
    return false
  }
}

/** Phone: one photo at a time, swiped, with "1 / 12". Computer: one large
 *  photo and four small ones, with "Ver las N fotos" (concept board w-listing). */
function ListingPhotos({ images, refs, phoneShell = false, onOpen, onAll, boosted }: {
  images: string[]
  /** The photos' R2 keys, for the phone-sized copies (VAR-01). */
  refs?: string[]
  /** VAR-01: phone-sized photos, blurred until they arrive, with the slow-network line. */
  phoneShell?: boolean
  onOpen: (index: number) => void
  /** GAP-01: «Ver las N fotos» opens the grid; without it, the first photo large. */
  onAll?: () => void
  boosted: boolean
}) {
  const phone = useGallery(images.length)

  if (images.length === 0) {
    return (
      <div className="flex h-[300px] w-full items-center justify-center bg-surface-muted sm:h-[400px] sm:rounded-[24px]">
        <span className="text-ink-secondary">Sin imágenes</span>
      </div>
    )
  }

  const visible = images.slice(0, 5)
  const rightCount = visible.length - 1
  const rightClass = (i: number): string => {
    if (rightCount === 1) return 'col-span-2 row-span-2'
    if (rightCount === 2) return 'row-span-2'
    if (rightCount === 3 && i === 2) return 'col-span-2'
    return ''
  }
  const badge = boosted ? <div className="absolute left-3.5 top-3.5"><DestacadoBadge withStar /></div> : null

  return (
    <>
      {/* Phone */}
      <div className="relative -mx-4 overflow-hidden bg-surface-muted sm:hidden">
        <div
          ref={phone.trackRef}
          className="flex transition-transform duration-300 ease-in-out motion-reduce:transition-none"
          style={{ transform: `translateX(-${phone.currentSlide * 100}%)` }}
          onTouchStart={phone.onTouchStart}
          onTouchEnd={phone.onTouchEnd}
        >
          {images.map((url, i) => (
            <button
              key={i}
              type="button"
              aria-label={`Ver foto ${i + 1} en pantalla completa`}
              className="block h-[300px] w-full shrink-0 cursor-pointer border-0 p-0"
              onClick={() => onOpen(i)}
            >
              {phoneShell && refs?.[i]
                ? <ProgressivePhoto photoRef={refs[i]} alt={`Foto ${i + 1}`} className="h-full w-full" eager={i === 0} announceSlow={i === 0} />
                : <AnimatedImage src={url} alt={`Foto ${i + 1}`} className="h-full w-full object-cover" loading={i === 0 ? 'eager' : 'lazy'} decoding="async" />}
            </button>
          ))}
        </div>
        {badge}
        <span className="pointer-events-none absolute bottom-3 right-3 inline-flex h-8 items-center gap-1.5 rounded-full bg-white px-3 font-sans text-sm font-medium text-ink shadow-card">
          <ImageIcon aria-hidden="true" className="h-4 w-4" /> {phone.currentSlide + 1} / {images.length}
        </span>
      </div>

      {/* Computer */}
      <div className="relative hidden sm:block">
        {images.length === 1 ? (
          <button type="button" aria-label="Ver foto 1 en pantalla completa" className="group block h-[400px] w-full cursor-pointer overflow-hidden rounded-[24px] border-0 p-0" onClick={() => onOpen(0)}>
            <AnimatedImage src={images[0]} alt="Foto 1" className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]" decoding="async" />
          </button>
        ) : (
          <div className="grid h-[400px] grid-cols-[2fr_1fr_1fr] grid-rows-2 gap-2 overflow-hidden rounded-[24px]">
            <button type="button" aria-label="Ver foto 1 en pantalla completa" className="group row-span-2 block cursor-pointer overflow-hidden border-0 p-0" onClick={() => onOpen(0)}>
              <AnimatedImage src={images[0]} alt="Foto 1" className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]" decoding="async" />
            </button>
            {visible.slice(1).map((url, i) => (
              <button
                key={i + 1}
                type="button"
                aria-label={`Ver foto ${i + 2} en pantalla completa`}
                className={`group block cursor-pointer overflow-hidden border-0 p-0 ${rightClass(i)}`}
                onClick={() => onOpen(i + 1)}
              >
                <AnimatedImage src={url} alt={`Foto ${i + 2}`} className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]" loading="lazy" decoding="async" />
              </button>
            ))}
          </div>
        )}
        {badge}
        {images.length > 1 && (
          <button
            type="button"
            onClick={() => (onAll ? onAll() : onOpen(0))}
            className={`absolute bottom-3 right-3 inline-flex h-10 items-center gap-2 rounded-full bg-white px-4 font-sans text-base font-medium text-ink shadow-float hover:bg-cream-strong ${FOCUS_RING}`}
          >
            <LayoutGrid aria-hidden="true" className="h-4 w-4" /> Ver las {images.length} fotos
          </button>
        )}
      </div>
    </>
  )
}

/** Ya se vendió, with the similar homes loaded only for a closed listing. */
function ClosedWithSimilar({ listing, property, photoUrl }: { listing: Listing; property: Property; photoUrl: string | null }) {
  const { data, isLoading } = useExploreListings(listing.operationType)
  return <ListingClosed listing={listing} property={property} photoUrl={photoUrl} candidates={isLoading ? undefined : data} />
}

export default function PropertyPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { pathname, hash, state: routerState } = useLocation()
  const { firebaseUser, user, isInitialized } = useAuthStore()
  const { listing, property, isLoading, failure, refetch } = useProperty(id, {
    viewerId: user?.id,
    authReady: isInitialized,
  })
  const back = companyBack(routerState, listing)
  // DISC-37: the house this offer is on, when it is shared (switch webSharedHouses,
  // rules flag sharedHousesRead). Null: the page as before.
  // PUB-21b: the same read gives a «se vendió» claim running on the house (A17).
  const { offers: houseOffers, soldClaim } = useHouseRead(listing)
  const [offersSheetOpen, setOffersSheetOpen] = useState(false)
  // Which offer the person is contacting: the page's own, or one of the house's
  // others. A ref as well, so the automatic carry-on after signing in or the
  // code reaches the same offer the person chose.
  const [contactTarget, setContactTarget] = useState<Listing | null>(null)
  const contactTargetRef = useRef<Listing | null>(null)
  // The old reveal (switch webContactFlow off): which offer's number it is.
  const [revealedFor, setRevealedFor] = useState<string | null>(null)
  // ADR-051: Apariciones is owner-only; only the owner's page ever asks for it.
  // Called before any early return (hook order — see PropertyPage.hooks.test).
  const viewerIsOwner = !!user && !!listing && user.id === listing.ownerId
  const ownerApariciones = useListingsApariciones(viewerIsOwner && id ? [id] : [], viewerIsOwner ? user?.id : undefined)
  const [showAuthModal, setShowAuthModal] = useState(false)
  // Signed in, no saved profile (feature audit 2026-11-02).
  const [showProfileNotFound, setShowProfileNotFound] = useState(false)
  // Set only when the server says no phone is attached to this account,
  // so the gate can say "otra vez" instead of contradicting the profile
  // page, which shows the number as verified.
  const [phoneNeedsReverification, setPhoneNeedsReverification] = useState(false)
  const [showShareModal, setShowShareModal] = useState(false)
  // Full-screen photos (DISC-04, w-x-gallery), opened from the page's photos.
  const [galleryOpen, setGalleryOpen] = useState(false)
  const [galleryStart, setGalleryStart] = useState(0)
  // GAP-01 (w-x-photogrid): «Ver las N fotos» opens every photo as a grid first —
  // for this listing only (another listing's page opens without it).
  const [gridFor, setGridFor] = useState<string | null>(null)
  const gridOpen = gridFor !== null && gridFor === id
  // Arrived straight from publishing (ADR-043): offer to share, once.
  const { justPublished, dismiss: dismissPublished } = useJustPublished()
  // MUST stay up here with the other hooks. This lived further down, next to
  // the WhatsApp handler it belongs to, where it replaced a plain `const` in
  // ADR-015 Phase 3.4 — but that spot is BELOW the `isLoading` and `not found`
  // early returns. A const there is fine; a hook there is not. The first render
  // returned early and never ran it, the second ran it, and React threw #310
  // ("rendered more hooks than during the previous render"), which the error
  // boundary turned into "Algo salió mal" on EVERY property page.
  const [contactLoading, setContactLoading] = useState(false)
  // The number, once the server has handed it over: shown with LLAMAR and
  // COPIAR beside WhatsApp (ADR-046 #6). Same rule as above: a hook, so it
  // lives up here, above the early returns.
  const [revealedPhone, setRevealedPhone] = useState<string | null>(null)
  // Phone only: the WhatsApp address, offered as a button in the panel
  // instead of leaving the page on its own (review 2026-11-02, decision).
  const [revealedWhatsAppUrl, setRevealedWhatsAppUrl] = useState<string | null>(null)
  // DISC-21: the contact flow over the listing (switch `webContactFlow`, off
  // on production). Off: the gate and hand-off below, unchanged.
  const contactFlowOn = useCapabilitySwitch(CONTACT_FLOW_SWITCH)
  // VAR-08 (switch phoneContact): the gate's drawn words on a phone (m-w-gate).
  const phoneContactOn = usePhoneContact()
  // ONB-04 (switch webContactStates, with webContactFlow): the contact path's
  // drawn states. «Confirma tu correo» lives in DISC-11's Entrar window, so it
  // needs webAccount too; without it the old gate to the steps stays.
  const contactStatesOn = useContactStates()
  const webAccountOn = useWebAccount()
  const verifyGateOn = contactStatesOn && webAccountOn
  // ALN-05 (switch webConceptAlign, off on production): a Reservada's contact
  // is off with the card that says why (w-listing-reserved), and the asesor
  // who attends is named from his public profile (w-listing-agent).
  const alignOn = useConceptAlign()
  const asesorName = useAsesorName(
    alignOn && listing ? answeringAsesorUid(listing) : null,
  )
  // GAP-01: the photo grid and the «ya no está en Oqupa» page (off: as before).
  const firstVisitOn = useCapabilitySwitch(FIRST_VISIT_SWITCH)
  // GAP-02 (ADR-099 #8): Reportar moves into the ⋯, with Bloquear usuario.
  const listingMoreOn = useCapabilitySwitch(LISTING_MORE_SWITCH)
  // The sign-in window, with who was signed in when it opened: only a NEW
  // session carries on by itself (a server that says "sign in" to someone
  // already signed in must not loop).
  const [signIn, setSignIn] = useState<{ fromUid: string | null } | null>(null)
  const signInOpen = signIn !== null
  const setSignInOpen = (open: boolean) => setSignIn(open ? { fromUid: firebaseUser?.uid ?? null } : null)
  // «Tu celular» over the listing; `force` when the server found no phone.
  const [phoneWindow, setPhoneWindow] = useState<{ force: boolean } | null>(null)
  // What the server handed over, kept for this person so a second tap reopens
  // the window without asking again; and whether the window is open.
  const [contactDetails, setContactDetails] = useState<{ listingId: string; phone: string; name: string | null; role: 'owner' | 'agent'; greeting: string } | null>(null)
  const [contactWindowOpen, setContactWindowOpen] = useState(false)
  // The server said the email is unconfirmed, whatever the browser's token says.
  const [emailRefused, setEmailRefused] = useState(false)
  // ONB-04: «Confirma tu correo» over the listing (w-verifygate). `carried`:
  // the gate already moved on once for this tap — a server that still says
  // "unconfirmed" gets the old gate to the steps, never the same window again.
  const [verifyGate, setVerifyGate] = useState(false)
  const verifyGateCarried = useRef(false)
  // A different person signed in must not see the previous one's number.
  useEffect(() => {
    setRevealedPhone(null)
    setRevealedWhatsAppUrl(null)
    setRevealedFor(null)
    setContactDetails(null)
    setContactWindowOpen(false)
    setPhoneWindow(null)
    setEmailRefused(false)
    setVerifyGate(false)
  }, [firebaseUser?.uid])
  // What was handed over belongs to this listing only (hostile review DISC-21 #3).
  useEffect(() => {
    setContactDetails(null)
    setContactWindowOpen(false)
    setPhoneWindow(null)
    setVerifyGate(false)
    // A sign-in started on another listing never contacts this one (r2 #1).
    setSignIn(null)
    // Nor an offer chosen on another listing's page (DISC-37).
    contactTargetRef.current = null
    setContactTarget(null)
    setOffersSheetOpen(false)
  }, [id])
  // DISC-11's «Entrar» window signs in over the page (signInSeam): once the
  // account and its profile are here, carry on to the phone or the contact.
  useEffect(() => {
    if (!signIn || !firebaseUser || !user || firebaseUser.uid === signIn.fromUid) return
    // Only an account that stays here: one going through the steps comes back
    // with #contactar and asks then, never twice and never unseen (r2 #2).
    if (landingAfterEntrar(firebaseUser, user, { phoneOverPage: true }) !== 'stay') return
    setSignIn(null)
    void handleWhatsAppClick(true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signIn, firebaseUser, user])
  // SEO meta tags
  const metaTitle = useMemo(() => {
    if (!listing || !property) return 'Propiedad - Oqupa'
    const typeLabel = PROPERTY_TYPE_LABELS[property.propertyType] ?? property.propertyType
    const distrito = property.location?.distrito
    const base = distrito ? `${typeLabel} en ${distrito} - Oqupa` : `${typeLabel} - Oqupa`
    // A sold page must not read as an available one where it is shared.
    const closed = closedLabel(listing.status)
    return closed ? `${closed} · ${base}` : base
  }, [listing, property])

  const metaDescription = useMemo(() => {
    if (!listing?.description) return undefined
    return listing.description.length > 150
      ? listing.description.slice(0, 147) + '...'
      : listing.description
  }, [listing?.description])

  const metaImage = useMemo(() => {
    if (!property) return undefined
    const firstRef = property.media?.photoKeys?.[0] ?? property.media?.propertyPhotoUrls?.[0]
    return firstRef ? fullSize(firstRef) : undefined
  }, [property])

  useDocumentMeta({
    title: metaTitle,
    description: metaDescription,
    image: metaImage,
    url: `${window.location.origin}${pathname}`,
  })

  // Firebase-only segment params, shared by listing_viewed and
  // contact_revealed. The price is the listing's own (the ad's), cut to a band
  // so the exact amount never leaves; the district, never the street.
  const segmentParams = useMemo<ListingSegmentParams>(
    () => ({
      district: property?.location?.distrito,
      propertyType: property?.propertyType,
      priceBand: listing?.price ? priceBandFor(listing.price.amount) : undefined,
      priceCurrency: listing?.price?.currency,
    }),
    [listing, property],
  )

  useEffect(() => {
    if (id && listing) {
      // District only — never the street. It gives ad targeting something
      // useful without publishing where the property actually is.
      AnalyticsLogger.listingViewed(id, property?.location?.distrito, {
        operationType: listing.operationType,
        ...segmentParams,
      })
    }
    // Keyed on the listing, not on segmentParams: a new params object for the
    // same listing must not count a second view.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, listing, property?.location?.distrito])

  // ADR-051: open for 2 seconds is a Vista, through the one server counter.
  // ADR-058: arrived from inside Oqupa, or — on the visit's first page — from where the visit came.
  const via = useMemo(() => arrivalVia(pathname, (window.history.state?.idx ?? 0) === 0), [pathname])
  useEffect(() => { if (id) listingCounts.arrivedVia(id, via) }, [id, via])
  useCountSeenWhileOpen(id, listing?.ownerId)

  // Back from the pipeline with the intent to contact: open WhatsApp now,
  // once, and drop the hash so a reload does not do it again.
  const autoContactDone = useRef(false)
  useEffect(() => {
    if (autoContactDone.current || !listing) return
    // Closed or unpublished meanwhile: nothing to contact.
    if (listing.status !== 'active') return
    // Nobody attends it yet (ACC-13): there is no contact to open.
    if (choosingLine(listing)) return
    if (!wantsAutoContact(hash)) return
    if (!firebaseUser?.emailVerified || !user?.isPhoneVerified) return
    autoContactDone.current = true
    logContactGateStep(CONTACT_GATE_STEPS.returned)
    navigate(pathname, { replace: true })
    void handleWhatsAppClick(true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listing, hash, firebaseUser, user?.isPhoneVerified])

  const photoRefs = property?.media?.photoKeys ?? property?.media?.propertyPhotoUrls ?? []
  const images = photoRefs.map(fullSize)
  // VAR-01: on a phone with the shell on, the page shows phone-sized photos
  // and fetches only those — the 1200 px copies wait for the full-screen gallery.
  const phoneShell = usePhoneShell()
  const shellSwitch = usePhoneShellSwitch()
  // VAR-03 (switch phoneListing): the drawn phone listing — loading, sheet, gallery bar, area circle.
  const phoneListing = usePhoneListing()
  const phoneWidth = usePhoneWidth()
  // The header's right-hand slot on a listing (share and heart, as drawn).
  const [headerSlot, setHeaderSlot] = useState<HTMLElement | null>(null)
  useEffect(() => { setHeaderSlot(phoneListing ? document.getElementById(LISTING_HEADER_SLOT) : null) }, [phoneListing])

  // Prefetch all gallery images when property data loads
  useEffect(() => {
    for (const url of phoneShell ? photoRefs.map(phonePhotoUrl) : images) {
      const img = new window.Image()
      img.src = url
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [images, phoneShell])

  // Compartir (DISC-04): a phone browser opens the phone's own share sheet
  // (w-x-share-phone); a computer opens Oqupa's window (w-x-share).
  const handleShare = async () => {
    if (!listing || !property || !id) return
    // VAR-03 (m-w-share): at phone width our own sheet opens, with Más for the phone's.
    if (phoneListing) { setShowShareModal(true); return }
    if (shareMode(navigator, isPhone()) === 'sheet') {
      const title = `${PROPERTY_TYPE_LABELS[property.propertyType] ?? property.propertyType}${property.location?.distrito ? ` en ${property.location.distrito}` : ''} · Oqupa`
      try {
        await navigator.share({ title, url: listingShareLink(window.location.origin, id) })
        AnalyticsLogger.shareListing(id, listing.operationType, 'native')
      } catch (err) {
        // Closing the sheet is not a failure; anything else falls back to the window.
        if (!(err instanceof Error && err.name === 'AbortError')) setShowShareModal(true)
      }
      return
    }
    setShowShareModal(true)
  }

  if (isLoading) {
    // The server sent the first paint (its own switch is on) before this page could read the switch: draw it at once.
    const first = firstPaintFor(id)
    if (phoneListing || (first && phoneWidth)) return <PhoneListingLoading first={first} />
    // VAR-01: at phone width, grey shapes where the listing will be (never a spinner on an empty page).
    if (shellSwitch) {
      return (
        <>
          <div className="min-h-screen px-4 pt-20 md:hidden"><ListingSkeleton /></div>
          <div className="hidden min-h-screen flex-col items-center justify-center gap-4 md:flex">
            <div className="h-10 w-10 animate-spin rounded-full border-4 border-primary border-t-transparent" />
            <p className="text-text-secondary">Cargando propiedad...</p>
          </div>
        </>
      )
    }
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4">
        <div className="h-10 w-10 animate-spin rounded-full border-4 border-primary border-t-transparent" />
        <p className="text-text-secondary">Cargando propiedad...</p>
      </div>
    )
  }

  // A failed load is not a deleted listing (audit 2026-11-02): an offline
  // visitor was told it no longer existed.
  if (failure === 'network') {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 px-4 text-center">
        <p className="text-text-secondary">{OFFLINE_MESSAGE}</p>
        <button
          type="button"
          onClick={() => void refetch()}
          className="mt-2 inline-flex min-h-11 items-center rounded-full bg-primary px-6 font-sans text-sm font-bold uppercase tracking-[1px] text-white hover:bg-primary-hover"
        >
          Reintentar
        </button>
      </div>
    )
  }

  if (!listing || !property) {
    if (firstVisitOn) return <ListingGone />
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 px-4 text-center">
        <h1 className="font-serif text-[28px] font-normal text-text-primary">
          Esta propiedad ya no está publicada
        </h1>
        <p className="text-text-secondary">
          Puede que se haya vendido, alquilado o retirado. Mira las que siguen disponibles en el mapa.
        </p>
        <Link
          to="/explorar"
          className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-full bg-primary px-6 py-3 font-sans text-sm font-bold uppercase tracking-[1px] text-white transition-colors hover:bg-primary-hover"
        >
          Ver propiedades disponibles
        </Link>
      </div>
    )
  }

  const isOwner = user?.id === listing.ownerId
  const view = listingPageView(listing.status, isOwner)
  // Only an active listing can be contacted; the server refuses the rest.
  const canContact = view === 'open'
  // ACC-13: nobody attends this company listing yet — no contact button, one line instead.
  const choosing = canContact ? choosingLine(listing) : null
  const gate = contactGateCopy({
    signedIn: Boolean(firebaseUser),
    emailVerified: (firebaseUser?.emailVerified ?? false) && !emailRefused,
    phoneNeedsReverification,
  })
  const showExact = listing.showExactLocation !== false
  const location = showExact
    ? [
        property.location?.urbanizacion,
        property.location?.distrito,
        property.location?.departamento,
      ]
        .filter((part, i, all) => Boolean(part) && part !== all[i - 1])
        .join(', ')
    : [property.location?.distrito, property.location?.provincia]
        .filter((part, i, all) => Boolean(part) && part !== all[i - 1])
        .join(', ')
  // The owner's switch "Mostrar la dirección exacta": the street only when it is on.
  const street = showExact ? property.location?.calle?.trim() ?? '' : ''
  const propertyTypeLabel =
    PROPERTY_TYPE_LABELS[property.propertyType] ?? property.propertyType
  // Kept only to decide whether this listing advertises a contact at all.
  // The NUMBER itself is no longer read here — see handleWhatsAppClick.

  // The number is no longer held by the client — it is requested from the
  // server, which decides whether this person may have it and records that it
  // was given out (ADR-015 Phase 3.4). The button stays visible because the
  // listing still advertises that a contact exists; only the number is gated.
  // `contactLoading` is declared with the other hooks at the top of the
  // component — it cannot live here, below the early returns.
  async function handleWhatsAppClick(auto = false, target?: Listing) {
    if (contactLoading) return
    // DISC-37: the offer chosen on a shared house; an automatic carry-on
    // reaches the one chosen before; otherwise this page's own listing.
    const chosen = target ?? (auto ? contactTargetRef.current : null) ?? listing!
    // ALN-05: this page's Reservada takes no new contacts — not even the
    // carry-on after signing in (the button is already off).
    if (alignOn && chosen.id === listing!.id && isReserved(chosen)) return
    if (!auto || target) {
      contactTargetRef.current = chosen
      setContactTarget(chosen)
    }
    const listingIdForContact = chosen.id
    // A new tap may open «Confirma tu correo» again.
    if (!auto) verifyGateCarried.current = false
    // A real tap only: the automatic retry after the pipeline is `returned`.
    if (!auto) logContactTapped(listingIdForContact, contactAuthState(firebaseUser, user))
    // DISC-21: already handed over to this person — the window again, no second disclosure.
    if (contactFlowOn && contactDetails && contactDetails.listingId === listingIdForContact) {
      setContactWindowOpen(true)
      return
    }
    setContactLoading(true)
    // The follow-up card (A11b) holds off while the number is fetched, and
    // asks on the next return to this tab once WhatsApp was opened.
    contactFollowUpCoordinator.contactStarted()
    let handedOff = false
    // Set once the server has handed the number over: a failure after that
    // (the redirect) is not a refusal and must not be reported as one.
    let revealed = false
    try {
      const contact = await contactService.getListingContact(listingIdForContact)
      revealed = true
      // Someone asked for an owner's number: the strongest intent signal the
      // site produces. Reported after the call succeeds, so a denial is not
      // counted as interest.
      // The chosen offer's own price band (a shared house's offers differ in price).
      AnalyticsLogger.contactRevealed(listingIdForContact, {
        ...segmentParams,
        priceBand: chosen.price ? priceBandFor(chosen.price.amount) : undefined,
        priceCurrency: chosen.price?.currency,
      })
      const greeting = whatsappGreeting({
        displayName: contact.displayName,
        propertyTypeLabel,
        place: whatsappAddress,
        priceText: priceInItsCurrency(chosen.price),
      })
      const waUrl = `https://wa.me/${contact.phone.replace(/[^0-9]/g, '')}?text=${encodeURIComponent(greeting)}`
      // The server has already recorded the contact, so the card is due
      // either way; it waits for the person to come back from WhatsApp.
      handedOff = true
      contactFollowUpCoordinator.contactHandedOff()
      if (contactFlowOn) {
        // DISC-21: the contact window opens over the listing — after the
        // code, by itself — and the page never leaves for WhatsApp alone.
        setEmailRefused(false)
        setContactDetails({ listingId: listingIdForContact, phone: contact.phone, name: contact.displayName, role: contact.contactRole, greeting })
        setContactWindowOpen(true)
        // ADR-058 R3: on a computer the window IS the WhatsApp hand-off (the QR
        // cannot be seen being scanned); on a phone, counted on the tap.
        if (!isPhone() && listingIdForContact) listingCounts.add(listingIdForContact, 'whatsapp')
        return
      }
      setRevealedPhone(contact.phone)
      setRevealedFor(listingIdForContact)
      if (isPhone()) {
        // A phone shows the number panel first — WHATSAPP, LLAMAR, COPIAR —
        // and never leaves the page on its own (review 2026-11-02).
        setRevealedWhatsAppUrl(waUrl)
        return
      }
      // ADR-058 R3: WhatsApp opened after the gate (the server checks the contact).
      if (listingIdForContact) listingCounts.add(listingIdForContact, 'whatsapp')
      if (auto) {
        // Returning from the pipeline: no user gesture, so a new tab would be
        // blocked by the browser — go there directly instead.
        window.location.assign(waUrl)
        return
      }
      window.open(waUrl, '_blank', 'noopener,noreferrer')
    } catch (error) {
      const reason = error instanceof ContactDenied ? error.reason : 'unavailable'
      const opensGate =
        reason === 'needs-login' ||
        reason === 'needs-phone-verification' ||
        reason === 'needs-phone-reverification' ||
        reason === 'needs-email-verification'
      // Only dead ends count as failures; a refusal that opens the account gate
      // is gate_shown. The app pre-checks locally and never asks the server in
      // those cases, so this keeps the two apps' numbers comparable.
      if (!revealed && !opensGate) {
        logContactRevealFailed(listingIdForContact, error instanceof ContactDenied ? error : null)
      }
      const flowStep = contactFlowOn && opensGate
        ? contactStepForDenial(reason, {
            signedIn: Boolean(firebaseUser),
            emailVerified: Boolean(firebaseUser?.emailVerified),
            hasName: Boolean(user?.name),
            phoneVerified: Boolean(user?.isPhoneVerified),
          })
        : null
      if (
        contactFlowOn && verifyGateOn && opensGate && firebaseUser &&
        !verifyGateCarried.current &&
        canShowVerifyGate(firebaseUser) &&
        opensVerifyGate(reason, Boolean(firebaseUser.emailVerified))
      ) {
        // ONB-04 (w-verifygate): the email first, over the listing.
        logContactGateStep(CONTACT_GATE_STEPS.gateShown)
        setVerifyGate(true)
      } else if (flowStep === 'sign-in' || flowStep === 'phone') {
        logContactGateStep(CONTACT_GATE_STEPS.gateShown)
        if (flowStep === 'sign-in') setSignInOpen(true)
        // "Otra vez" only when our own record says the number WAS verified:
        // the server answers the same for anyone with no phone linked
        // (hostile review DISC-21 #1; the 2026-10-24 rule below).
        else setPhoneWindow({ force: reason === 'needs-phone-reverification' && user?.isPhoneVerified === true })
      } else if (opensGate) {
        if (contactFlowOn) setEmailRefused(reason === 'needs-email-verification')
        // "Otra vez" only when our own record says the number WAS verified.
        // The server gives the same answer to anyone with no phone attached,
        // and a brand-new person was being told to verify "again" a number
        // they never verified (staging, 2026-10-24).
        setPhoneNeedsReverification(
          reason === 'needs-phone-reverification' && user?.isPhoneVerified === true,
        )
        setShowAuthModal(true)
        logContactGateStep(CONTACT_GATE_STEPS.gateShown)
      } else if (reason === 'profile-incomplete') {
        // No saved profile: a person fixes it — Ayuda's WhatsApp, no gate.
        setShowProfileNotFound(true)
      } else {
        toast.error(contactFailureMessage(reason, navigator.onLine !== false))
      }
    } finally {
      if (!handedOff) contactFollowUpCoordinator.contactEndedWithoutHandOff()
      setContactLoading(false)
    }
  }
  const whatsappAddress = showExact
    ? [
        property.location?.calle,
        property.location?.urbanizacion,
        property.location?.distrito,
        property.location?.departamento,
      ]
        .filter(Boolean)
        .join(', ')
    : property.location?.distrito ?? ''

  const offerer = offererOf(listing, { asesorName })
  // ALN-05: a Reservada takes no new contacts — the button is off, the card says why.
  const reservedOff = alignOn && isReserved(listing)
  const since = publishedAgo(listing.publishedAt ?? listing.createdAt)
  const priceText = priceWithPeriod(listing.price, listing.operationType, property.rentalDurationType)
  const title = property.location?.distrito ? `${propertyTypeLabel} en ${property.location.distrito}` : propertyTypeLabel
  const photo = photoRefs[0] ? cardImage(photoRefs[0]) : null
  // DISC-37: a shared house — «Lo ofrecen N» with every offer as an equal row;
  // or this offer closed while others still offer it (one line on top).
  const sharedRows = houseOffers ? offerRowsOf(houseOffers.offers, houseOffers.house) : null
  const offerClosed = !!houseOffers?.view.offerClosed
  const housePanel = !!sharedRows && sharedRows.length >= 2
  const soleOther = offerClosed && sharedRows?.length === 1 ? sharedRows[0]! : null
  // «Desde» only when an offer on the page really asks that price (a stale summary never shows a price nobody offers).
  const summaryMin = housePanel ? houseOffers!.view.minPrice : null
  const minPrice = summaryMin && sharedRows!.some((r) => r.listing.price?.amount === summaryMin.amount && r.listing.price?.currency === summaryMin.currency) ? summaryMin : null
  const headPrice = minPrice ?? soleOther?.listing.price ?? listing.price
  const headBase = `${minPrice ? 'Desde ' : ''}${priceInItsCurrency(headPrice)}`
  const headPeriod = priceWithPeriod(headPrice, listing.operationType, property.rentalDurationType).slice(priceInItsCurrency(headPrice).length).trim()
  const newestAt = housePanel ? houseOffers!.view.newestAt : null
  const mapPoint = listingMoreOn ? listingMapPoint(listing, property) : null
  const areaPoint = phoneListing ? listingMapPoint(listing, property) : null
  // Whose contact is being opened, for the button that says so.
  const busyId = contactLoading ? (contactTarget?.id ?? listing.id) : null
  const contactOffer = (target: Listing) => {
    // The new contact window opens over the page: the sheet steps aside. The
    // old reveal shows the number inside the sheet, so it stays.
    if (contactFlowOn) setOffersSheetOpen(false)
    void handleWhatsAppClick(false, target)
  }
  const revealedUnder = (target: Listing) =>
    revealedPhone && revealedFor === target.id ? (
      <div className="mt-3">
        <RevealedContact phone={revealedPhone} whatsappUrl={revealedWhatsAppUrl} onWhatsApp={() => listingCounts.add(target.id, 'whatsapp')} />
      </div>
    ) : null
  // The page's own address for the contact window's "Escanea…" box and the sign-in's way back.
  const targetPath = contactTarget && contactTarget.id !== listing.id ? `/property/${contactTarget.id}` : pathname
  const targetOfferer = contactTarget && contactTarget.id !== listing.id ? offererOf(contactTarget) : offerer
  const facts: { icon: ReactNode; label: string }[] = [
    property.specs?.bedroomCount != null ? { icon: <BedDouble />, label: bedroomsLabel(property.specs.bedroomCount, { propertyType: property.propertyType }) } : null,
    bathroomsLabel(property.specs?.bathroomCount) ? { icon: <Bath />, label: bathroomsLabel(property.specs?.bathroomCount)! } : null,
    property.propertyType === 'habitacion' && property.specs?.hasPrivateBathroom != null
      ? { icon: <Bath />, label: property.specs.hasPrivateBathroom ? 'Baño privado' : 'Baño compartido' } : null,
    property.specs?.totalAreaInSquareMeters != null ? { icon: <Ruler />, label: `${property.specs.totalAreaInSquareMeters.toLocaleString('es-PE')} m²` } : null,
    parkingLabel(property.specs?.availableParkingSpaces) ? { icon: <Car />, label: parkingLabel(property.specs?.availableParkingSpaces)! } : null,
  ].filter(Boolean) as { icon: ReactNode; label: string }[]

  const shareButton = (light = false) => (
    <button
      type="button"
      onClick={() => void handleShare()}
      className={light
        ? 'inline-flex min-h-11 items-center gap-2 rounded-full px-3 font-sans text-base font-medium text-white hover:bg-white/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-white'
        : `inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-full border border-border bg-white font-sans text-sm font-medium uppercase tracking-wide text-ink-secondary transition-colors hover:bg-cream-strong sm:px-4 ${FOCUS_RING}`}
      aria-label={light ? undefined : 'Compartir'}
    >
      <Share2 aria-hidden="true" className={light ? 'h-4 w-4' : 'h-[18px] w-[18px] sm:h-4 sm:w-4'} />
      {light ? 'Compartir' : <span aria-hidden="true" className="hidden sm:inline">Compartir</span>}
    </button>
  )

  // The contact bar: at the foot of a phone's screen, inside the panel on a computer.
  const contactBar = (target: Listing, barPrice: string, off = false) => (
    // On a phone this bar sits at the foot of the screen; on a computer, in the panel.
    <div className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-white px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))] shadow-float lg:static lg:z-auto lg:border-0 lg:bg-transparent lg:p-0 lg:shadow-none">
      {revealedPhone && revealedFor === target.id && <RevealedContact phone={revealedPhone} whatsappUrl={revealedWhatsAppUrl} onWhatsApp={() => listingCounts.add(target.id, 'whatsapp')} />}
      <div className={`flex items-center gap-3 ${revealedPhone && revealedFor === target.id ? 'mt-3' : ''}`}>
        <p className="min-w-0 flex-1 truncate font-sans text-lg font-bold text-ink lg:hidden">{barPrice}</p>
        <button
          type="button"
          onClick={() => void handleWhatsAppClick(false, target.id === listing.id ? undefined : target)}
          disabled={contactLoading || off}
          aria-busy={contactLoading}
          className={off
            ? 'inline-flex h-[52px] flex-none cursor-not-allowed items-center justify-center gap-2 whitespace-nowrap rounded-full bg-surface-strong px-5 font-sans text-button font-bold uppercase tracking-[1px] text-ink-secondary lg:w-full'
            : `inline-flex h-[52px] flex-none items-center justify-center gap-2 whitespace-nowrap rounded-full bg-secondary px-5 font-sans text-button font-bold uppercase tracking-[1px] text-white transition-colors hover:bg-green-d active:scale-[0.98] disabled:cursor-wait disabled:opacity-70 lg:w-full ${FOCUS_RING}`}
        >
          <WhatsAppGlyph size={20} />
          {contactLoading ? 'Abriendo WhatsApp…' : (
            <>
              <span className="lg:hidden">{phoneListing ? PHONE_LISTING_WORDS.contact : 'WhatsApp'}</span>
              <span className="hidden lg:inline">Escríbele por WhatsApp</span>
            </>
          )}
        </button>
      </div>
    </div>
  )

  if (view === 'closed' && !offerClosed) {
    return (
      <div className="min-h-screen bg-background pb-12 pt-20">
        <ClosedWithSimilar listing={listing} property={property} photoUrl={photo} />
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-background pb-28 pt-20 lg:pb-12">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 sm:pt-5">
        {/* DISC-25: opened from an inmobiliaria's page, back says «Volver a Sol del Norte» (phones too). */}
        <p className={`mb-3 items-center gap-2 font-sans text-sm text-ink-secondary ${back ? 'flex' : 'hidden sm:flex'}`}>
          <Link to={back ? back.path : '/explorar'} className={`inline-flex min-h-11 min-w-0 items-center gap-2 font-medium text-secondary hover:text-green-d ${FOCUS_RING}`}>
            <ArrowLeft aria-hidden="true" className="h-[18px] w-[18px] flex-none" /> <span className="truncate">{back ? `Volver a ${back.name}` : 'Volver al mapa'}</span>
          </Link>
          {property.location?.distrito && <span>· {property.location.distrito} · {propertyTypeLabel}</span>}
        </p>

        {offerClosed && sharedRows && <OfferClosedLine others={sharedRows.length} />}
        {!offerClosed && soldClaim && <SoldClaimLine text={soldClaim} />}

        <ListingPhotos images={images} refs={photoRefs} phoneShell={phoneShell} onOpen={(i) => { setGalleryStart(i); setGalleryOpen(true) }} onAll={firstVisitOn ? () => setGridFor(id ?? null) : undefined} boosted={isBoostLive(listing)} />

        <div className="mt-5 grid grid-cols-1 gap-6 lg:mt-6 lg:grid-cols-[1fr_400px] lg:grid-rows-[auto_1fr] lg:gap-x-12 lg:gap-y-6">
          {/* Left column, top — the home at a glance */}
          <div className="min-w-0 lg:col-start-1 lg:row-start-1">
            {view === 'owner-only' && (
              <div role="status" className="mb-4 rounded-xl border border-border bg-cream-strong px-4 py-3">
                <p className="text-sm text-ink">{ownerOnlyNote(listing.status)}</p>
              </div>
            )}

            <div className="flex items-center gap-3">
              {/* The chips and the date wrap among themselves, so the buttons never drop to a line of their own. */}
              <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-2">
              <span className="inline-flex h-7 items-center rounded-full bg-green-soft px-3 font-sans text-sm font-medium uppercase tracking-[0.6px] text-green-d">
                {listing.operationType === 'alquiler' ? 'Alquiler' : 'Venta'}
              </span>
              {/* LST-12: Reservada — the stored status is still active. Ink on white, yellow dot (never yellow text). */}
              {isReserved(listing) && (
                <span data-testid="reserved-chip" className="inline-flex h-7 items-center gap-1.5 rounded-full bg-white px-3 font-sans text-sm font-medium uppercase tracking-[0.6px] text-ink inset-ring-1 inset-ring-border">
                  <span aria-hidden="true" className="size-2 rounded-full bg-accent" />
                  {listingStatusWord(listing, property.propertyType)}
                </span>
              )}
              {newestAt !== null ? (
                <span className="font-sans text-sm text-ink-secondary">
                  <span className="lg:hidden">{publishedAgo(new Date(newestAt))}</span>
                  <span className="hidden lg:inline">La oferta más reciente: {offerAgo(newestAt)}</span>
                </span>
              ) : since && <span className="font-sans text-sm text-ink-secondary">{since}</span>}
              </div>
              <div className="ml-auto flex shrink-0 items-center gap-2">
                {/* VAR-03: on a phone with phoneListing these two live in the header, as drawn. */}
                <div className={phoneListing ? 'flex items-center gap-2 max-md:hidden' : 'contents'}>
                {view !== 'owner-only' && shareButton()}
                {canContact && <SaveButton listingId={listing.id} variant="page" className="min-h-11 min-w-11 justify-center bg-white max-sm:px-0 max-sm:[&>span]:sr-only" />}
                </div>
                {/* GAP-02 (A25 w-x-listingmore): the app's choices. Not on your own. */}
                {listingMoreOn && !isOwner && view !== 'owner-only' && (
                  <ListingMoreMenu
                    listing={listing}
                    offerer={offerer}
                    offers={sharedRows && sharedRows.length > 0 ? sharedRows : [{ listing, offerer }]}
                    point={mapPoint}
                    place={[title, street].filter(Boolean).join(' · ') || null}
                    photoUrl={photoRefs[0] ? thumbnail(photoRefs[0]) : null}
                  />
                )}
              </div>
            </div>

            {isReserved(listing) && !reservedOff && (
              <p role="status" className="mt-3 font-sans text-base text-ink">{reservedLine(property.propertyType)}</p>
            )}

            <p className="mt-4 whitespace-nowrap font-serif text-[28px] font-normal leading-tight text-secondary lg:text-[40px]">
              {headBase}
              {headPeriod && (
                <span className="ml-1.5 font-sans text-base text-ink-secondary lg:text-lg">{headPeriod}</span>
              )}
            </p>
            <h1 className={`mt-1 font-serif text-[22px] font-normal leading-snug text-ink ${phoneListing ? 'max-md:font-sans max-md:text-base max-md:leading-normal' : ''}`}>{title}</h1>
            {location && (
              <p className="mt-1.5 flex items-start gap-1.5 font-sans text-base text-ink-secondary">
                <MapPin aria-hidden="true" className="mt-[3px] h-[18px] w-[18px] shrink-0" />
                {/* The chip drops under the place when both do not fit; it never squeezes the place. */}
                <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                  <span>
                    {street && <span className={`block font-medium text-ink ${phoneListing ? 'max-md:font-normal' : ''}`}>{street}</span>}
                    <span className="block">{location}</span>
                  </span>
                  {!showExact && (
                    <span className="rounded-full bg-surface-muted px-2 py-0.5 text-sm font-medium text-ink-secondary">Ubicación aproximada</span>
                  )}
                </span>
              </p>
            )}

            {facts.length > 0 && (
              <ul className="mt-5 flex max-w-[640px] rounded-[18px] sm:grid sm:auto-cols-fr sm:grid-flow-col bg-white py-3.5 shadow-card inset-ring-1 inset-ring-border/70">
                {facts.map((f, i) => (
                  <li key={f.label} className={`flex flex-auto flex-col items-center justify-center gap-1 px-1.5 text-center sm:flex-row sm:gap-2 sm:px-2 ${i ? 'border-l border-border' : ''}`}>
                    <span aria-hidden="true" className="text-secondary [&>svg]:h-[22px] [&>svg]:w-[22px]">{f.icon}</span>
                    {phoneListing ? (() => {
                      const parts = factParts(f.label)
                      return parts ? (
                        <>
                          <span className="flex flex-col items-center sm:hidden"><span className="font-sans text-base font-medium leading-none text-ink">{parts.value}</span><span className="mt-1 font-sans text-[12.5px] leading-none text-ink-secondary">{parts.unit}</span></span>
                          <span className="hidden whitespace-nowrap font-sans text-sm font-medium text-ink sm:inline sm:text-[15px]">{f.label}</span>
                        </>
                      ) : <span className="whitespace-nowrap font-sans text-sm font-medium text-ink sm:text-[15px]">{f.label}</span>
                    })() : <span className="whitespace-nowrap font-sans text-sm font-medium text-ink sm:text-[15px]">{f.label}</span>}
                  </li>
                ))}
              </ul>
            )}

            <p className={`mt-3 inline-flex items-center gap-1.5 font-sans text-sm text-ink-secondary ${phoneListing ? 'max-md:hidden' : ''}`}>
              <Eye aria-hidden="true" className="h-4 w-4 shrink-0" />
              <span>
                {openedPhrase(listing.viewCount ?? 0, property.propertyType)}
                {/* ADR-051: the owner's second number, owner-only. */}
                {viewerIsOwner && ownerApariciones.total !== undefined && <> · {shownPhrase(ownerApariciones.total)}</>}
              </span>
            </p>

          </div>

          {/* Right column — who offers it, and the way to reach them */}
          <aside className="space-y-4 lg:sticky lg:top-24 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:h-fit lg:self-start">
            {housePanel ? (
              <>
                {/* DISC-37, computer (w-listing): every offer as an equal row. */}
                <div className="hidden lg:block">
                  <HouseOfferersPanel rows={sharedRows!} onContact={contactOffer} busyId={busyId} revealed={revealedUnder} />
                </div>
                {/* Phone (m-w-listing): «Lo ofrecen 2» under the facts; it opens the sheet. */}
                <div className="lg:hidden">
                  <HouseOffersRow
                    rows={sharedRows!}
                    range={offersPriceRange(sharedRows!.map((r) => r.listing.price), listing.operationType, property.rentalDurationType)}
                    onOpen={() => setOffersSheetOpen(true)}
                  />
                </div>
                {/* The phone's contact bar: the lowest price, and CONTACTAR opens the offers. */}
                <div className="fixed inset-x-0 bottom-0 z-30 flex items-center gap-3 border-t border-border bg-white px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))] shadow-float lg:hidden">
                  <div className="min-w-0 flex-1">
                    {minPrice && <p className="font-sans text-[13px] leading-4 text-ink-secondary">Desde</p>}
                    <p className="truncate font-sans text-lg font-bold text-ink">{priceWithPeriod(headPrice, listing.operationType, property.rentalDurationType)}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setOffersSheetOpen(true)}
                    aria-haspopup="dialog"
                    className={`inline-flex h-[52px] flex-none items-center justify-center gap-2 whitespace-nowrap rounded-full bg-secondary px-5 font-sans text-button font-bold uppercase tracking-[1px] text-white transition-colors hover:bg-green-d active:scale-[0.98] ${FOCUS_RING}`}
                  >
                    <WhatsAppGlyph size={20} /> Contactar
                  </button>
                </div>
                <HouseOffersSheet
                  open={offersSheetOpen}
                  onClose={() => setOffersSheetOpen(false)}
                  rows={sharedRows!}
                  onContact={contactOffer}
                  busyId={busyId}
                  revealed={revealedUnder}
                />
              </>
            ) : soleOther ? (
              // A closed offer whose house one other still offers: that one, as the single panel.
              <OfferersPanel offerer={soleOther.offerer} since={null} contact={soleOther.choosing ? (
                <p className="font-sans text-[15px] leading-[22px] text-ink-secondary">{soleOther.choosing}</p>
              ) : contactBar(soleOther.listing, priceWithPeriod(soleOther.listing.price, soleOther.listing.operationType, property.rentalDurationType))} />
            ) : (
              <OfferersPanel
                offerer={offerer}
                since={null}
                notice={reservedOff && canContact ? reservedCard(property.propertyType) : null}
                note={alignOn && offerer.handledBy && canContact && !choosing && !reservedOff ? HANDLED_BY_NOTE : null}
                contact={choosing ? (
                  <p className="font-sans text-[15px] leading-[22px] text-ink-secondary">{choosing}</p>
                ) : canContact ? contactBar(listing, priceText, reservedOff) : null}
              />
            )}

            {/* Owner boost section */}
            {isOwner && listing.status === 'active' && (<>
              {isBoostLive(listing) && (
                <div className="rounded-xl border border-boost/40 bg-boost/10 p-4">
                  <div className="flex items-center gap-2">
                    <Sparkles className="h-5 w-5 text-boost" />
                    <span className="text-sm font-semibold text-ink">
                      Tu publicación está destacada
                    </span>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-3 text-xs text-ink-secondary">
                    {listing.boostTier && (
                      <span>Plan: {BOOST_TIER_LABELS[listing.boostTier]}</span>
                    )}
                    {listing.boostedUntil && (
                      <span>
                        Vence: {listing.boostedUntil.toLocaleDateString('es-PE', {
                          day: 'numeric',
                          month: 'long',
                          year: 'numeric',
                        })}
                      </span>
                    )}
                    {listing.boostedUntil && (
                      <span>
                        ({boostDaysLeft(listing.boostedUntil, listing.boostTier)} días restantes)
                      </span>
                    )}
                  </div>
                </div>
              )}
              {/* Boost for owner: available, not promoted (ADR-042, ADR-043
                  D17) — a plain secondary button, not an amber call to action.
                  The flow stays mounted once boosted, so its confirmation is
                  not lost when the page refreshes underneath it. */}
              <BoostPurchaseFlow listingId={listing.id} placement="listing_page">
                {(openFlow) => !isBoostLive(listing) && (
                  <Button onClick={openFlow} className="w-full">
                    Destacar mi propiedad
                  </Button>
                )}
              </BoostPurchaseFlow>
            </>)}
          </aside>

          {/* The rest of the home — under the panel on a phone, under the top part on a computer */}
          <div className="min-w-0 lg:col-start-1">
            {listing.description && (
              <section className="lg:mt-1">
                <h2 className="font-serif text-[22px] font-normal text-ink">{aboutHeading(property.propertyType)}</h2>
                {phoneListing ? (
                  <div className="mt-2"><ReadMore text={listing.description} /></div>
                ) : (
                  <p className="mt-2 max-w-[640px] whitespace-pre-line font-sans text-base leading-relaxed text-ink">{listing.description}</p>
                )}
              </section>
            )}

            {/* VAR-03 (m-w-listing-2): where it is, as an area circle — never the exact point. */}
            {phoneListing && areaPoint && <AreaCircle point={areaPoint} place={location} exactShown={showExact} />}

            {/* Reportar, as in the app (ADR-046 #5). Not on your own. */}
            {!listingMoreOn && !isOwner && view !== 'owner-only' && (
              <div className={listing.description ? 'mt-6' : ''}>
                <ReportListing listingId={listing.id} ownerUserId={listing.ownerId} />
              </div>
            )}
          </div>

        </div>
      </div>

      {/* GAP-01: every photo as a grid (w-x-photogrid); a click opens the one-by-one view over it. */}
      {gridOpen && (
        <PhotoGridView
          images={images}
          title={title}
          paused={galleryOpen}
          credit={offerer.name}
          onOpen={(i) => { setGalleryStart(i); setGalleryOpen(true) }}
          onClose={() => setGridFor(null)}
          actions={<>
            {view !== 'owner-only' && shareButton()}
            {canContact && <SaveButton listingId={listing.id} variant="page" className="min-h-11 min-w-11 justify-center bg-white max-sm:px-0 max-sm:[&>span]:sr-only" />}
          </>}
        />
      )}

      {phoneListing && headerSlot && view !== 'owner-only' && createPortal(
        <>
          <button type="button" onClick={() => void handleShare()} aria-label="Compartir" className={`inline-flex size-10 items-center justify-center rounded-full text-ink ${FOCUS_RING}`}>
            <Share2 aria-hidden="true" className="h-[21px] w-[21px]" />
          </button>
          {canContact && <SaveButton listingId={listing.id} variant="plain" className="size-10" />}
        </>,
        headerSlot,
      )}

      {/* Full-screen photos (w-x-gallery) */}
      {galleryOpen && (
        <GalleryModal
          images={images}
          startIndex={galleryStart}
          onClose={() => setGalleryOpen(false)}
          actions={view !== 'owner-only' ? shareButton(true) : null}
          footer={phoneListing && canContact && !choosing && !reservedOff ? (
            <button
              type="button"
              onClick={() => { setGalleryOpen(false); if (housePanel) setOffersSheetOpen(true); else void handleWhatsAppClick() }}
              className={`inline-flex h-[52px] w-full items-center justify-center gap-2 rounded-full bg-secondary px-5 font-sans text-button font-bold uppercase tracking-[1px] text-white ${FOCUS_RING}`}
            >
              <WhatsAppGlyph size={19} /> {PHONE_LISTING_WORDS.contact}
            </button>
          ) : undefined}
        />
      )}

      {/* Just published: the share prompt the wizard used to show */}
      {justPublished && isOwner && (
        <PublishedSharePrompt listing={listing} property={property} onClose={dismissPublished} />
      )}

      {/* Compartir on a computer (w-x-share) */}
      {phoneListing ? (
        <PhoneShareSheet
          isOpen={showShareModal}
          onClose={() => setShowShareModal(false)}
          listingId={listing.id}
          operationType={listing.operationType}
          title={title}
          price={priceText}
          photoUrl={photo}
        />
      ) : <ShareListingWindow
        isOpen={showShareModal}
        onClose={() => setShowShareModal(false)}
        listingId={listing.id}
        operationType={listing.operationType}
        title={title}
        price={priceText}
        photoUrl={photo}
      />}

      {showProfileNotFound && <ProfileNotFoundDialog onClose={() => setShowProfileNotFound(false)} />}

      {/* DISC-21: the contact flow over the listing (switch webContactFlow). */}
      {contactFlowOn && (() => {
        const words = gateWords(targetOfferer)
        const beds = property.specs?.bedroomCount
        const area = property.specs?.totalAreaInSquareMeters
        const targetPrice = contactTarget && contactTarget.id !== listing.id
          ? priceWithPeriod(contactTarget.price, contactTarget.operationType, property.rentalDurationType)
          : priceText
        const facts = [targetPrice, beds ? `${beds} hab.` : null, area ? `${area} m²` : null].filter(Boolean).join(' · ')
        return (
          <>
            <ContactSignIn
              open={signInOpen}
              title={words.title}
              body={phoneContactOn ? drawnGateBody(targetOfferer) : words.body}
              returnTo={contactReturnUrl(targetPath)}
              onClose={() => {
                logContactGateStep(CONTACT_GATE_STEPS.gateDismissed)
                setSignInOpen(false)
              }}
              onLeaveToSignIn={() => {
                logContactGateStep(CONTACT_GATE_STEPS.gateCreateAccount)
                setSignInOpen(false)
              }}
              // Signed in again as the same account: nothing new carries on, so
              // the gate is free to open on the next press (r2 #3).
              onSignedIn={() => setSignIn((s) => (s && s.fromUid === useAuthStore.getState().firebaseUser?.uid ? null : s))}
            />
            {verifyGateOn && (
              <ContactVerifyGate
                open={verifyGate}
                returnTo={contactReturnUrl(targetPath)}
                onConfirmed={() => {
                  setVerifyGate(false)
                  // Closed as signed in is not proof: a sign-in inside the
                  // window (after Cámbialo) may still be unconfirmed (hostile r1 #4).
                  if (!useAuthStore.getState().firebaseUser?.emailVerified) return
                  verifyGateCarried.current = true
                  void handleWhatsAppClick(true)
                }}
                onClose={() => {
                  logContactGateStep(CONTACT_GATE_STEPS.gateDismissed)
                  setVerifyGate(false)
                }}
              />
            )}
            <ContactPhoneWindow
              // Another person on this tab starts with an empty number and no wait (r2 #4).
              key={firebaseUser?.uid ?? 'guest'}
              open={phoneWindow !== null}
              forcePhone={phoneWindow?.force ?? false}
              states={contactStatesOn}
              // ONB-04 (w-phone-taken): «Entrar con esa cuenta» — this account
              // signs out and Entrar opens over the listing with the gate's
              // words; only a DIFFERENT account carries on by itself.
              onUseOtherAccount={contactStatesOn ? () => {
                const from = firebaseUser?.uid ?? null
                void authService.logout().then(
                  () => {
                    setPhoneWindow(null)
                    setSignIn({ fromUid: from })
                  },
                  () => toast.error('No pudimos cerrar tu sesión. Intenta de nuevo.'),
                )
              } : undefined}
              onClose={() => {
                logContactGateStep(CONTACT_GATE_STEPS.gateDismissed)
                setPhoneWindow(null)
              }}
              onVerified={() => {
                setPhoneWindow(null)
                void handleWhatsAppClick(true)
              }}
            />
            {contactDetails && contactDetails.listingId === (contactTarget?.id ?? listing.id) && (
              <ContactWindow
                open={contactWindowOpen}
                onClose={() => setContactWindowOpen(false)}
                device={isPhone() ? 'phone' : 'computer'}
                name={contactDetails.name?.trim() || targetOfferer.name}
                line={contactDetails.role === 'agent' ? 'Asesor' : 'Dueño directo'}
                personPhotoUrl={targetOfferer.photoKey ? thumbnail(targetOfferer.photoKey) : null}
                listingTitle={title}
                listingFacts={facts}
                photoUrl={photo}
                phone={contactDetails.phone}
                greeting={contactDetails.greeting}
                onWhatsApp={() => { if (isPhone()) listingCounts.add(contactDetails.listingId, 'whatsapp') }}
              />
            )}
          </>
        )
      })()}

      {/* Auth required modal */}
      <AnimatePresence>
        {showAuthModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            role="dialog"
            aria-modal="true"
            aria-label={gate.title}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-4 backdrop-blur-sm"
            onClick={(e) => {
              if (e.target === e.currentTarget) {
                logContactGateStep(CONTACT_GATE_STEPS.gateDismissed)
                setShowAuthModal(false)
              }
            }}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 8 }}
              transition={{ duration: 0.2, ease: 'easeOut' }}
              className="w-full max-w-sm rounded-2xl bg-white p-4 sm:p-6 shadow-xl"
            >
              <h3 className="font-serif text-[22px] font-normal leading-snug text-text-primary">
                {gate.title}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-text-secondary">
                {gate.body}
              </p>
              <div className="mt-6 flex flex-col gap-3">
                <button
                  onClick={() => {
                    logContactGateStep(
                      firebaseUser ? CONTACT_GATE_STEPS.gateVerify : CONTACT_GATE_STEPS.gateCreateAccount,
                    )
                    setShowAuthModal(false)
                    setReturnUrl(contactReturnUrl(targetPath))
                    navigate(gate.primary.to)
                  }}
                  className="flex w-full items-center justify-center rounded-xl bg-primary px-6 py-3 font-bold uppercase tracking-wider text-white transition-all duration-200 hover:bg-primary-hover active:scale-[0.97]"
                >
                  {gate.primary.label}
                </button>
                {gate.secondary && (
                  <button
                    onClick={() => {
                      logContactGateStep(CONTACT_GATE_STEPS.gateHaveAccount)
                      setShowAuthModal(false)
                      setReturnUrl(contactReturnUrl(targetPath))
                      navigate(gate.secondary!.to)
                    }}
                    className="flex w-full items-center justify-center rounded-xl border border-border px-6 py-3 font-medium text-text-secondary transition-colors hover:bg-black/5"
                  >
                    {gate.secondary.label}
                  </button>
                )}
                <button
                  onClick={() => {
                    logContactGateStep(CONTACT_GATE_STEPS.gateDismissed)
                    setShowAuthModal(false)
                  }}
                  className="flex min-h-12 w-full items-center justify-center rounded-xl px-6 py-2 text-sm text-text-secondary transition-colors hover:bg-black/5"
                >
                  Ahora no
                </button>
                {firebaseUser && (
                  <button
                    onClick={async () => {
                      // Counted as a way out of the gate, so gate_shown still
                      // reconciles with its exits (review 2026-10-24).
                      logContactGateStep(CONTACT_GATE_STEPS.gateDismissed)
                      try {
                        await switchAccount({
                          logout: () => authService.logout(),
                          navigate,
                          returnTo: contactReturnUrl(targetPath),
                        })
                      } catch {
                        toast.error('No pudimos cerrar tu sesión. Revisa tu conexión e intenta de nuevo.')
                      }
                    }}
                    className="mx-auto min-h-12 px-4 font-sans text-xs font-bold uppercase tracking-[1px] text-text-secondary hover:text-text-primary"
                  >
                    Usar otra cuenta
                  </button>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
