// PRO-12 — the photo row of «Nombre y foto» (C67–C73): the photo (or the
// initials), CAMBIAR FOTO with its menu (w-photo-menu), Quitar, the line
// under them; the crop (w-photo-crop, m-w-photo-crop-ios), the ring while it
// uploads (w-photo-uploading), the red line with Reintentar (w-photo-failed),
// «Tu foto cambió» (w-photo-done) and «Quitamos tu foto» with Deshacer
// (w-photo-removed). Shared later by the logo and cover (PRO-14).
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { toast } from 'sonner'
import { Camera, CircleAlert, ImagePlus, Upload } from 'lucide-react'
import Menu from '@/app/components/ui/Menu'
import Button from '@/app/components/ui/Button'
import { useMediaQuery } from '@/hooks/useMediaQuery'
import { profilePhoto as photoUrlFor } from '@/lib/imageUrl'
import { ACCOUNT_TOAST } from '@/app/features/ajustes/accountToast'
import PhotoCropDialog from './PhotoCropDialog'
import { openPhoto, renderCrop, type OpenedPhoto } from './cropImage'
import { ProfilePhotoController, type ProfilePhotoGateway } from './profilePhotoController'
import { PHOTO_WORDS as W } from './profilePhotoWords'

export interface ProfilePhotoEditorProps {
  name: string
  photoKey: string | null | undefined
  gateway: ProfilePhotoGateway
  /** The account's photo changed here (a key, or null when removed). */
  onSaved?: (photoKey: string | null) => void
  /** Tells the page an upload is running (GUARDAR waits, w-photo-uploading). */
  onBusyChange?: (busy: boolean) => void
}

const SIZE = 72

export function initialsOf(name: string): string {
  // First and last word, as Avatar and the app (PRO-02) draw it.
  const words = name.split(/\s+/).filter(Boolean)
  const pick = words.length > 1 ? [words[0]!, words[words.length - 1]!] : words.slice(0, 1)
  return pick.map((w) => Array.from(w)[0] ?? '').join('').toUpperCase() || '·'
}

