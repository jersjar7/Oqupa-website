// PUB-04b — the website's Editar in the concept's look (w-x-edit, and the
// Eliminar window w-x-delete). Every section of publishing on one page, each
// open, with GUARDAR CAMBIOS:
//
//   Fotos · Detalles (Paso 2) · Precio (Paso 4) · Ubicación (Paso 3, in a
//   window from "Cambiar") · Ayuda de asesores · Eliminar
//
// The sections are PUB-08's own (PasoDetalles, PasoPrecio, PasoUbicacion in
// their `section` form, Paso 1's photo grid); the form is the one the older
// edit fills (listingFormStore, useEditPrefill), and saving is the one edit
// engine (saveListingEdit): the description through the command gateway when
// the server's `commandGateway` switch is on — so the edit shows in Actividad
// with Deshacer and an out-of-date edit is refused in Spanish — the rest as
// before. Same address as before (/app/listings/:id/edit), so every way an
// owner reaches Editar still works.
//
// Behind the `publishWizard` switch with the rest of PUB-08 (off on
// production): off, the older five-page edit opens.
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { AlertCircle, Eye, Handshake } from 'lucide-react'
import { BackLink, Button, ConfirmDialog, Modal, Spinner, Switch, ToastProvider } from '@/app/components/ui'
import { FOCUS_RING } from '@/app/components/ui/states'
import { useListingFormStore } from '@/stores/listingFormStore'
import { useAuthStore } from '@/stores/authStore'
import { useCapabilitySwitch } from '@/lib/capabilitySwitches'
import { useMarkListingClosed, useSetRealtorHelp } from '@/hooks/useListings'
import { realtorHelpDisableWarning } from '@/lib/realtorHelpWarning'
import { isBoostLive } from '@/lib/boostState'
import { fullListingSchema } from '@/schemas/listingSchema'
import { PROPERTY_TYPE_LABELS } from '@/types/enums'
import { useEditPrefill } from '@/app/features/listings/useEditPrefill'
import { issuesThatCount } from '@/app/features/listings/editLimits'
import { saveListingEdit, type DescriptionKeyRef } from '@/app/features/listings/saveListingEdit'
import QuitarDialog, { REMOVED_TOAST } from '@/app/features/papelera/components/QuitarDialog'
import { PAPELERA_SWITCH } from '@/app/features/papelera/papeleraSwitch'
import { closeSuggestion, restoredToast } from '@/app/features/papelera/lib/trashDisplay'
import { newIdempotencyKey, restoreTrashEntry } from '@/app/features/papelera/services/papeleraService'
import CloseSurveyModal from '@/app/features/dashboard/components/CloseSurveyModal'
import EditarFotos, { editPhotosError } from './EditarFotos'
import PasoDetalles from './PasoDetalles'
import PasoPrecio from './PasoPrecio'
import PasoUbicacion from './PasoUbicacion'
import { editErrors, editSectionOf, editTitle, priceText, type StepErrors } from './wizardModel'

const TOKEN = (import.meta.env.VITE_MAPBOX_ACCESS_TOKEN as string | undefined) ?? ''
const MIS_PROPIEDADES = '/app/listings'

/** The Ubicación card's little map: a still picture with the pin (Mapbox Static Images). */
export function staticMapUrl(lat: number, lng: number): string {
  const at = `${lng.toFixed(6)},${lat.toFixed(6)}`
  return `https://api.mapbox.com/styles/v1/mapbox/streets-v12/static/pin-s+3a6a55(${at})/${at},14.5,0/640x260@2x?access_token=${encodeURIComponent(TOKEN)}`
}

/** "Urb. Miraflores, Castilla · solo la zona" (w-x-edit). */
export function placeLine(d: { calle: string; urbanizacion: string; distrito: string; showExactLocation: boolean }): string {
  const where = d.showExactLocation
    ? [d.calle.trim(), d.distrito].filter(Boolean).join(', ')
    : [d.urbanizacion.trim(), d.distrito].filter(Boolean).join(', ')
  return `${where || 'Sin ubicación'} · ${d.showExactLocation ? 'dirección exacta' : 'solo la zona'}`
}

function Section({ title, action, children, id }: { title: string; action?: ReactNode; children: ReactNode; id?: string }) {
  return (
    <section id={id} aria-label={title} className="rounded-card bg-white p-4 shadow-card sm:p-5">
      <div className="flex min-h-11 items-center justify-between gap-3">
        <h2 className="font-serif text-[22px] font-normal leading-7 text-ink">{title}</h2>
        {action}
      </div>
      <div className="mt-3">{children}</div>
    </section>
  )
}

