import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useQueryClient } from '@tanstack/react-query'
import { step4Schema, fullListingSchema, type Step4Data } from '@/schemas/listingSchema'
import { useListingFormStore } from '@/stores/listingFormStore'
import { useAuthStore } from '@/stores/authStore'
import { auth } from '@/lib/firebase'
import {
  publishListing,
  PublishError,
  PUBLISH_ERROR_MESSAGES,
} from '@/services/publishService'
import { Input, FillingButton } from '@/app/components/ui'
import type { FillStatus } from '@/app/components/ui/FillingButton'
import WizardNav, { WIZARD_BUTTON } from './WizardNav'
import { focusFirstError } from '../useWizardPageChange'
import { WIZARD_HEADING, choiceButtonClass } from './wizardStyles'
import type { Currency } from '@/types/enums'
import { parseLocaleNumber } from '@/lib/localeNumber'
import { formatLocaleNumberText, formatSavedNumber, useGroupedNumberBox } from '@/lib/groupedNumber'
import { AnalyticsLogger } from '@/lib/analytics'
import { publishRealProgress } from '@/lib/fillProgress'
import { attributionForListing } from '@/lib/attribution'
import { editAwareResolver, issuesThatCount } from '../editLimits'
import { storeWayBackFor } from '@/lib/returnPath'
import { authService } from '@/services/authService'
import { buildPublishDocs } from '../publishDocs'
import { invalidateListingQueries } from '@/lib/listingQueries'
import { saveListingEdit, type DescriptionKeyRef } from '../saveListingEdit'
import { isSwitchOn, readCapabilitySwitches, useCapabilitySwitch } from '@/lib/capabilitySwitches'
import WizardAuthorisation from './WizardAuthorisation'
import {
  AUTHORISATION_WORDS,
  LISTING_AUTHORISATION_SWITCH,
  needsAuthorisation,
} from '../authorisation/listingAuthorisation'
import { declareAuthorisationAfterPublish, uploadAuthorisation } from '../authorisation/authorisationService'

/** Shown when the draft was changed after an earlier attempt had already landed. */
export const ALREADY_PUBLISHED_NOTICE = 'Tu anuncio ya se había publicado. Puedes editarlo aquí.'

/** The price box says S/ and US$ (ADR-043 D9). */
const CURRENCY_WORDS: Record<Currency, string> = { PEN: 'S/', USD: 'US$' }
/** The currency buttons say the word too (Jerson, 2026-11-02), in upper case like the app (2026-11-13). */
const CURRENCY_BUTTONS: Record<Currency, string> = { PEN: 'S/ Soles', USD: 'US$ Dólares' }