export default function ProfilePhotoEditor({ name, photoKey, gateway, onSaved, onBusyChange }: ProfilePhotoEditorProps) {
  const controller = useMemo(() => new ProfilePhotoController(gateway, photoKey), [gateway]) // eslint-disable-line react-hooks/exhaustive-deps
  const state = useSyncExternalStore(controller.subscribe, () => controller.state, () => controller.state)
  const touch = useMediaQuery('(pointer: coarse)')
  // At phone width the row is the asesor editor's (m-w-editagent): two links under each other, no line.
  const narrow = useMediaQuery('(max-width: 639px)')
  const uploadInput = useRef<HTMLInputElement>(null)
  const cameraInput = useRef<HTMLInputElement>(null)
  const [opened, setOpened] = useState<OpenedPhoto | null>(null)
  const previews = useRef<string[]>([])

  // The photo changed elsewhere (the app, another tab): follow it when idle.
  useEffect(() => { controller.syncSaved(photoKey) }, [controller, photoKey])
  useEffect(() => { onBusyChange?.(state.phase === 'uploading') }, [state.phase, onBusyChange])
  useEffect(() => () => { previews.current.forEach((u) => URL.revokeObjectURL(u)) }, [])

  const busy = state.phase === 'uploading'

  const choose = (camera: boolean) => {
    controller.clearProblem()
    const el = camera ? cameraInput.current : uploadInput.current
    if (el) { el.value = ''; el.click() }
  }

  const onFile = async (file: File | undefined) => {
    if (!file) return
    try {
      const p = await openPhoto(file)
      previews.current.push(p.url)
      setOpened(p)
    } catch {
      controller.couldNotOpen()
    }
  }

  const onUse = async (rect: { sx: number; sy: number; size: number }) => {
    if (!opened) return
    let blob: Blob
    try {
      blob = await renderCrop(opened.img, rect)
    } catch {
      setOpened(null)
      controller.couldNotOpen()
      return
    }
    const preview = URL.createObjectURL(blob)
    previews.current.push(preview)
    setOpened(null)
    const ok = await controller.useNewPhoto(blob, preview)
    if (ok) {
      onSaved?.(controller.state.photoKey)
      toast.success(W.done, ACCOUNT_TOAST)
    }
  }

  const retry = async () => {
    const ok = await controller.retry()
    if (ok) {
      onSaved?.(controller.state.photoKey)
      toast.success(W.done, ACCOUNT_TOAST)
    }
  }

  const remove = async () => {
    const removing = controller.remove()
    // Quitar does not ask: the initials and the toast at once (L24/C73).
    const id = toast.success(W.removed, {
      ...ACCOUNT_TOAST,
      actionButtonStyle: { background: 'transparent', color: '#fff', textDecoration: 'underline', textUnderlineOffset: 3, fontSize: 14.5, fontWeight: 500 },
      action: {
        label: W.undo,
        onClick: () => {
          void (async () => {
            await removing
            if (await controller.undoRemove()) onSaved?.(controller.state.photoKey)
          })()
        },
      },
    })
    if (await removing) onSaved?.(null)
    else toast.dismiss(id)
  }

  const shown = state.preview ?? (state.photoKey ? photoUrlFor(state.photoKey) : null)
  const has = state.photoKey !== null
  const where = touch ? 'phone' : 'computer'
  const entries = [
    { id: 'upload', label: W.upload, description: narrow ? undefined : W.uploadFrom[where], icon: <Upload className="h-5 w-5 text-secondary" />, onSelect: () => choose(false) },
    // A computer's camera needs its own window, not drawn yet (missing-designs.md): phones only for now.
    ...(touch ? [{ id: 'take', label: W.take, description: narrow ? undefined : W.takeWith[where], icon: <Camera className="h-5 w-5 text-secondary" />, onSelect: () => choose(true) }] : []),
  ]

  return (
    <div data-testid="profile-photo-editor">
      <div className="flex items-center gap-4">
        <PhotoCircle name={name} url={shown} progress={busy ? state.progress : null} size={narrow ? 64 : SIZE} />
        <div className={`flex min-w-0 flex-col ${narrow ? '' : 'gap-1.5'}`}>
          <div className={narrow ? 'flex flex-wrap items-center gap-x-5' : 'flex flex-wrap items-center gap-2.5'}>
            <Menu
              label={W.menuLabel}
              entries={entries}
              panelClassName={narrow ? 'w-[220px]' : 'w-[260px]'}
              renderTrigger={({ ref, open, onClick, onKeyDown, ...p }) => (
                // While it uploads the row stays as drawn (w-photo-uploading) but does nothing.
                narrow ? (
                  <button
                    ref={ref}
                    type="button"
                    {...p}
                    aria-disabled={busy ? 'true' : undefined}
                    onClick={busy ? undefined : onClick}
                    onKeyDown={busy ? undefined : onKeyDown}
                    className="inline-flex min-h-11 items-center font-sans text-[15px] font-medium text-secondary hover:text-secondary-hover"
                  >
                    {has ? W.change : W.add}
                  </button>
                ) : (
                  <Button
                    ref={ref}
                    variant="outline"
                    size="sm"
                    className={open ? 'inset-ring-2' : ''}
                    {...p}
                    aria-disabled={busy ? 'true' : undefined}
                    onClick={busy ? undefined : onClick}
                    onKeyDown={busy ? undefined : onKeyDown}
                  >
                    <ImagePlus aria-hidden="true" className="h-4 w-4" strokeWidth={2} />
                    {has ? W.change : W.add}
                  </Button>
                )
              )}
            />
            {has && (
              <button type="button" aria-disabled={busy ? 'true' : undefined} onClick={() => { if (!busy) void remove() }} className={`inline-flex min-h-11 items-center font-sans text-[15px] font-medium text-error-strong hover:text-error ${narrow ? '' : 'px-2'}`}>
                {W.remove}
              </button>
            )}
          </div>
          {(!narrow || busy) && <span className="font-sans text-sm text-ink-secondary" aria-live="polite">{busy ? W.uploading : W.hint}</span>}
        </div>
      </div>

      {state.phase === 'failed' && state.problem && (
        <div role="alert" className="mt-3.5 flex items-center gap-2.5 rounded-xl bg-red-soft px-3.5 py-2.5">
          <CircleAlert aria-hidden="true" className="h-[18px] w-[18px] shrink-0 text-error-strong" strokeWidth={2} />
          <span className="min-w-0 flex-1 font-sans text-sm text-error-strong">{state.problem === 'unreadable' ? W.unreadable : W.notUploaded}</span>
          {controller.canRetry && (
            <button type="button" onClick={() => { void retry() }} className="inline-flex min-h-11 shrink-0 items-center font-sans text-[14.5px] font-medium text-error-strong underline underline-offset-[3px]">
              {W.retry}
            </button>
          )}
        </div>
      )}

      <input ref={uploadInput} type="file" accept="image/*" className="hidden" data-testid="photo-upload-input" onChange={(e) => { void onFile(e.target.files?.[0]) }} />
      <input ref={cameraInput} type="file" accept="image/*" capture="user" className="hidden" data-testid="photo-camera-input" onChange={(e) => { void onFile(e.target.files?.[0]) }} />

      <PhotoCropDialog
        photo={opened}
        onUse={onUse}
        onOther={() => { setOpened(null); choose(false) }}
        onClose={() => setOpened(null)}
      />
    </div>
  )
}

/** The photo or the initials, with the green ring that fills while it uploads (w-photo-uploading). */
function PhotoCircle({ name, url, progress, size }: { name: string; url: string | null; progress: number | null; size: number }) {
  const [broken, setBroken] = useState(false)
  useEffect(() => setBroken(false), [url])
  const s = size
  const r = s / 2 + 2
  const c = (s + 10) / 2
  const len = 2 * Math.PI * r
  return (
    <div className="relative shrink-0" style={{ width: s, height: s }}>
      <div style={{ opacity: progress !== null ? 0.75 : 1 }}>
        {url && !broken ? (
          <img src={url} alt="" width={s} height={s} onError={() => setBroken(true)} className="rounded-full object-cover" style={{ width: s, height: s }} data-testid="photo-image" />
        ) : (
          <span aria-hidden="true" data-testid="photo-initials" className="inline-flex items-center justify-center rounded-full bg-green-soft font-serif font-normal text-green-d" style={{ width: s, height: s, fontSize: Math.round(s * 0.39) }}>
            {initialsOf(name)}
          </span>
        )}
      </div>
      {progress !== null && (
        <svg width={s + 10} height={s + 10} className="absolute -left-[5px] -top-[5px]" role="progressbar" aria-label={W.uploading} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress * 100)}>
          <circle cx={c} cy={c} r={r} fill="none" stroke="var(--color-surface-strong)" strokeWidth={4} />
          <circle
            cx={c} cy={c} r={r} fill="none" stroke="var(--color-secondary)" strokeWidth={4} strokeLinecap="round"
            strokeDasharray={len.toFixed(1)} strokeDashoffset={(len * (1 - progress)).toFixed(1)}
            transform={`rotate(-90 ${c} ${c})`}
            style={{ transition: 'stroke-dashoffset 200ms linear' }}
          />
        </svg>
      )}
    </div>
  )
}
