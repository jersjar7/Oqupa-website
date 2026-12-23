// PUB-08 — /publicar, the website's publishing wizard in the concept's look
// (w-pub1, w-x-pub2, w-x-pub3, w-pub4; phone m-w-pub1…m-w-pub4). Its own
// page, outside the site's menus: a top bar with the four steps and the
// draft saving itself, the step, "Así la verán" at the right on a computer,
// and ATRÁS / SIGUIENTE / PUBLICAR at the bottom.
//
// The draft is the same one the older wizard keeps (listingFormStore,
// ADR-043 D11): kept in this browser per account, photos included, so a
// refresh keeps everything. Publishing is the same engine (publishListing):
// photos first under the draft's identity, then the two documents — through
// the command gateway for a member of an inmobiliaria (LST-01), the
// website's own transaction for everyone else.
//
// Behind the `publishWizard` switch (off on production): off, /publicar
// sends to the older wizard at /app/listings/new.
//
// PUB-21: «La casa ya está en Oqupa» after Ubicación (switch `sharedHouses`,
// sharedHouse/) and, for a member, «¿De quién es la casa?» with the owner's
// written authorisation on Paso 4 (switch `listingAuthorisation`). Both off
// on production; off, the wizard is exactly what it was.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { AlertCircle, Check, Plus, X } from 'lucide-react'
import { toast } from 'sonner'
import { useQueryClient } from '@tanstack/react-query'
import logo from '@/assets/images/Oqupa_FullLogo_multicolor.webp'
import { Button, ConfirmDialog, DraftSaveStatus, FillingButton, IconButton, ListingTile } from '@/app/components/ui'
import type { DraftStatus } from '@/app/components/ui/DraftSaveStatus'
import type { FillStatus } from '@/app/components/ui/FillingButton'
import { useListingFormStore } from '@/stores/listingFormStore'
import { useAuthStore } from '@/stores/authStore'
import { auth } from '@/lib/firebase'
import { publishListing, PublishError, PUBLISH_ERROR_MESSAGES } from '@/services/publishService'
import { publishRealProgress } from '@/lib/fillProgress'
import { attributionForListing } from '@/lib/attribution'
import { AnalyticsLogger } from '@/lib/analytics'
import { invalidateListingQueries } from '@/lib/listingQueries'
import { storeWayBackFor } from '@/lib/returnPath'
import { authService } from '@/services/authService'
import { buildPublishDocs } from '@/app/features/listings/publishDocs'
import { ALREADY_PUBLISHED_NOTICE } from '@/app/features/listings/components/WizardStep5'
import PasoFotos, { useCoverUrl } from './PasoFotos'
import PasoDetalles from './PasoDetalles'
import PasoUbicacion from './PasoUbicacion'
import { usePinOutside } from './pinOutside'
import PasoPrecio from './PasoPrecio'
import { usePhonePublicar } from './phonePublicar'
import { STEP_COUNT, STEP_NAMES, TYPE_WORD, dealOf, firstIncompleteStep, hasDraft, previewCard, priceText, publishFailedLine, stepErrors, type StepErrors } from './wizardModel'
import { clearDraftAnswered, draftAnswered, draftSummary, markDraftAnswered } from './publishDoor'
import { DraftResumeDialog } from './DraftResumeDialog'
import {
  CompanyPublishRefused, asksWhoseHouse, cannotPublish, choosesWhoAttends, companyInChargeLine, gatewaySave, publisherLine, readAsesorOptions,
  readPublishAs, startingAttends,
  type AsesorOption, type Attends, type CompanyDeclaration, type HouseOwnership, type PublishAs,
} from './publishAs'
import { useCapabilitySwitch } from '@/lib/capabilitySwitches'
import { AUTHORISATION_WORDS, LISTING_AUTHORISATION_SWITCH } from '@/app/features/listings/authorisation/listingAuthorisation'
import { uploadAuthorisation } from '@/app/features/listings/authorisation/authorisationService'
import { SHARED_HOUSES_SWITCH, matchingPhotos, nextAfterUbicacion, reasonsLine, sideShown, type HouseMatch, type HouseView, type MatchScreen } from './sharedHouse/houseMatch'
import { draftPhotoHashes, findHouseMatches, readHouseView, readYourOffer, rememberJoin, sendHouseChoice, sendHouseChoiceOutcome, type YourOffer } from './sharedHouse/houseService'
import { AsiSeVera, CasaYaEnOqupa, CasaYaEnOqupaFooter } from './sharedHouse/CasaYaEnOqupa'
import { EstaCasaYaEsta, EstaCasaYaEstaFooter, YaLaOfreces, YaLaOfrecesFooter } from './sharedHouse/OtherMatches'
import { ConfirmIdentitySheet, OwnerQuestion, OwnerQuestionFooter } from '@/app/features/sharedHouseOwner/OwnerQuestion'
import { OWNER_QUESTION_WORDS, SHARED_HOUSE_OWNER_SWITCH } from '@/app/features/sharedHouseOwner/ownerWords'
import { rememberOwnerDniIntent } from '@/app/features/sharedHouseOwner/ownerIntent'
import type { PublishedState } from './PublicadaPage'