export default function EditarPage() {
  return (
    <ToastProvider>
      <EditarInner />
    </ToastProvider>
  )
}

function EditarInner() {
  const { id } = useParams()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const user = useAuthStore((s) => s.user)
  const { result, isLoading, error, initialized } = useEditPrefill(id)
  const data = useListingFormStore((s) => s.data)
  const editListingId = useListingFormStore((s) => s.editListingId)
  const editPropertyId = useListingFormStore((s) => s.editPropertyId)
  const papeleraOn = useCapabilitySwitch(PAPELERA_SWITCH)
  const markClosed = useMarkListingClosed()
  const setRealtorHelp = useSetRealtorHelp()

  const [showErrors, setShowErrors] = useState(false)
  const [saving, setSaving] = useState(false)
  const [progress, setProgress] = useState<string | null>(null)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [placeOpen, setPlaceOpen] = useState(false)
  const [quitarOpen, setQuitarOpen] = useState(false)
  const [surveyOpen, setSurveyOpen] = useState(false)
  const [helpOffAsk, setHelpOffAsk] = useState(false)
  // A cancelled "turn off" puts the switch back where it was.
  const [helpSwitchKey, setHelpSwitchKey] = useState(0)
  // The still map could not load (offline, or a host the token does not allow): an empty frame.
  const [mapFailed, setMapFailed] = useState(false)
  const descriptionKey: DescriptionKeyRef = useRef<{ key: string; request: string } | null>(null)

  // Leaving while photos and the listing are on their way would lose them.
  useEffect(() => {
    if (!saving) return
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = '' }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [saving])

  if (isLoading || (!error && result && !initialized)) {
    return (
      <div className="flex flex-1 items-center justify-center py-24">
        <Spinner size="lg" />
      </div>
    )
  }

  if (error || !result) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-4 py-24">
        <p className="text-error-strong">No se pudo cargar la publicación.</p>
        <BackLink to={MIS_PROPIEDADES}>Mis propiedades</BackLink>
      </div>
    )
  }

  const { listing, property } = result
  const errors: StepErrors = editErrors(data, issuesThatCount)
  const photoCount = data.existingPhotoUrls.length + data.photos.length
  const photosError = editPhotosError(photoCount, data.originalExistingPhotoUrls.length)
  const placeHasError = showErrors && Object.keys(errors).some((k) => editSectionOf(k) === 'ubicacion')

  const isActive = listing.status === 'active'
  const hasAcceptedAsesor = !!listing.assignedRealtorId && listing.assignmentStatus === 'accepted'
  // Company listings never ask for help (11 §4); an accepted asesor hides it (PUB-16).
  const showHelp = isActive && !listing.inmId && !hasAcceptedAsesor
  const summary = `${PROPERTY_TYPE_LABELS[property.propertyType] ?? 'Propiedad'}${property.location.distrito ? ` en ${property.location.distrito}` : ''}${(() => {
    const p = priceText({ amount: listing.price.amount, currency: listing.price.currency, operationType: property.operationType, rentalDurationType: property.rentalDurationType ?? '' })
    return p ? ` · ${p}` : ''
  })()}`
  const suggestion = closeSuggestion({ isRental: property.operationType === 'alquiler', propertyType: property.propertyType })

  function scrollToFirstError() {
    requestAnimationFrame(() => document.querySelector<HTMLElement>('[data-wizard-error]')?.scrollIntoView?.({ block: 'center', behavior: 'smooth' }))
  }

  async function save() {
    if (saving || !user || !editListingId || !editPropertyId) return
    const d = useListingFormStore.getState().data
    const e = editErrors(d, issuesThatCount)
    const pe = editPhotosError(d.existingPhotoUrls.length + d.photos.length, d.originalExistingPhotoUrls.length)
    setSaveError(null)
    if (Object.keys(e).length > 0 || pe) {
      setShowErrors(true)
      // A missing place is fixed in its window.
      if (!pe && Object.keys(e).every((k) => editSectionOf(k) === 'ubicacion')) setPlaceOpen(true)
      else scrollToFirstError()
      return
    }
    // The whole listing, as the older edit checks it (limits only on what changed).
    const checked = {
      ...d,
      totalAreaInSquareMeters: d.totalAreaInSquareMeters ?? undefined,
      latitude: d.latitude ?? undefined,
      longitude: d.longitude ?? undefined,
      amount: d.amount ?? undefined,
    }
    const full = fullListingSchema.safeParse(checked)
    const blocking = full.success ? [] : issuesThatCount(full.error.issues, checked)
    if (blocking.length > 0) {
      setSaveError(blocking[0]?.message ?? 'Faltan datos obligatorios.')
      return
    }

    setSaving(true)
    try {
      const r = await saveListingEdit({
        user,
        data: d,
        price: { amount: d.amount!, currency: d.currency },
        listingId: editListingId,
        propertyId: editPropertyId,
        descriptionKey,
        onProgress: setProgress,
        queryClient,
      })
      if (r.kind === 'stale') {
        // "Alguien cambió esto mientras lo editabas. Vuelve a abrirlo."
        // The page loads the listing again (useEditPrefill).
        toast.error(r.message)
        useListingFormStore.getState().requestEditReload()
        return
      }
      if (r.kind === 'failed') {
        setSaveError(r.message)
        return
      }
      useListingFormStore.getState().leaveEdit()
      toast.success('Guardamos los cambios.')
      navigate(MIS_PROPIEDADES)
    } finally {
      setSaving(false)
      setProgress(null)
    }
  }

  function leaveToList() {
    useListingFormStore.getState().leaveEdit()
    navigate(MIS_PROPIEDADES)
  }

  // After Eliminar: "Se quitó" with Deshacer, on the way back to Mis propiedades.
  function removed(trashId: string | null) {
    const uid = user?.id
    toast(REMOVED_TOAST, trashId && uid ? {
      duration: 8000,
      action: {
        label: 'Deshacer',
        onClick: () => {
          void restoreTrashEntry({ trashId, uid, idempotencyKey: newIdempotencyKey() }).then((res) => {
            void queryClient.invalidateQueries()
            if (res.ok) toast.success(restoredToast(property.propertyType))
            else toast.error(res.message)
          })
        },
      },
    } : undefined)
    leaveToList()
  }

  const saveButton = (wide: boolean) => (
    <Button variant="main" className={wide ? 'w-full' : ''} isLoading={saving} onClick={() => void save()}>
      Guardar cambios
    </Button>
  )

  return (
    <div className="mx-auto w-full max-w-[1320px] px-4 pb-28 pt-5 sm:px-6 lg:px-10 lg:pb-16 lg:pt-6 xl:px-16">
      <BackLink to={MIS_PROPIEDADES}>Mis propiedades</BackLink>
      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <h1 className="min-w-0 font-serif text-[28px] font-normal leading-[34px] text-ink">
          {editTitle(data.propertyType, data.distrito)}
        </h1>
        <div className="flex items-center gap-2.5">
          <a
            href={`/property/${listing.id}`}
            target="_blank"
            rel="noopener"
            className={`inline-flex h-11 items-center gap-2 rounded-full px-4 font-sans text-[14px] font-bold uppercase tracking-[1px] text-secondary inset-ring-[1.5px] inset-ring-secondary transition-colors hover:bg-green-soft ${FOCUS_RING}`}
          >
            <Eye aria-hidden="true" className="h-4 w-4" strokeWidth={2} />
            Ver como la ven
          </a>
          <span className="hidden lg:block">{saveButton(false)}</span>
        </div>
      </div>

      <div className="mt-5 grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(320px,380px)]">
        <div className="flex min-w-0 flex-col gap-4">
          <Section title="Fotos">
            <EditarFotos error={showErrors ? photosError : null} />
          </Section>
          <Section title="Detalles">
            <PasoDetalles section errors={errors} showErrors={showErrors} />
          </Section>
        </div>

        <div className="flex min-w-0 flex-col gap-4">
          <Section title="Precio">
            <PasoPrecio section errors={errors} showErrors={showErrors} publishAs={null} personName="" />
          </Section>

          <Section
            title="Ubicación"
            action={(
              <button
                type="button"
                onClick={() => setPlaceOpen(true)}
                className={`min-h-11 cursor-pointer rounded px-1 font-sans text-base font-medium text-secondary underline-offset-[3px] hover:underline ${FOCUS_RING}`}
              >
                Cambiar
              </button>
            )}
          >
            <button
              type="button"
              aria-label="Cambiar la ubicación"
              onClick={() => setPlaceOpen(true)}
              className={`block w-full cursor-pointer overflow-hidden rounded-[12px] bg-surface-muted ${FOCUS_RING}`}
            >
              {data.latitude != null && data.longitude != null && TOKEN && !mapFailed ? (
                <img src={staticMapUrl(data.latitude, data.longitude)} alt="" onError={() => setMapFailed(true)} className="h-[130px] w-full object-cover" />
              ) : (
                <span className="block h-[130px]" />
              )}
            </button>
            <p className="mt-2 text-[15px] leading-5 text-ink-secondary">{placeLine(data)}</p>
            {placeHasError && (
              <p data-wizard-error className="mt-2 flex items-start gap-1.5 font-sans text-[14px] leading-[19px] text-error-strong">
                <AlertCircle aria-hidden="true" className="mt-px h-4 w-4 shrink-0 text-error" />
                <span>Revisa la ubicación.</span>
              </p>
            )}
          </Section>

          {showHelp && (
            <div className="flex items-center gap-3 rounded-card bg-white p-4 shadow-card sm:p-5">
              <span aria-hidden="true" className="hidden size-11 shrink-0 items-center justify-center rounded-[12px] bg-green-soft text-green-d min-[400px]:flex">
                <Handshake className="h-[22px] w-[22px]" strokeWidth={1.9} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="font-sans text-base font-medium text-ink">Ayuda de asesores</p>
                <p className="text-[15px] leading-5 text-ink-secondary">Asesores de tu zona pueden ofrecerte ayuda. Tú decides.</p>
              </div>
              <Switch
                key={helpSwitchKey}
                hideLabel
                label="Ayuda de asesores"
                checked={!!listing.wantsRealtorHelp}
                onChange={(next) => {
                  // Turning on acts at once; turning off releases the asesores, so it asks first.
                  if (next) return setRealtorHelp.mutateAsync({ listingId: listing.id, on: true })
                  setHelpOffAsk(true)
                }}
              />
            </div>
          )}

          {papeleraOn && (
            <div className="flex justify-center lg:justify-start">
              <button
                type="button"
                onClick={() => setQuitarOpen(true)}
                className={`min-h-11 cursor-pointer rounded px-1 font-sans text-base font-medium text-error-strong underline-offset-[3px] hover:underline ${FOCUS_RING}`}
              >
                Eliminar la publicación
              </button>
            </div>
          )}
        </div>
      </div>

      {(saveError || progress) && (
        <div className="mt-4 lg:text-right">
          {saveError && (
            <p role="alert" className="inline-flex items-start gap-1.5 font-sans text-[15px] leading-5 text-error-strong">
              <AlertCircle aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-error" />
              <span>{saveError}</span>
            </p>
          )}
          {progress && !saveError && <p className="text-[15px] text-secondary">{progress}</p>}
        </div>
      )}

      {/* Phone and tablet: GUARDAR CAMBIOS stays at the bottom of the screen — on the phone right on top of the
          shell's tabs (3.5rem, plus the iPhone's home line), from md up beside the sidebar. The page keeps room
          under its last card (pb-28) so nothing ends under the bar. */}
      <div className="fixed inset-x-0 bottom-[calc(3.5rem+env(safe-area-inset-bottom,0px))] z-30 border-t border-border bg-cream px-4 py-3 sm:px-6 md:bottom-0 md:left-[var(--app-sidebar-w,0px)] lg:hidden">
        {saveButton(true)}
      </div>

      <Modal isOpen={placeOpen} onClose={() => setPlaceOpen(false)} title="Ubicación" placement="sheet" size="wide">
        <PasoUbicacion section errors={errors} showErrors={showErrors} />
        <div className="mt-5 flex justify-end">
          <Button variant="main" className="w-full sm:w-auto sm:min-w-[160px]" onClick={() => setPlaceOpen(false)}>Listo</Button>
        </div>
      </Modal>

      {quitarOpen && (
        <QuitarDialog
          listingId={listing.id}
          version={listing.version}
          summary={summary}
          boostLive={isBoostLive(listing)}
          propertyType={property.propertyType}
          onClose={() => setQuitarOpen(false)}
          afterRemoved={removed}
          closeOffer={isActive ? {
            ...suggestion,
            onChoose: () => {
              markClosed.mutate(
                { listingId: listing.id, status: property.operationType === 'alquiler' ? 'rented' : 'sold' },
                { onSuccess: () => { setQuitarOpen(false); setSurveyOpen(true) } },
              )
            },
          } : undefined}
        />
      )}

      <CloseSurveyModal
        isOpen={surveyOpen}
        listingId={listing.id}
        isRental={property.operationType === 'alquiler'}
        onClose={() => { setSurveyOpen(false); leaveToList() }}
      />

      <ConfirmDialog
        open={helpOffAsk}
        title="¿Desactivar la ayuda de asesores?"
        body={realtorHelpDisableWarning({ assignmentStatus: listing.assignmentStatus, claimsCount: listing.currentClaimsCount ?? 0 }) || undefined}
        confirmLabel="Sí, desactivar"
        tone="main"
        saving={setRealtorHelp.isPending}
        onConfirm={() =>
          setRealtorHelp.mutate(
            { listingId: listing.id, on: false },
            { onSuccess: () => setHelpOffAsk(false) },
          )
        }
        onCancel={() => { setHelpOffAsk(false); setHelpSwitchKey((k) => k + 1) }}
      />
    </div>
  )
}
