// NEG-22 — «Editar página» (concept F28), from «Tu página y QR»: cover, logo,
// name, the page's WhatsApp and «Sobre la inmobiliaria», with «Así te verán»
// beside it changing as she types. GUARDAR sends only what changed through
// inmobiliaria.updateProfile; the server checks who she is and every field.
// The cover is a Negocio extra (like on the page itself): without the plan it
// is not offered. The page's ADDRESS does not change with the name.
//
// PRO-14 (F56–F59, switch webNegocioFree): a chosen logo or cover opens the
// crop window first (PRO-12's, with the logo's rounded square or the cover's
// 3:1 band); a cover under 1200 px is refused there («Esta foto es pequeña»);
// a cover that did not upload leaves the page as it was, and the toast's
// REINTENTAR sends the same crop again.
import { useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { AlertCircle, BadgeCheck, Camera, Eye, Image as ImageIcon, ImagePlus, TriangleAlert } from 'lucide-react'
import { useSetPageMeta } from '@/app/components/shell/pageMetaContext'
import Avatar from '@/app/components/ui/Avatar'
import BackLink from '@/app/components/ui/BackLink'
import Button from '@/app/components/ui/Button'
import EmptyState, { PageSkeleton } from '@/app/components/ui/EmptyState'
import PhoneField from '@/app/components/ui/PhoneField'
import TextField from '@/app/components/ui/TextField'
import { FIELD_FOCUS, FOCUS_RING } from '@/app/components/ui/states'
import { ToastProvider, useToast } from '@/app/components/ui/Toast'
import { useDistrictNames } from '@/app/features/inmobiliaria/lib/officialDistricts'
import {
  companyPath, initialsName, placesLine, propertiesWord, type CompanyFeed, type PublicCompany,
} from '@/app/features/companyPages/lib/publicPages'
import { publicPagesService } from '@/app/features/companyPages/services/publicPagesService'
import { fullSize, profilePhoto, thumbnail } from '@/lib/imageUrl'
import { useTuPaginaAccess, useTuPaginaData } from '../hooks/useTuPagina'
import {
  ABOUT_MAX, aboutError, cleanName, nameError, whatsappError, whatsappNine,
} from '../lib/tuPagina'
import { updateProfile, uploadPageImage, type ProfileChange } from '../services/tuPaginaService'
import { CARD, PAGE } from './TuPaginaPage'
import { useCapabilitySwitch } from '@/lib/capabilitySwitches'
import PhotoCropDialog, { COVER_RATIO, type CropRect } from '@/app/features/profilePhoto/PhotoCropDialog'
import { openPhoto, renderCrop, OUTPUT_SIZE, type OpenedPhoto } from '@/app/features/profilePhoto/cropImage'
import { PHOTO_WORDS } from '@/app/features/profilePhoto/profilePhotoWords'
import { COVER_MIN_WIDTH, NEGOCIO_FREE_SWITCH, W as FREE } from '@/app/features/negocioFree/negocioFreeWords'
import { useGratisInm } from '@/app/features/negocioFree/useGratisInm'
import { BILLING_SWITCH, G, PLANES_PATH } from '@/app/features/negocioFree/gratisWords'

/** The widest cover kept (the page shows it at most ~1280 px wide). */
const COVER_MAX_WIDTH = 1800
type Slot = 'logo' | 'cover'

const OUTLINE_LINK = `inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-white px-5 font-sans text-sm font-bold uppercase tracking-[1px] text-secondary inset-ring-[1.5px] inset-ring-secondary transition-colors hover:bg-green-soft ${FOCUS_RING}`
const LABEL = 'font-sans text-sm font-medium uppercase tracking-[0.6px] text-ink-secondary'

export default function EditarPaginaPage() {
  const access = useTuPaginaAccess()
  useSetPageMeta({ title: 'Editar página' })
  if (access.status === 'loading') return <div className={PAGE}><PageSkeleton rows={3} /></div>
  if (access.status === 'off') return <Navigate to="/app" replace />
  return (
    <ToastProvider>
      <EditarLoaded inmId={access.inmId} />
    </ToastProvider>
  )
}

function EditarLoaded({ inmId }: { inmId: string }) {
  const data = useTuPaginaData(inmId, { withStats: false })
  // PRO-15 (F61): on Gratis the cover shows switched off, with «Ver planes».
  const gratis = useGratisInm()
  if (data.status === 'loading') return <div className={PAGE}><PageSkeleton rows={3} /></div>
  if (data.status === 'error') {
    return (
      <div className={PAGE}>
        <EmptyState icon="offline" tone="muted" title="No pudimos cargar tu página." action={{ label: 'Reintentar', variant: 'outline', onClick: data.retry }} className="py-16" />
      </div>
    )
  }
  if (data.status === 'not_public') return <Navigate to="/app/pagina" replace />
  return <EditarForm inmId={inmId} company={data.company} feed={data.feed} onSaved={data.setCompany} coverOff={gratis.status === 'on' && !data.feed.extras} />
}

/** An image chosen: its key once uploaded, and what to show meanwhile. */
type Picked = { key: string | null; shown: string | null; uploading: boolean }

export function EditarForm({
  inmId, company, feed, onSaved, photos: givenPhotos, coverOff = false,
}: {
  inmId: string
  company: PublicCompany
  feed: CompanyFeed
  onSaved: (c: PublicCompany) => void
  /** The preview's three photos; read from the page's listings when not given. */
  photos?: string[]
  /** PRO-15 (F61): a Gratis inmobiliaria — the cover slot is drawn switched off, not offered. */
  coverOff?: boolean
}) {
  const toast = useToast()
  const navigate = useNavigate()
  const [name, setName] = useState(company.name)
  const [nine, setNine] = useState(whatsappNine(company.whatsapp))
  const [about, setAbout] = useState(company.about)
  const [logo, setLogo] = useState<Picked>({ key: company.logoKey, shown: company.logoKey ? profilePhoto(company.logoKey) : null, uploading: false })
  const [cover, setCover] = useState<Picked>({ key: company.coverKey, shown: company.coverKey ? fullSize(company.coverKey) : null, uploading: false })
  const [submitted, setSubmitted] = useState(0)
  const [saving, setSaving] = useState(false)
  const [photos, setPhotos] = useState<string[]>(givenPhotos ?? [])

  useEffect(() => {
    if (givenPhotos) return
    let live = true
    publicPagesService.getListingsByIds(feed.listingIds.slice(0, 6), 6)
      .then((items) => {
        const refs = items.map((i) => i.property.media?.photoKeys?.[0] ?? i.property.media?.propertyPhotoUrls?.[0]).filter((r): r is string => !!r)
        if (live) setPhotos(refs.slice(0, 3).map(thumbnail))
      })
      .catch(() => {})
    return () => { live = false }
  }, [feed.listingIds, givenPhotos])

  const errors = { name: nameError(name), whatsapp: whatsappError(nine), about: aboutError(about) }
  const change = useMemo<ProfileChange>(() => {
    const c: ProfileChange = {}
    if (cleanName(name) !== company.name) c.name = cleanName(name)
    if (about.trim() !== company.about) c.about = about.trim()
    if (nine !== whatsappNine(company.whatsapp)) c.whatsapp = nine
    if (logo.key !== company.logoKey) c.logoKey = logo.key
    if (feed.extras && cover.key !== company.coverKey) c.coverKey = cover.key
    return c
  }, [name, about, nine, logo.key, cover.key, company, feed.extras])
  const dirty = Object.keys(change).length > 0
  const uploading = logo.uploading || cover.uploading

  const pick = async (file: File | undefined, set: (p: Picked) => void, before: Picked, full: boolean) => {
    if (!file) return
    const local = URL.createObjectURL(file)
    set({ key: before.key, shown: local, uploading: true })
    try {
      const key = await uploadPageImage(inmId, file)
      set({ key, shown: local, uploading: false })
    } catch {
      set(before)
      toast.show({ kind: 'error', message: full ? 'No se pudo subir la portada. Prueba con otra foto.' : 'No se pudo subir el logo. Prueba con otra imagen.' })
    }
  }

  // PRO-14: the crop window first, while webNegocioFree is on.
  const cropOn = useCapabilitySwitch(NEGOCIO_FREE_SWITCH)
  const logoInput = useRef<HTMLInputElement>(null)
  const coverInput = useRef<HTMLInputElement>(null)
  const [cropping, setCropping] = useState<{ slot: Slot; photo: OpenedPhoto } | null>(null)
  const latest = useRef({ logo, cover })
  latest.current = { logo, cover }

  const choose = async (file: File | undefined, slot: Slot) => {
    if (!file) return
    if (cropOn) toast.dismiss()
    if (!cropOn) { void pick(file, slot === 'cover' ? setCover : setLogo, slot === 'cover' ? cover : logo, slot === 'cover'); return }
    try {
      setCropping({ slot, photo: await openPhoto(file) })
    } catch {
      toast.show({ kind: 'error', message: PHOTO_WORDS.unreadable })
    }
  }

  const closeCrop = () => {
    if (cropping) URL.revokeObjectURL(cropping.photo.url)
    setCropping(null)
  }
  // The switch turned off with the window open: close it and let the photo go.
  useEffect(() => { if (!cropOn && cropping) closeCrop() })

  // Each send to a slot is numbered; a Reintentar from an older send does nothing.
  const sends = useRef<Record<Slot, number>>({ logo: 0, cover: 0 })
  // The local pictures this page made, let go when no longer shown or when it closes.
  const locals = useRef(new Set<string>())
  useEffect(() => () => { locals.current.forEach((u) => URL.revokeObjectURL(u)); locals.current.clear() }, [])
  const letGo = (url: string | null) => {
    if (url && locals.current.delete(url)) URL.revokeObjectURL(url)
  }

  /** One cropped image up; on failure the page stays as it was (F59: the cover's toast offers REINTENTAR). */
  const send = async (file: File, slot: Slot, given: Picked) => {
    const set = slot === 'cover' ? setCover : setLogo
    const before: Picked = { ...given, uploading: false }
    const mine = ++sends.current[slot]
    const local = URL.createObjectURL(file)
    locals.current.add(local)
    set({ key: before.key, shown: local, uploading: true })
    try {
      const key = await uploadPageImage(inmId, file)
      if (sends.current[slot] !== mine) { letGo(local); return }
      set({ key, shown: local, uploading: false })
      letGo(before.shown)
    } catch {
      letGo(local)
      if (sends.current[slot] !== mine) return
      set(before)
      toast.show(slot === 'cover'
        ? {
            kind: 'error',
            message: FREE.coverFailed,
            // Again on what the slot shows now, and only if nothing newer was sent to it.
            action: { label: FREE.retry, onClick: () => { if (sends.current[slot] === mine) void send(file, slot, latest.current[slot]) } },
          }
        : { kind: 'error', message: 'No se pudo subir el logo. Prueba con otra imagen.' })
    }
  }

  const useCrop = async (rect: CropRect) => {
    if (!cropping) return
    const { slot, photo } = cropping
    const w = Math.max(1, Math.min(COVER_MAX_WIDTH, Math.round(rect.sw)))
    const out = slot === 'cover' ? { w, h: Math.round(w / COVER_RATIO) } : { w: OUTPUT_SIZE, h: OUTPUT_SIZE }
    let blob: Blob
    try {
      blob = await renderCrop(photo.img, rect, out)
    } catch {
      toast.show({ kind: 'error', message: PHOTO_WORDS.unreadable })
      return
    }
    closeCrop()
    const file = new File([blob], `${slot}.${blob.type === 'image/jpeg' ? 'jpg' : 'webp'}`, { type: blob.type })
    void send(file, slot, latest.current[slot])
  }

  const otherPhoto = () => {
    const slot = cropping?.slot
    closeCrop()
    ;(slot === 'cover' ? coverInput : logoInput).current?.click()
  }

  // The widest 3:1 band the photo gives; under 1200 px it is refused (F58), and the zoom
  // never cuts the band below 1200 px of the photo.
  const band = cropping ? Math.min(cropping.photo.size.w, cropping.photo.size.h * COVER_RATIO) : 0
  const small = cropping?.slot === 'cover' && band < COVER_MIN_WIDTH
  const coverZoom = cropping?.slot === 'cover' && !small ? band / COVER_MIN_WIDTH : undefined

  const save = async () => {
    setSubmitted((n) => n + 1)
    if (errors.name || errors.whatsapp || errors.about || uploading) return
    if (!dirty) { navigate('/app/pagina'); return }
    setSaving(true)
    const out = await updateProfile(inmId, change)
    setSaving(false)
    if (!out.ok) {
      toast.show({ kind: 'error', message: out.code === 'forbidden' ? 'Solo una administradora puede cambiar la página.' : 'No se pudo guardar. Vuelve a intentarlo.' })
      return
    }
    onSaved({
      ...company,
      name: cleanName(name),
      about: about.trim(),
      whatsapp: nine ? `51${nine}` : null,
      logoKey: logo.key,
      coverKey: feed.extras ? cover.key : company.coverKey,
    })
    navigate('/app/pagina', { state: { saved: true } })
  }

  const places = useDistrictNames(company.districts, false).names // PE-06: any departamento

  return (
    <div className={`${PAGE} flex flex-col gap-4`} data-testid="editar-pagina">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <BackLink to="/app/pagina">Tu página y QR</BackLink>
        <div className="flex flex-wrap gap-2.5">
          <Link to={companyPath(company)} className={OUTLINE_LINK}><Eye aria-hidden="true" className="h-[18px] w-[18px]" /> Ver mi página</Link>
          <Button variant="main" size="sm" isLoading={saving} disabled={uploading} onClick={() => { void save() }}>Guardar</Button>
        </div>
      </div>

      <div className="grid items-start gap-4 sm:gap-5 lg:grid-cols-[3fr_2fr]">
        <form className={`${CARD} flex flex-col gap-5 p-5 sm:p-6`} onSubmit={(e) => { e.preventDefault(); void save() }} noValidate>
          {coverOff && <CoverOff />}
          {feed.extras && (
            <ImageSlot
              label="Portada"
              button="Cambiar portada"
              picked={cover}
              onPick={(f) => void choose(f, 'cover')}
              inputRef={coverInput}
              onRemove={cover.key ? () => setCover({ key: null, shown: null, uploading: false }) : undefined}
              wide
            />
          )}
          <div className="flex flex-wrap items-center gap-4">
            <Avatar name={initialsName(cleanName(name) || company.name)} photoUrl={logo.shown ?? undefined} size={72} square className="rounded-[16px]!" />
            <ImageSlot
              label="Logo"
              button="Cambiar logo"
              picked={logo}
              onPick={(f) => void choose(f, 'logo')}
              inputRef={logoInput}
              onRemove={logo.key ? () => setLogo({ key: null, shown: null, uploading: false }) : undefined}
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField
              label="Nombre"
              value={name}
              maxLength={90}
              onChange={(e) => setName(e.target.value)}
              validate={nameError}
              showErrors={submitted > 0}
              submitCount={submitted}
              hint="Tu dirección en Oqupa no cambia."
            />
            <PhoneField
              label="WhatsApp de la página"
              value={nine}
              onValueChange={setNine}
              optional
              showErrors={submitted > 0}
              submitCount={submitted}
              hint="Déjalo vacío si no quieres mostrarlo."
            />
          </div>
          <AboutField value={about} onChange={setAbout} error={submitted > 0 ? errors.about : null} />
        </form>

        <section aria-label="Así te verán" className="flex flex-col gap-2 lg:sticky lg:top-24">
          <p className={LABEL}>Así te verán</p>
          <div className={`${CARD} overflow-hidden`} data-testid="editar-preview">
            {feed.extras && cover.shown && <img src={cover.shown} alt="" className="h-[96px] w-full object-cover" />}
            <div className="flex flex-col gap-3 p-4">
              <div className="flex items-center gap-3">
                <Avatar name={initialsName(cleanName(name) || company.name)} photoUrl={logo.shown ?? undefined} size={48} square className="rounded-[12px]!" />
                <div className="min-w-0">
                  <p className="flex items-center gap-1.5 font-serif text-[20px] font-normal leading-tight text-ink">
                    <span className="truncate">{cleanName(name) || company.name}</span>
                    {company.rucVerified && <BadgeCheck aria-label="Verificada" className="h-4 w-4 flex-none text-secondary" />}
                  </p>
                  {places.length > 0 && <p className="truncate font-sans text-sm text-ink-secondary">{placesLine(places)}</p>}
                </div>
              </div>
              {photos.length > 0 && (
                <div className="grid grid-cols-3 gap-1.5">
                  {photos.map((src) => <img key={src} src={src} alt="" className="aspect-[4/3] w-full rounded-[8px] object-cover" />)}
                </div>
              )}
              <p className="font-sans text-sm text-ink-secondary">{propertiesWord(feed.listingCount)}</p>
              {about.trim() && <p className="line-clamp-4 whitespace-pre-line font-sans text-[15px] text-ink">{about.trim()}</p>}
              {nine.length === 9 && !errors.whatsapp && (
                <p className="font-sans text-sm text-ink-secondary">WhatsApp: <span className="text-ink">+51 {nine.slice(0, 3)} {nine.slice(3, 6)} {nine.slice(6)}</span></p>
              )}
            </div>
          </div>
        </section>
      </div>

      {cropOn && cropping && (
        <PhotoCropDialog
          photo={cropping.photo}
          shape={cropping.slot}
          words={cropping?.slot === 'cover'
            ? { title: FREE.coverTitle, hint: FREE.coverHint, use: FREE.coverUse }
            : { title: FREE.logoTitle, hint: FREE.logoHint, use: FREE.logoUse }}
          refuse={small}
          maxZoom={coverZoom}
          warning={small ? <SmallPhoto /> : undefined}
          onUse={useCrop}
          onOther={otherPhoto}
          onClose={closeCrop}
        />
      )}
    </div>
  )
}

/** F61 w-x-editpage-gratis: the cover is part of Negocio; a quiet band with the way to the plans, no buy button. */
function CoverOff() {
  const sells = useCapabilitySwitch(BILLING_SWITCH)
  return (
    <div data-testid="cover-off" className="flex h-[150px] w-full flex-col items-center justify-center gap-2 rounded-[14px] bg-surface-muted px-4 text-center">
      <ImageIcon aria-hidden="true" className="h-6 w-6 text-ink-secondary" strokeWidth={1.6} />
      <p className="font-sans text-base text-ink-secondary">
        {G.coverOff}{sells && <> · <Link to={PLANES_PATH} className={`rounded-sm font-medium text-secondary hover:text-secondary-hover ${FOCUS_RING}`}>{G.seePlans}</Link></>}
      </p>
    </div>
  )
}

/** F58: the cover is under 1200 px wide. */
function SmallPhoto() {
  return (
    <div role="alert" className="flex items-start gap-2.5 rounded-[12px] bg-yellow-soft px-3.5 py-3 text-left">
      <TriangleAlert aria-hidden="true" className="mt-px h-5 w-5 shrink-0 text-ink" strokeWidth={2} />
      <div>
        <p className="font-sans text-[15px] font-medium text-ink">{FREE.smallTitle}</p>
        <p className="font-sans text-sm text-ink">{FREE.smallLine}</p>
      </div>
    </div>
  )
}

function ImageSlot({ label, button, picked, onPick, onRemove, wide = false, inputRef }: {
  label: string; button: string; picked: Picked; onPick: (f: File | undefined) => void; onRemove?: () => void; wide?: boolean
  /** PRO-14: the caller's handle on the file input, so «Elegir otra» can open it again. */
  inputRef?: RefObject<HTMLInputElement | null>
}) {
  const own = useRef<HTMLInputElement>(null)
  const input = inputRef ?? own
  const open = () => input.current?.click()
  const choose = (
    <>
      <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" aria-label={button} tabIndex={-1}
        onChange={(e) => { onPick(e.target.files?.[0]); e.target.value = '' }} />
      <button type="button" onClick={open} disabled={picked.uploading}
        className={`inline-flex min-h-10 items-center gap-2 rounded-full bg-white px-4 font-sans text-xs font-bold uppercase tracking-[1px] text-secondary inset-ring-[1.5px] inset-ring-secondary hover:bg-green-soft disabled:opacity-60 ${FOCUS_RING}`}>
        {wide ? <Camera aria-hidden="true" className="h-4 w-4" /> : <ImagePlus aria-hidden="true" className="h-4 w-4" />}
        {picked.uploading ? 'Subiendo…' : button}
      </button>
      {onRemove && !picked.uploading && (
        <button type="button" onClick={onRemove} className={`min-h-10 rounded-full px-3 font-sans text-xs font-bold uppercase tracking-[1px] text-ink-secondary hover:text-ink ${FOCUS_RING}`}>
          Quitar
        </button>
      )}
    </>
  )
  if (!wide) return <div className="flex flex-wrap items-center gap-2">{choose}</div>
  return (
    <div className="flex flex-col gap-1.5">
      <p className={LABEL}>{label}</p>
      <div className="relative h-[150px] w-full overflow-hidden rounded-[14px] bg-surface-muted">
        {picked.shown && <img src={picked.shown} alt="" className="h-full w-full object-cover" />}
        <div className="absolute bottom-3 right-3 flex flex-wrap items-center gap-2">{choose}</div>
      </div>
    </div>
  )
}

function AboutField({ value, onChange, error }: { value: string; onChange: (v: string) => void; error: string | null }) {
  const left = ABOUT_MAX - value.trim().length
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor="sobre" className={LABEL}>Sobre la inmobiliaria</label>
      <textarea
        id="sobre"
        value={value}
        rows={5}
        onChange={(e) => onChange(e.target.value)}
        aria-invalid={error ? 'true' : undefined}
        aria-describedby="sobre-help"
        className={`w-full resize-y rounded-chip bg-white px-3.5 py-3 font-sans text-base text-ink outline-none placeholder:text-ink-tertiary ${error ? 'inset-ring-2 inset-ring-error' : `inset-ring-1 inset-ring-separator hover:inset-ring-ink-tertiary ${FIELD_FOCUS}`}`}
        placeholder="Qué hacen, desde cuándo, en qué zonas."
      />
      {error ? (
        <p id="sobre-help" className="flex items-start gap-1.5 font-sans text-[14px] leading-[19px] text-error-strong">
          <AlertCircle aria-hidden="true" className="mt-px h-4 w-4 shrink-0 text-error" />{error}
        </p>
      ) : (
        <p id="sobre-help" className={`font-sans text-[14px] leading-[19px] ${left < 0 ? 'text-error-strong' : 'text-ink-secondary'}`}>
          {left >= 0 ? `Quedan ${left} caracteres.` : `Sobran ${-left} caracteres.`}
        </p>
      )}
    </div>
  )
}
