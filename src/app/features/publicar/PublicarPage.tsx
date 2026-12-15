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
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { Check, X } from 'lucide-react'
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
import PasoPrecio from './PasoPrecio'
import { STEP_COUNT, STEP_NAMES, firstIncompleteStep, hasDraft, previewCard, stepErrors, type StepErrors } from './wizardModel'
import {
  CompanyPublishRefused, cannotPublish, choosesWhoAttends, gatewaySave, publisherLine, readAsesorOptions, readPublishAs, startingAttends,
  type AsesorOption, type Attends, type PublishAs,
} from './publishAs'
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
  const { setStep, reset, leaveEdit, persistDraft, recordUploadedPhoto, markPublished, claimPublishIdentity, renewPublishIdentity } =
    useListingFormStore()

  // Opened over an edit or over a draft already published: start fresh
  // before anything is painted (as CreateListingPage).
  const [staleAtOpen] = useState(() => {
    const s = useListingFormStore.getState()
    return s.isEditMode ? 'edit' : s.publishedListingId ? 'published' : null
  })
  const [fresh, setFresh] = useState(!staleAtOpen)
  useLayoutEffect(() => {
    if (staleAtOpen === 'edit') leaveEdit()
    else if (staleAtOpen === 'published') reset()
    // A draft left by the older wizard (five pages) opens on Precio y ayuda.
    const s = useListingFormStore.getState()
    if (s.step > STEP_COUNT) s.setStep(STEP_COUNT)
    // ADR-071 #7: "¿Quieres ayuda de asesores?" starts on, as drawn — on a
    // draft not begun yet, so a choice already made is never undone.
    if (!hasDraft(s.data, s.step) && !s.data.wantsRealtorHelp) s.updateData({ wantsRealtorHelp: true })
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

  const [showErrors, setShowErrors] = useState(false)
  const [publishError, setPublishError] = useState<string | null>(null)
  const [sessionClosed, setSessionClosed] = useState(false)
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

  // A new step starts at the top, with no errors showing.
  useEffect(() => {
    setShowErrors(false)
    window.scrollTo?.({ top: 0 })
  }, [step])

  const busy = status === 'filling' || status === 'done'
  useEffect(() => {
    useListingFormStore.getState().setNavigationLocked(busy)
    return () => useListingFormStore.getState().setNavigationLocked(false)
  }, [busy])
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
    setStep(step + 1)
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
    publishingRef.current = true
    setPublishError(null)
    setSessionClosed(false)
    setProgress(0)
    setStatus('filling')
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
        ...(company ? { save: gatewaySave(company.inmId, id, undefined, picked) } : {}),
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
      setPublishError(refused ?? (err instanceof PublishError ? err.message : PUBLISH_ERROR_MESSAGES.other))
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

  function close() {
    if (busy) return
    if (hasDraft(data, step)) setLeaving(true)
    else navigate('/app/listings')
  }

  if (!fresh) return null

  const blocked = publishAs ? cannotPublish(publishAs) : false
  const name = STEP_NAMES[step - 1] ?? ''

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
          {step === 3 && <PasoUbicacion errors={errors} showErrors={showErrors} />}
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
            />
          )}
          {step === 4 && sessionClosed && (
            <Button variant="main" className="mt-4" onClick={() => void signInAgain()}>Iniciar sesión</Button>
          )}
        </div>
        <aside className="hidden lg:block">{preview}</aside>
      </main>

      {/* Footer: ATRÁS · SIGUIENTE / PUBLICAR */}
      <footer className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-cream lg:bg-white">
        <div className="mx-auto flex h-[76px] max-w-[640px] items-center gap-3 px-4 sm:px-6 lg:h-[84px] lg:max-w-none lg:px-16">
          {step > 1 && (
            <>
              <span className="lg:hidden">
                <Button variant="ghost" onClick={() => setStep(step - 1)} disabled={busy}>Atrás</Button>
              </span>
              <span className="flex-1 lg:hidden" />
            </>
          )}
          <span className="hidden flex-1 lg:block" />
          {step === 1 && <span className="flex-1 lg:hidden" />}
          {step > 1 && (
            <span className="hidden lg:block">
              <Button variant="outline" className="w-[150px]" onClick={() => setStep(step - 1)} disabled={busy}>Atrás</Button>
            </span>
          )}
          {step < STEP_COUNT ? (
            <Button variant="main" className="min-w-[160px] lg:min-w-[220px]" onClick={next}>Siguiente</Button>
          ) : (
            <FillingButton
              type="button"
              tone="publish"
              status={status}
              progress={progress}
              onClick={() => void publish()}
              onDone={shown}
              disabled={blocked}
              solid
              className="h-[52px] min-w-[180px] lg:min-w-[220px]"
            >
              <span className="inline-flex items-center gap-2"><Check aria-hidden="true" className="h-5 w-5" strokeWidth={2.4} />Publicar</span>
            </FillingButton>
          )}
        </div>
      </footer>

      <ConfirmDialog
        open={leaving}
        title="¿Salir de Publicar?"
        body="Tu borrador queda guardado. Lo encuentras aquí cuando vuelvas."
        confirmLabel="Salir"
        cancelLabel="Seguir publicando"
        tone="main"
        onConfirm={() => { setLeaving(false); persistDraft(); navigate('/app/listings') }}
        onCancel={() => setLeaving(false)}
      />
    </div>
  )
}