export default function WizardStep5() {
  const navigate = useNavigate()
  const location = useLocation()
  const queryClient = useQueryClient()
  const { user } = useAuthStore()
  const {
    data, prevStep, updateData, isEditMode, editListingId, editPropertyId, reset, leaveEdit,
    recordUploadedPhoto, persistDraft, markPublished, claimPublishIdentity, renewPublishIdentity,
  } = useListingFormStore()

  const [isSubmitting, setIsSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  // The sign-in ended before or during PUBLICAR: offer INICIAR SESIÓN.
  const [sessionClosed, setSessionClosed] = useState(false)
  const [uploadProgress, setUploadProgress] = useState<string | null>(null)
  // The new-listing publish (ADR-043). Always starts idle: a draft that is
  // already published is cleared by CreateListingPage and refused by
  // publishNew — mounting must never replay "¡PUBLICADO!" and jump to it.
  const [publishStatus, setPublishStatus] = useState<FillStatus>('idle')
  // False when storage refused the draft's identity (private mode, full).
  const [identityStored, setIdentityStored] = useState(true)
  const [publishProgress, setPublishProgress] = useState(0)
  // Set synchronously on the first click, so a second click that lands
  // before React re-renders cannot start a second publish.
  const publishingRef = useRef(false)
  // The gateway request key of an edit's description (PUB-03/PUB-04). Kept
  // while the same request may be sent again (a lost answer), so the server
  // never applies it twice; a different request gets a new key.
  const descriptionKey: DescriptionKeyRef = useRef<{ key: string; request: string } | null>(null)

  // LST-04: someone publishing a house that is not hers declares the owner's
  // written authorisation (switch `listingAuthorisation`; off = today). The
  // copy, once uploaded, is kept for a retry of the same publish.
  const authorisationOn = useCapabilitySwitch(LISTING_AUTHORISATION_SWITCH)
  const askAuthorisation = needsAuthorisation({ switchOn: authorisationOn, isEditMode, role: data.role })
  const [authorisationTicked, setAuthorisationTicked] = useState(false)
  const [authorisationFile, setAuthorisationFile] = useState<File | null>(null)
  const uploadedAuthorisation = useRef<{ file: File; key: string } | null>(null)
  const waitingForTick = askAuthorisation && !authorisationTicked

  // Leaving while photos and the listing are on their way would lose them.
  //
  // If the identity could not be stored, a refresh would come back with a
  // NEW identity while an earlier save may still land (a timed-out save can
  // commit later) — a duplicate. We chose to keep publishing with the
  // identity held in memory rather than refuse to publish, and instead keep
  // this warning up for the whole publish, errors included, until it
  // succeeds or the person leaves on purpose.
  // While publishing or saving, the browser's back button stays on this page
  // (it would otherwise go to Fotos in the middle of the save).
  const busy = isSubmitting || publishStatus === 'filling' || publishStatus === 'done'
  useEffect(() => {
    useListingFormStore.getState().setNavigationLocked(busy)
    return () => useListingFormStore.getState().setNavigationLocked(false)
  }, [busy])

  const guardLeaving = publishStatus === 'filling' || (publishStatus === 'error' && !identityStored)
  useEffect(() => {
    if (!guardLeaving) return
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault()
      e.returnValue = ''
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [guardLeaving])

  const {
    handleSubmit,
    watch,
    setValue,
    formState: { errors },
  } = useForm<Step4Data>({
    resolver: editAwareResolver(zodResolver(step4Schema)),
    defaultValues: {
      operationType: data.operationType,
      rentalDurationType: data.rentalDurationType || undefined,
      propertyType: data.propertyType || undefined,
      amount: data.amount ?? undefined,
      currency: (data.currency || 'PEN') as Currency,
    },
  })

  const currency = watch('currency')
  // The box shows thousands with commas as the person types, the caret
  // staying after the digit just typed (ADR-061 — founder, 2026-11-13:
  // "Commas as they type for consistency"), as the app does.
  const price = useGroupedNumberBox(formatSavedNumber(data.amount), (text) => {
    setValue('amount', parseLocaleNumber(text) as number, { shouldValidate: true })
  })

  // The price, currency and agent choice go into the draft as they change, so
  // a refresh in this tab, ATRÁS or the back button keep them.
  useEffect(() => {
    const sub = watch((v) => {
      updateData({
        amount: typeof v.amount === 'number' && Number.isFinite(v.amount) ? v.amount : null,
        currency: (v.currency ?? 'PEN') as Currency,
      })
    })
    return () => sub.unsubscribe()
  }, [watch, updateData])
  const isAlquiler = data.operationType === 'alquiler'
  const isShortTerm = data.rentalDurationType === 'shortTerm'


  // INICIAR SESIÓN after the publish was refused because the sign-in ended:
  // keep the draft in this tab, end the stale session (otherwise the sign-in
  // page sends a still-signed-in person straight back here, in a loop), and
  // go to sign-in, which returns here once the same account is back. A
  // different account gets a clean wizard (draftOwnerWatch).
  async function signInAgain() {
    persistDraft()
    // The way back belongs to this account only (third review #2): someone
    // else signing in on this computer is not sent into this wizard.
    if (user) storeWayBackFor(user.id, `${location.pathname}${location.search}`)
    try {
      await authService.endStaleSession()
    } catch {
      // Signing out of a session that is already gone can fail; go on.
    }
    navigate('/app/login')
  }

  async function onSubmit(formData: Step4Data) {
    // Unreachable in the app: the route's guards send a signed-out person to
    // sign-in (and back here afterwards, review #3). Kept for the types.
    if (!user) return
    setSessionClosed(false)

    // Pre-submission validation of all steps
    // Merge formData (current Step 5 values) since they haven't been saved to the store yet
    const checked = {
      ...data,
      ...formData,
      totalAreaInSquareMeters: data.totalAreaInSquareMeters ?? undefined,
      latitude: data.latitude ?? undefined,
      longitude: data.longitude ?? undefined,
    }
    const fullResult = fullListingSchema.safeParse(checked)
    // Editing: limits only on what the owner changed (review #6).
    const blocking = fullResult.success ? [] : issuesThatCount(fullResult.error.issues, checked)

    if (blocking.length > 0) {
      const message = blocking[0]?.message ?? 'Faltan datos obligatorios'
      setSubmitError(message)
      return
    }

    if (!isEditMode && data.photos.length === 0 && data.existingPhotoUrls.length === 0) {
      setSubmitError('No hay fotos seleccionadas (Paso 4)')
      return
    }

    if (!isEditMode) {
      await publishNew(formData)
      return
    }

    setIsSubmitting(true)
    setSubmitError(null)
    try {
      if (!editPropertyId || !editListingId) {
        await invalidateListingQueries(queryClient, undefined)
        leaveEdit()
        navigate('/app')
        return
      }
      // The one edit engine (saveListingEdit), shared with PUB-04b's Editar.
      const result = await saveListingEdit({
        user,
        data,
        price: { amount: formData.amount, currency: formData.currency },
        listingId: editListingId,
        propertyId: editPropertyId,
        descriptionKey,
        onProgress: setUploadProgress,
        queryClient,
      })
      if (result.kind === 'stale') {
        // "Alguien cambió esto mientras lo editabas. Vuelve a abrirlo."
        // The form loads the listing again (EditListingPage).
        toast.error(result.message)
        useListingFormStore.getState().requestEditReload()
        return
      }
      if (result.kind === 'failed') {
        setSubmitError(result.message)
        return
      }
      // Back to the stored new-listing draft, untouched by the edit.
      leaveEdit()
      navigate('/app')
    } finally {
      setIsSubmitting(false)
      setUploadProgress(null)
    }
  }

  // CREATE FLOW (ADR-043): photos first under the draft's identity, then the
  // property and the listing in one write. Every attempt for this draft
  // targets the same two documents, so a retry can never duplicate.
  async function publishNew(formData: Step4Data) {
    if (!user || publishingRef.current || useListingFormStore.getState().publishedListingId) return
    // PUBLICAR is grey until the box is ticked; Enter in the price box too.
    if (waitingForTick) return
    publishingRef.current = true
    setSubmitError(null)
    setPublishProgress(0)
    setPublishStatus('filling')

    // LST-04: the chosen copy goes to Storage before anything is published.
    // If it cannot, nothing is published.
    const declaring = askAuthorisation
    let authorisationKey: string | undefined
    if (declaring && authorisationFile) {
      if (uploadedAuthorisation.current?.file === authorisationFile) {
        authorisationKey = uploadedAuthorisation.current.key
      } else {
        try {
          authorisationKey = await uploadAuthorisation({ uid: user.id, file: authorisationFile })
          uploadedAuthorisation.current = { file: authorisationFile, key: authorisationKey }
        } catch (err) {
          console.error('Authorisation upload error:', err)
          publishingRef.current = false
          setSubmitError(AUTHORISATION_WORDS.uploadFailed)
          setPublishStatus('error')
          return
        }
      }
    }
    // After the listing is written. Never fails the publish (it is live).
    const declare = async (listingId: string) => {
      if (!declaring) return
      const outcome = await declareAuthorisationAfterPublish({
        uid: user.id, listingId, ...(authorisationKey ? { fileKey: authorisationKey } : {}),
      })
      // The server could not read the copy: the next PUBLICAR uploads it fresh.
      if (outcome === 'bad-file') uploadedAuthorisation.current = null
    }
    // The identity, claimed for this account (a draft another account left
    // in this browser gets a fresh one), stored with the draft before
    // anything is sent.
    let publishId = claimPublishIdentity(user.id)
    setIdentityStored(persistDraft())

    const now = new Date()
    const expiresAt = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000)
    // Read once: two calls could disagree if storage changes mid-publish.
    const arrivedFrom = attributionForListing()

    try {
      const attempt = (id: string) => publishListing({
        publishId: id,
        photos: data.photos,
        uploadedPhotos: useListingFormStore.getState().uploadedPhotos,
        onPhotoUploaded: recordUploadedPhoto,
        onProgress: (stage, fraction) => setPublishProgress(publishRealProgress(stage, fraction)),
        isSignedIn: () => auth.currentUser !== null,
        // D10: agent help is offered after publishing, off until the owner
        // turns it on in Mis Propiedades (this wizard; /publicar asks on Paso 4).
        buildDocs: ({ propertyId, media }) => buildPublishDocs({
          user, data, price: { amount: formData.amount, currency: formData.currency },
          propertyId, media, now, expiresAt, arrivedFrom, wantsRealtorHelp: false,
        }),
      })

      let outcome
      try {
        outcome = await attempt(publishId)
      } catch (err) {
        // The ids belong to another account: nothing the person did.
        // Take a fresh identity and try once more, without telling anyone.
        if (!(err instanceof PublishError) || err.kind !== 'id-taken') throw err
        publishId = renewPublishIdentity(user.id)
        setIdentityStored(persistDraft())
        outcome = await attempt(publishId)
      }

      if (outcome.contentChanged) {
        // An earlier attempt landed after its time limit, and the draft was
        // changed since. Those changes are NOT in the listing: say so, and
        // take the person to the listing that exists, where they can edit.
        const listingId = outcome.listingId
        markPublished(listingId)
        await declare(listingId)
        void invalidateListingQueries(queryClient, listingId)
        toast(ALREADY_PUBLISHED_NOTICE, {
          duration: 10000,
          action: { label: 'Editar', onClick: () => navigate(`/app/listings/${listingId}/edit`) },
        })
        navigate(`/property/${listingId}`, { replace: true })
        reset()
        return
      }

      // Saved. The draft goes now — not when some dialog closes — so a
      // refresh, a back button or a second tab cannot publish it again.
      markPublished(outcome.listingId)
      await declare(outcome.listingId)
      if (!outcome.alreadyPublished) {
        AnalyticsLogger.listingCreated(data.operationType, {
          publisherRole: data.role,
          propertyType: data.propertyType,
          district: data.distrito,
        })
      }
      void invalidateListingQueries(queryClient, outcome.listingId)
      setPublishStatus('done')
    } catch (err) {
      console.error('Publish error:', err)
      publishingRef.current = false
      // One Spanish sentence saying what went wrong. The retry reuses the
      // same identity and skips the photos that already arrived.
      setSubmitError(err instanceof PublishError ? err.message : PUBLISH_ERROR_MESSAGES.other)
      setSessionClosed(err instanceof PublishError && err.failure === 'session')
      setPublishStatus('error')
    }
  }

  // After "¡PUBLICADO!": the new listing's page, which offers to share it.
  const handlePublishedShown = () => {
    const listingId = useListingFormStore.getState().publishedListingId
    if (!listingId) return
    navigate(`/property/${listingId}`, { replace: true, state: { justPublished: true } })
    reset()
  }

  return (
    <form onSubmit={handleSubmit(onSubmit, focusFirstError)} className="space-y-8">
      <section>
        <h2 className={WIZARD_HEADING}>Precio</h2>

        <div className="mt-3 grid grid-cols-2 gap-3">
          {(['PEN', 'USD'] as const).map((cur) => (
            <button
              key={cur}
              type="button"
              aria-pressed={currency === cur}
              onClick={() => setValue('currency', cur)}
              className={choiceButtonClass(currency === cur)}
            >
              {CURRENCY_BUTTONS[cur]}
            </button>
          ))}
        </div>

        <div className="mt-4">
          <div className="flex items-start gap-2">
            <span className="pt-2.5 text-base font-medium text-text-primary" aria-hidden="true">
              {CURRENCY_WORDS[currency]}
            </span>
            <Input
              type="text"
              inputMode="decimal"
              aria-label={`Precio en ${CURRENCY_WORDS[currency]}`}
              placeholder={`Ej: ${isAlquiler ? (isShortTerm ? '120' : '1,500') : '250,000'}`}
              error={errors.amount?.message}
              {...price.inputProps}
              onBlur={() => {
                // A paste the box kept as it was ("1.500,50" then edited)
                // shows with commas once the person leaves it.
                const shown = formatLocaleNumberText(price.text)
                if (shown !== null && shown !== price.text) price.setText(shown)
              }}
            />
          </div>
          {isAlquiler && (
            <p className="mt-1 text-sm text-text-secondary">
              {isShortTerm ? 'Precio por noche' : 'Precio mensual'}
            </p>
          )}
        </div>
      </section>

      {askAuthorisation && (
        <WizardAuthorisation
          ticked={authorisationTicked}
          onTick={setAuthorisationTicked}
          file={authorisationFile}
          onFile={setAuthorisationFile}
          locked={busy}
        />
      )}

      <div className="space-y-4">
        {submitError && (
          <p role="alert" data-wizard-error className="text-sm text-error">{submitError}</p>
        )}
        {sessionClosed && (
          <button
            type="button"
            onClick={() => void signInAgain()}
            className={`${WIZARD_BUTTON} w-full bg-secondary text-white hover:bg-secondary-hover`}
          >
            Iniciar sesión
          </button>
        )}

        {/* Edit mode: what is being saved */}
        {isEditMode && uploadProgress && (
          <p className="text-sm text-secondary">{uploadProgress}</p>
        )}

        {askAuthorisation && (
          // Kept in place once ticked (invisible), so the buttons never jump.
          <p
            id="authorisation-hint"
            aria-hidden={waitingForTick ? undefined : 'true'}
            className={`text-center font-sans text-sm text-ink ${waitingForTick ? '' : 'invisible'}`}
          >
            {AUTHORISATION_WORDS.hint}
          </p>
        )}

        <WizardNav onBack={prevStep} backDisabled={busy}>
          {isEditMode ? (
            <button
              type="submit"
              disabled={isSubmitting}
              className={`${WIZARD_BUTTON} flex-[2] bg-secondary text-white hover:bg-secondary-hover disabled:opacity-60`}
            >
              {isSubmitting ? 'Guardando…' : 'Guardar cambios'}
            </button>
          ) : (
            <FillingButton
              type="submit"
              status={publishStatus}
              progress={publishProgress}
              onDone={handlePublishedShown}
              disabled={waitingForTick}
              aria-describedby={waitingForTick ? 'authorisation-hint' : undefined}
              solid
              className="h-14 flex-[2]"
            >
              Publicar
            </FillingButton>
          )}
        </WizardNav>
      </div>
    </form>
  )
}