/** The draft line saves 1 s after the last change (board b-w-progress). */
const DRAFT_DEBOUNCE_MS = 1000

function useDraftStatus(): DraftStatus {
  const [status, setStatus] = useState<DraftStatus>('idle')
  const data = useListingFormStore((s) => s.data)
  const step = useListingFormStore((s) => s.step)
  const first = useRef(true)
  useEffect(() => {
    if (first.current) {
      first.current = false
      return
    }
    setStatus('saving')
    const t = setTimeout(() => {
      // The store already wrote it; this confirms the write still works.
      setStatus(useListingFormStore.getState().persistDraft() ? 'saved' : 'error')
    }, DRAFT_DEBOUNCE_MS)
    return () => clearTimeout(t)
  }, [data, step])
  return status
}

const CHOOSE_WHO_ATTENDS = 'Elige quién atiende a los compradores.'

export default function PublicarPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const queryClient = useQueryClient()
  const user = useAuthStore((s) => s.user)
  const step = useListingFormStore((s) => s.step)
  const data = useListingFormStore((s) => s.data)
  // PE-01 (D21): SIGUIENTE is off while the pin is across Peru's border.
  // PE-06 (D22): and while the point has no district.
  const pinOutside = usePinOutside((s) => s.outside || s.noDistrict)
  const { setStep, reset, leaveEdit, persistDraft, recordUploadedPhoto, markPublished, claimPublishIdentity, renewPublishIdentity } =
    useListingFormStore()

  // Opened over an edit or over a draft already published: start fresh
  // before anything is painted (as CreateListingPage).
  const [staleAtOpen] = useState(() => {
    const s = useListingFormStore.getState()
    return s.isEditMode ? 'edit' : s.publishedListingId ? 'published' : null
  })
  const [fresh, setFresh] = useState(!staleAtOpen)
  // GAP-03 (D17): a half-made draft is not reopened without asking — unless
  // PUBLICAR already asked, or the person answered here, for this draft.
  const [asking, setAsking] = useState(false)
  useLayoutEffect(() => {
    if (staleAtOpen === 'edit') leaveEdit()
    else if (staleAtOpen === 'published') reset()
    // A draft left by the older wizard (five pages) opens on Precio y ayuda.
    const s = useListingFormStore.getState()
    if (s.step > STEP_COUNT) s.setStep(STEP_COUNT)
    // ADR-071 #7: "¿Quieres ayuda de asesores?" starts on, as drawn — on a
    // draft not begun yet, so a choice already made is never undone.
    if (!hasDraft(s.data, s.step) && !s.data.wantsRealtorHelp) s.updateData({ wantsRealtorHelp: true })
    const draft = draftSummary(useListingFormStore.getState())
    if (draft && !draftAnswered(draft.publishId)) setAsking(true)
    setFresh(true)
  }, [staleAtOpen, reset, leaveEdit])

  const [publishAs, setPublishAs] = useState<PublishAs | null>(null)
  useEffect(() => {
    if (!user) return
    let live = true
    void readPublishAs(user.id).then((pa) => { if (live) setPublishAs(pa) })
    return () => { live = false }
  }, [user])

  // PUB-19 (ADR-086 #6): an administradora who does not attend chooses
  // "Quién atiende", starting on the team's default asesor.
  const [team, setTeam] = useState<{ state: 'loading' | 'error' | 'ready'; options: AsesorOption[] }>({ state: 'loading', options: [] })
  const [attends, setAttends] = useState<Attends | null>(null)
  const teamReadRef = useRef(0)
  const chooses = publishAs ? choosesWhoAttends(publishAs) : false
  const inmId = publishAs?.kind === 'company' ? publishAs.inmId : null
  function loadTeam() {
    if (!inmId) return
    const n = ++teamReadRef.current
    setTeam({ state: 'loading', options: [] })
    void readAsesorOptions(inmId).then((opts) => {
      if (n !== teamReadRef.current) return
      if (!opts) { setTeam({ state: 'error', options: [] }); return }
      setTeam({ state: 'ready', options: opts })
      setAttends(startingAttends(opts))
    })
  }
  useEffect(() => {
    if (chooses) loadTeam()
    // A late answer for an earlier read is dropped.
    const reads = teamReadRef
    return () => { reads.current++ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chooses, inmId])

  // PUB-21 (D6): «¿De quién es la casa?» and the owner's written authorisation.
  const authorisationOn = useCapabilitySwitch(LISTING_AUTHORISATION_SWITCH)
  const asksOwnership = publishAs ? asksWhoseHouse(publishAs, authorisationOn) : false
  const [ownership, setOwnership] = useState<HouseOwnership>('client')
  const [ticked, setTicked] = useState(false)
  const [authorisationFile, setAuthorisationFile] = useState<File | null>(null)
  // The copy, once uploaded, is kept for a retry of the same publish.
  // The copy already uploaded, for the account it went to.
  const uploadedCopy = useRef<{ file: File; key: string; uid: string; inmId: string } | null>(null)
  // The last answer to «¿ya está en Oqupa?», for the exact draft asked about:
  // the server counts every ask (20 a day), so the same question is asked once.
  const lastCheck = useRef<{ sig: string; matches: HouseMatch[] } | null>(null)
  const waitingForTick = asksOwnership && ownership === 'client' && !ticked

  // PUB-21 (D4): «La casa ya está en Oqupa» after Ubicación.
  const sharedOn = useCapabilitySwitch(SHARED_HOUSES_SWITCH)
  // PUB-41 (D12, D13): a Dueño directo whose house others already offer is asked «¿Eres el dueño de esta casa?».
  const ownerOn = useCapabilitySwitch(SHARED_HOUSE_OWNER_SWITCH)
  const [ownerSheet, setOwnerSheet] = useState(false)
  const ownerCheckNow = useRef(false)
  // PUB-21b: which screen — D4 (photos), D9 (place), D10/D11 (yours).
  const [dup, setDup] = useState<{ kind: MatchScreen; match: HouseMatch; view: HouseView | null; matching: number[]; yours?: YourOffer } | null>(null)
  const [checking, setChecking] = useState(false)
  const checkRef = useRef(0)

  const [showErrors, setShowErrors] = useState(false)
  const phonePublicar = usePhonePublicar()
  const [publishError, setPublishError] = useState<string | null>(null)
  const [sessionClosed, setSessionClosed] = useState(false)
  // GAP-03 (D19): publishing failed and can be tried again — said by the button.
  const [failedLine, setFailedLine] = useState<string | null>(null)
  const [status, setStatus] = useState<FillStatus>('idle')
  const [progress, setProgress] = useState(0)
  const [leaving, setLeaving] = useState(false)
  const publishingRef = useRef(false)
  const doneRef = useRef<PublishedState | null>(null)
  const draftStatus = useDraftStatus()
  const coverUrl = useCoverUrl(data.photos)
  const top = useRef<HTMLDivElement>(null)

  const errors: StepErrors = useMemo(() => {
    const e = stepErrors(step, data)
    return publishError ? { ...e, _publish: publishError } : e
  }, [step, data, publishError])

  // A new step starts at the top, with no errors showing; a house check
  // still on its way is forgotten.
  useEffect(() => {
    setShowErrors(false)
    setDup(null)
    setChecking(false)
    checkRef.current++
    window.scrollTo?.({ top: 0 })
  }, [step])

  const busy = status === 'filling' || status === 'done'
  // While publishing — or while «Tienes un borrador» is asked — the browser's
  // back never moves the draft's step underneath.
  useEffect(() => {
    useListingFormStore.getState().setNavigationLocked(busy || asking)
    return () => useListingFormStore.getState().setNavigationLocked(false)
  }, [busy, asking])
  // A failure line is about the attempt it followed: a change to the draft clears it.
  useEffect(() => { setFailedLine(null) }, [step, data])
  useEffect(() => {
    if (status !== 'filling') return
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = '' }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [status])

  const card = previewCard(data)
  const byLine = publishAs ? publisherLine(publishAs) : 'Dueño directo'
  const preview = (
    <div>
      <p className="mb-2.5 font-sans text-sm font-medium uppercase tracking-[0.6px] text-ink-secondary">Así la verán</p>
      <ListingTile
        listing={{ href: '#', photoUrl: coverUrl, ...card }}
        preview={{ badge: 'Nuevo', byLine, byCompany: publishAs?.kind === 'company', photoClassName: 'h-[180px] sm:h-[200px]' }}
      />
    </div>
  )

  function next() {
    if (Object.keys(stepErrors(step, useListingFormStore.getState().data)).length > 0) {
      setShowErrors(true)
      requestAnimationFrame(() => document.querySelector<HTMLElement>('[data-wizard-error]')?.scrollIntoView?.({ block: 'center', behavior: 'smooth' }))
      return
    }
    if (step === 3 && sharedOn && user) {
      void checkHouse()
      return
    }
    setStep(step + 1)
  }

  /** The account she acts in: her inmobiliaria's when she is a member. */
  const accountKeyOf = (pa: PublishAs, uid: string) => (pa.kind === 'company' ? `inm_${pa.inmId}` : uid)

  // PUB-21: is this house already on Oqupa? Never stops her: anything that
  // goes wrong goes on to Paso 4, as today.
  async function checkHouse() {
    if (!user || checking) return
    const d = useListingFormStore.getState().data
    // ADR-094: a hidden address is never matched.
    if (!d.showExactLocation || d.latitude == null || d.longitude == null || !d.propertyType) {
      if (d.sharedHouse) useListingFormStore.getState().updateData({ sharedHouse: null })
      setStep(4)
      return
    }
    const n = ++checkRef.current
    setChecking(true)
    const pa = publishAs ?? (await readPublishAs(user.id))
    const hashes = await draftPhotoHashes(d.photos)
    const ask = {
      accountKey: accountKeyOf(pa, user.id),
      draftId: useListingFormStore.getState().publishId,
      draft: {
        lat: d.latitude,
        lng: d.longitude,
        propertyType: d.propertyType,
        totalArea: d.totalAreaInSquareMeters,
        photoHashes: hashes.filter(Boolean),
        hidesAddress: false,
      },
    }
    const sig = JSON.stringify(ask)
    const matches = lastCheck.current?.sig === sig ? lastCheck.current.matches : await findHouseMatches(ask)
    if (n !== checkRef.current) return
    lastCheck.current = { sig, matches }
    // PUB-21b: a plain join without shared photos (D9) only for an inmobiliaria
    // member; a Dueño directo's screen there is «¿Eres el dueño?» (PUB-34).
    const { show, kind, choice } = nextAfterUbicacion(matches, d.sharedHouse, { placeJoin: pa.kind === 'company', ownerAsk: ownerOn && pa.kind !== 'company' })
    useListingFormStore.getState().updateData({ sharedHouse: choice })
    if (!show || !kind) {
      setChecking(false)
      setStep(4)
      return
    }
    if (kind === 'yours') {
      const yours = await readYourOffer(show.houseId, ask.accountKey, { company: pa.kind === 'company' })
      if (n !== checkRef.current) return
      setChecking(false)
      // Her offer cannot be read: on to Paso 4, as before.
      if (!yours) { setStep(4); return }
      setDup({ kind, match: show, view: null, matching: [], yours })
      return
    }
    const view = await readHouseView(show.houseId, dealOf(d) ?? 'venta')
    if (n !== checkRef.current) return
    setChecking(false)
    setDup({ kind, match: show, view, matching: kind === 'photos' && view ? matchingPhotos(hashes, view.leadPhotoHashes) : [] })
  }

  // D4's three answers.
  function sameHouse() {
    if (!dup) return
    useListingFormStore.getState().updateData({ sharedHouse: { houseId: dup.match.houseId, choice: 'join' } })
    setStep(1)
  }
  function otherHouse() {
    if (!dup) return
    useListingFormStore.getState().updateData({ sharedHouse: { houseId: dup.match.houseId, choice: 'notSame' } })
    setStep(4)
  }
  function backToUbicacion() {
    setDup(null)
  }
  // D9: SÍ, OFRECERLA TAMBIÉN — her own photos already; on to Paso 4.
  function joinWithoutPhotos() {
    if (!dup) return
    useListingFormStore.getState().updateData({ sharedHouse: { houseId: dup.match.houseId, choice: 'join' } })
    setStep(4)
  }
  // D12 / D13: «Sí, soy el dueño». The offer is published after Paso 4 and waits for her DNI; CONTINUAR
  // takes her to the check as soon as it is published, AHORA NO leaves it waiting (7 days).
  function ownerAnswer(checkNow: boolean) {
    if (!dup) return
    useListingFormStore.getState().updateData({ sharedHouse: { houseId: dup.match.houseId, choice: 'owner' } })
    ownerCheckNow.current = checkNow
    setOwnerSheet(false)
    setStep(4)
  }
  // D10 / D11: VER LA PUBLICACIÓN. The draft stays saved.
  function openYours() {
    if (!dup?.yours) return
    persistDraft()
    navigate(`/property/${dup.yours.listingId}`)
  }

  async function signInAgain() {
    persistDraft()
    if (user) storeWayBackFor(user.id, `${location.pathname}${location.search}`)
    try {
      await authService.endStaleSession()
    } catch {
      // A session already gone may refuse to end; go on.
    }
    navigate('/app/login')
  }

  async function publish() {
    if (!user || publishingRef.current || useListingFormStore.getState().publishedListingId) return
    const d = useListingFormStore.getState().data
    const bad = firstIncompleteStep(d)
    if (bad !== null) {
      if (bad !== STEP_COUNT) setStep(bad)
      // Shown once the step is on screen.
      setTimeout(() => setShowErrors(true), 0)
      return
    }
    const pa = publishAs ?? (await readPublishAs(user.id))
    if (cannotPublish(pa)) return
    const picked = choosesWhoAttends(pa) ? attends : null
    if (choosesWhoAttends(pa) && (team.state !== 'ready' || !picked)) {
      if (team.state !== 'error') setPublishError(CHOOSE_WHO_ATTENDS)
      setShowErrors(true)
      return
    }
    // PUB-21: PUBLICAR is grey until the box is ticked (D6).
    const declaring = asksWhoseHouse(pa, authorisationOn)
    if (declaring && ownership === 'client' && !ticked) return
    publishingRef.current = true
    setPublishError(null)
    setFailedLine(null)
    setSessionClosed(false)
    setProgress(0)
    setStatus('filling')

    // The chosen copy goes to the inmobiliaria's private folder before
    // anything is published; if it cannot, nothing is published.
    let declaration: CompanyDeclaration | null = null
    if (declaring && pa.kind === 'company') {
      let fileKey: string | undefined
      if (ownership === 'client' && authorisationFile) {
        const copy = uploadedCopy.current
        if (copy && copy.file === authorisationFile && copy.uid === user.id && copy.inmId === pa.inmId) {
          fileKey = copy.key
        } else {
          try {
            fileKey = await uploadAuthorisation({ uid: user.id, file: authorisationFile, account: pa.inmId })
            uploadedCopy.current = { file: authorisationFile, key: fileKey, uid: user.id, inmId: pa.inmId }
          } catch (err) {
            console.error('Authorisation upload error:', err)
            publishingRef.current = false
            setPublishError(AUTHORISATION_WORDS.uploadFailed)
            setShowErrors(true)
            setStatus('error')
            return
          }
        }
      }
      declaration = { ownership, ...(fileKey ? { fileKey } : {}) }
    }
    // PUB-21: her answer on «La casa ya está en Oqupa», for the listing just
    // published. Never awaited: the listing is live whatever the answer.
    const houseChoice = sharedOn ? d.sharedHouse : null
    const sendChoice = (listingId: string) => {
      if (!houseChoice) return
      const args = { accountKey: accountKeyOf(pa, user.id), listingId, choice: houseChoice }
      if (houseChoice.choice === 'owner') rememberOwnerDniIntent(listingId, ownerCheckNow.current)
      // PUB-21b (D15): Publicada shows a refused join, with the server's reason.
      if (houseChoice.choice !== 'notSame') rememberJoin(listingId, () => sendHouseChoiceOutcome(args))
      else void sendHouseChoice(args)
    }
    let publishId = claimPublishIdentity(user.id)
    persistDraft()
    const now = new Date()
    const expiresAt = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000)
    const arrivedFrom = attributionForListing()
    const company = pa.kind === 'company' ? pa : null
    const wantsHelp = company ? false : d.wantsRealtorHelp

    try {
      const attempt = (id: string) => publishListing({
        publishId: id,
        photos: d.photos,
        uploadedPhotos: useListingFormStore.getState().uploadedPhotos,
        onPhotoUploaded: recordUploadedPhoto,
        onProgress: (stage, fraction) => setProgress(publishRealProgress(stage, fraction)),
        isSignedIn: () => auth.currentUser !== null,
        buildDocs: ({ propertyId, media }) => buildPublishDocs({
          user,
          data: { ...d, role: 'owner' },
          price: { amount: d.amount!, currency: d.currency },
          propertyId, media, now, expiresAt, arrivedFrom,
          wantsRealtorHelp: wantsHelp,
        }),
        ...(company ? { save: gatewaySave(company.inmId, id, undefined, picked, declaration) } : {}),
      })
      let outcome
      try {
        outcome = await attempt(publishId)
      } catch (err) {
        if (!(err instanceof PublishError) || err.kind !== 'id-taken') throw err
        publishId = renewPublishIdentity(user.id)
        persistDraft()
        outcome = await attempt(publishId)
      }

      if (outcome.contentChanged) {
        const listingId = outcome.listingId
        markPublished(listingId)
        sendChoice(listingId)
        void invalidateListingQueries(queryClient, listingId)
        toast(ALREADY_PUBLISHED_NOTICE, {
          duration: 10000,
          action: { label: 'Editar', onClick: () => navigate(`/app/listings/${listingId}/edit`) },
        })
        navigate(`/property/${listingId}`, { replace: true })
        reset()
        return
      }

      markPublished(outcome.listingId)
      sendChoice(outcome.listingId)
      if (!outcome.alreadyPublished) {
        AnalyticsLogger.listingCreated(d.operationType, {
          publisherRole: company ? 'inmobiliaria' : 'owner',
          propertyType: d.propertyType,
          district: d.distrito,
        })
      }
      void invalidateListingQueries(queryClient, outcome.listingId)
      doneRef.current = {
        listingId: outcome.listingId,
        card: { ...previewCard(d), price: previewCard(d).price },
        photoKey: outcome.media.photoKeys[0] ?? null,
        point: { lat: d.latitude!, lng: d.longitude! },
        propertyType: d.propertyType,
        wantsHelp,
        byLine: company ? company.inmName : 'Dueño directo',
        byCompany: !!company,
      }
      setStatus('done')
    } catch (err) {
      console.error('Publish error:', err)
      publishingRef.current = false
      const refused = err instanceof PublishError && err.reason instanceof CompanyPublishRefused ? err.reason.message : null
      if (refused) setPublishError(refused)
      else setFailedLine(publishFailedLine(err instanceof PublishError ? err.failure : null, err instanceof PublishError ? err.message : PUBLISH_ERROR_MESSAGES.other))
      setSessionClosed(err instanceof PublishError && err.failure === 'session')
      setShowErrors(true)
      // A refusal is not fixed by trying again: PUBLICAR stays, with the reason.
      setStatus(refused ? 'idle' : 'error')
    }
  }

  // After "¡PUBLICADO!": Publicada.
  function shown() {
    const done = doneRef.current
    if (!done) return
    navigate(`/publicar/listo/${done.listingId}`, { replace: true, state: done })
    reset()
  }

  function answerDraft(startOver: boolean) {
    if (startOver) {
      reset()
      // A new draft starts with help on, as drawn (ADR-071 #7).
      useListingFormStore.getState().updateData({ wantsRealtorHelp: true })
    }
    markDraftAnswered(useListingFormStore.getState().publishId)
    setAsking(false)
  }

  function close() {
    if (busy) return
    if (hasDraft(data, step)) setLeaving(true)
    else navigate('/app/listings')
  }

  if (!fresh) return null

  const blocked = publishAs ? cannotPublish(publishAs) : false
  const name = step === 4 && asksOwnership ? 'Precio y autorización' : step === 4 && chooses ? 'Precio y quién atiende' : STEP_NAMES[step - 1] ?? ''
  const dupSide = dup ? sideShown(dup.match, dealOf(data)) : null

  return (
    <div ref={top} className="min-h-dvh bg-cream">
      {/* Top bar — computer */}
      <header className="sticky top-0 z-30 hidden h-[72px] items-center gap-6 border-b border-border bg-white px-8 lg:flex xl:px-10">
        <Link to="/" aria-label="Oqupa, inicio" className="shrink-0 rounded-md focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-secondary">
          <img src={logo} alt="Oqupa" className="h-8 w-auto" />
        </Link>
        <span aria-hidden="true" className="h-8 w-px bg-border" />
        <span className="font-sans text-[18px] font-medium text-ink">Publicar</span>
        <div aria-hidden="true" className="flex w-[clamp(200px,28vw,500px)] gap-1.5">
          {Array.from({ length: STEP_COUNT }, (_, i) => (
            <span key={i} data-on={i < step ? 'true' : 'false'} className={`h-[5px] flex-1 rounded-[3px] ${i < step ? 'bg-secondary' : 'bg-surface-strong'}`} />
          ))}
        </div>
        <span
          role="progressbar"
          aria-label={`Publicar: paso ${step} de ${STEP_COUNT}`}
          aria-valuemin={1}
          aria-valuemax={STEP_COUNT}
          aria-valuenow={step}
          aria-valuetext={`Paso ${step} de ${STEP_COUNT}: ${name}`}
          className="whitespace-nowrap font-sans text-base text-ink-secondary"
        >
          Paso {step} de {STEP_COUNT} · {name}
        </span>
        <span className="flex-1" />
        <DraftSaveStatus status={draftStatus} keepVisible={draftStatus === 'saved'} className="whitespace-nowrap" />
        <IconButton label="Salir de Publicar" icon={<X className="h-6 w-6" strokeWidth={2} />} onClick={close} disabled={busy} />
      </header>

      {/* Top bar — phone */}
      <header className="sticky top-0 z-30 bg-cream pb-3 pt-2 lg:hidden">
        <div className="mx-auto max-w-[640px] px-4 sm:px-6">
        <div className="relative flex h-12 items-center justify-between">
          <IconButton label="Salir de Publicar" icon={<X className="h-6 w-6" strokeWidth={2} />} onClick={close} disabled={busy} className="-ml-2" />
          <span className="pointer-events-none absolute left-1/2 -translate-x-1/2 font-sans text-[18px] font-medium text-ink">Publicar</span>
          <span
            role="progressbar"
            aria-label={`Publicar: paso ${step} de ${STEP_COUNT}`}
            aria-valuemin={1}
            aria-valuemax={STEP_COUNT}
            aria-valuenow={step}
            aria-valuetext={`Paso ${step} de ${STEP_COUNT}: ${name}`}
            className="font-sans text-base text-ink-secondary"
          >
            Paso {step} de {STEP_COUNT}
          </span>
        </div>
        <div aria-hidden="true" className="mt-2 flex gap-1.5">
          {Array.from({ length: STEP_COUNT }, (_, i) => (
            <span key={i} className={`h-[5px] flex-1 rounded-[3px] ${i < step ? 'bg-secondary' : 'bg-surface-strong'}`} />
          ))}
        </div>
        <DraftSaveStatus status={draftStatus} keepVisible={draftStatus === 'saved'} className="mt-1.5 min-h-6 text-[14px] [&_span]:text-[14px]" />
        </div>
      </header>

      <main className="mx-auto w-full max-w-[640px] px-4 pb-36 pt-4 sm:px-6 lg:grid lg:max-w-[1320px] lg:grid-cols-[minmax(0,1fr)_380px] lg:gap-14 lg:px-16 lg:pb-32 lg:pt-8">
        <div className="min-w-0">
          {step === 1 && <PasoFotos error={showErrors ? errors.photos : undefined} />}
          {step === 2 && <PasoDetalles errors={errors} showErrors={showErrors} />}
          {step === 3 && !dup && <PasoUbicacion errors={errors} showErrors={showErrors} />}
          {step === 3 && dup?.kind === 'place' && (
            <EstaCasaYaEsta match={dup.match} view={dup.view} typeWord={data.propertyType ? TYPE_WORD[data.propertyType] : ''} deal={dealOf(data)} />
          )}
          {step === 3 && dup?.kind === 'owner' && (
            <OwnerQuestion
              match={dup.match}
              view={dup.view}
              typeWord={data.propertyType ? TYPE_WORD[data.propertyType] : ''}
              deal={dealOf(data)}
              why={`${reasonsLine(dup.match.reasons, 0)}.`}
              asesoresCount={dupSide?.count ?? 0}
            />
          )}
          {step === 3 && dup?.kind === 'yours' && dup.yours && (
            <YaLaOfreces offer={dup.yours} companyName={publishAs?.kind === 'company' ? publishAs.inmName : null} />
          )}
          {step === 3 && dup?.kind === 'photos' && (
            <CasaYaEnOqupa
              match={dup.match}
              view={dup.view}
              matchingFiles={dup.matching.map((i) => data.photos[i]).filter((f): f is File => !!f)}
              typeWord={data.propertyType ? TYPE_WORD[data.propertyType] : ''}
              deal={dealOf(data)}
            />
          )}
          {step === 4 && (
            <PasoPrecio
              errors={errors}
              showErrors={showErrors || !!publishError}
              publishAs={publishAs}
              personName={user?.name ?? ''}
              attends={attends}
              whoAttends={chooses ? {
                state: team.state,
                options: team.options,
                locked: busy,
                onPick: (a) => { setAttends(a); setPublishError(null) },
                onRetry: loadTeam,
              } : undefined}
              preview={preview}
              whoseHouse={asksOwnership && publishAs?.kind === 'company' ? {
                // D14: an administradora who chooses who attends — «Se publica a nombre de …».
                line: chooses ? `Se publica a nombre de ${publishAs.inmName}.` : companyInChargeLine(publishAs),
                ownership,
                // A declaration is never carried over: a new answer asks for the tick again.
                onOwnership: (o) => { setOwnership(o); setTicked(false); setAuthorisationFile(null); setPublishError(null) },
                ticked,
                onTick: (t) => { setTicked(t); setPublishError(null) },
                file: authorisationFile,
                onFile: (f) => { setAuthorisationFile(f); setPublishError(null) },
                locked: busy,
              } : undefined}
            />
          )}
          {step === 4 && sessionClosed && (
            <Button variant="main" className="mt-4" onClick={() => void signInAgain()}>Iniciar sesión</Button>
          )}
        </div>
        <aside className="hidden lg:block">
          {dup ? (
            dup.kind !== 'yours' && dup.view && dupSide && (
              <AsiSeVera
                count={dupSide.count}
                rows={dup.view.rows}
                you={{ byLine: dup.kind === 'owner' ? OWNER_QUESTION_WORDS.youSub : publishAs ? publisherLine(publishAs) : 'Dueño directo', price: priceText(data) }}
              />
            )
          ) : preview}
        </aside>
      </main>

      {/* Footer: ATRÁS · SIGUIENTE / PUBLICAR */}
      <footer className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-cream lg:bg-white">
        {dup ? (
          <div className="mx-auto flex min-h-[76px] max-w-[640px] items-center px-4 sm:px-6 lg:h-[84px] lg:max-w-none lg:px-16">
            {dup.kind === 'photos' && <CasaYaEnOqupaFooter onOther={otherHouse} onBack={backToUbicacion} onSame={sameHouse} />}
            {dup.kind === 'owner' && <OwnerQuestionFooter onOther={otherHouse} onBack={backToUbicacion} onYes={() => setOwnerSheet(true)} />}
            {dup.kind === 'place' && <EstaCasaYaEstaFooter onOther={otherHouse} onBack={backToUbicacion} onJoin={joinWithoutPhotos} />}
            {dup.kind === 'yours' && <YaLaOfrecesFooter onOther={otherHouse} onBack={backToUbicacion} onOpen={dup.yours?.open ? openYours : null} />}
          </div>
        ) : (
        <>
        {step === STEP_COUNT && failedLine && (
          // D19 on a phone: the line sits on the bar, right above REINTENTAR.
          <p role="alert" className="mx-auto flex max-w-[640px] items-start gap-1.5 px-4 pt-3 font-sans text-[15px] leading-5 text-error-strong sm:px-6 lg:hidden">
            <AlertCircle aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{failedLine}</span>
          </p>
        )}
        <div className="mx-auto flex h-[76px] max-w-[640px] items-center gap-3 px-4 sm:px-6 lg:h-[84px] lg:max-w-none lg:px-16">
          {step > 1 && (
            <>
              <span className="lg:hidden">
                <Button variant="ghost" onClick={() => setStep(step - 1)} disabled={busy}>Atrás</Button>
              </span>
              <span className="flex-1 lg:hidden" />
            </>
          )}
          {step === STEP_COUNT && failedLine ? (
            <span role="alert" className="hidden flex-1 items-center gap-2 font-sans text-[15px] leading-5 text-error-strong lg:flex">
              <AlertCircle aria-hidden="true" className="h-[19px] w-[19px] shrink-0" strokeWidth={2} />
              <span data-testid="publish-failed">{failedLine}</span>
            </span>
          ) : step === STEP_COUNT && waitingForTick ? (
            <span id="authorisation-hint" className="hidden flex-1 font-sans text-[15px] leading-5 text-ink lg:block">{AUTHORISATION_WORDS.hint}</span>
          ) : (
            <span className="hidden flex-1 lg:block" />
          )}
          {step === 1 && <span className="flex-1 lg:hidden" />}
          {step > 1 && (
            <span className="hidden lg:block">
              <Button variant="outline" className="w-[150px]" onClick={() => setStep(step - 1)} disabled={busy}>Atrás</Button>
            </span>
          )}
          {step < STEP_COUNT ? (
            <Button variant="main" className="min-w-[160px] lg:min-w-[220px]" onClick={next} disabled={checking || (step === 3 && pinOutside) || (step === 1 && phonePublicar && data.photos.length === 0)} aria-busy={checking || undefined}>Siguiente</Button>
          ) : (
            <FillingButton
              type="button"
              tone="publish"
              status={status}
              progress={progress}
              onClick={() => void publish()}
              onDone={shown}
              disabled={blocked || waitingForTick}
              aria-describedby={waitingForTick ? 'authorisation-hint authorisation-hint-phone' : undefined}
              solid
              className="h-[52px] min-w-[180px] lg:min-w-[220px]"
            >
              <span className="inline-flex items-center gap-2">{phonePublicar ? <Plus aria-hidden="true" className="h-5 w-5" strokeWidth={2.4} /> : <Check aria-hidden="true" className="h-5 w-5" strokeWidth={2.4} />}Publicar</span>
            </FillingButton>
          )}
        </div>
        </>
        )}
      </footer>
      <ConfirmIdentitySheet open={ownerSheet} onClose={() => ownerAnswer(false)} onContinue={() => ownerAnswer(true)} />

      <ConfirmDialog
        open={leaving}
        title="¿Salir de Publicar?"
        body="Tu borrador queda guardado. Lo encuentras aquí cuando vuelvas."
        confirmLabel="Salir"
        cancelLabel="Seguir publicando"
        tone="main"
        even
        onConfirm={() => { setLeaving(false); persistDraft(); clearDraftAnswered(); navigate('/app/listings') }}
        onCancel={() => setLeaving(false)}
      />

      {asking && (() => {
        const draft = draftSummary({ ...useListingFormStore.getState(), step, data })
        return draft && (
          <DraftResumeDialog
            open
            summary={draft}
            coverUrl={coverUrl}
            onResume={() => answerDraft(false)}
            onStartOver={() => answerDraft(true)}
            onClose={() => answerDraft(false)}
          />
        )
      })()}
    </div>
  )
}
