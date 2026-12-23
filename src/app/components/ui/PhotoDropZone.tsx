import { useEffect, useRef, useState, type DragEvent } from 'react'
import { Camera, ImagePlus } from 'lucide-react'
import { photoIntakeNotice, sortChosenPhotos } from '@/app/features/listings/components/photos/photoIntake'
import { FOCUS_RING } from './states'

/** Up to 50 photos per listing (board b-w-dropzone). */
export const PHOTO_MAX = 50

/** What to say after a drop or a choice, or null when every photo went in — live Publicar's words. */
export function photoDropNotice(p: { chosen: number; unusable: number; room: number; max: number }): string | null {
  return photoIntakeNotice(p)
}

/** What the last choice or drop said, and the photo count it is true for. */
export interface PhotoNotice { text: string; refused: boolean; forCount: number }

/**
 * The notice, kept by the screen that owns the photo list so it stays when
 * the list reaches the maximum and the drop zone is gone (PHOTOS-50). It is
 * dropped for good as soon as the photo count differs from the one it was
 * written for.
 */
export function usePhotoNotice(count: number) {
  const [notice, setNotice] = useState<PhotoNotice | null>(null)
  useEffect(() => {
    setNotice((n) => (n && n.forCount !== count ? null : n))
  }, [count])
  return { notice: notice && notice.forCount === count ? notice : null, setNotice }
}

export function PhotoNoticeLine({ notice }: { notice: PhotoNotice | null }) {
  return (
    <p role="status" className={`mt-3 text-[15px] leading-5 ${notice?.refused ? 'text-error-strong' : 'text-ink-secondary'} ${notice ? '' : 'sr-only'}`}>
      {notice?.text ?? ''}
    </p>
  )
}

/**
 * PHOTOS-50: at the maximum the drop zone is gone, and with it the page-wide
 * drop listeners, so a file dropped on the page made the browser open it. The
 * screen calls this: while full, a dropped file is caught and the full notice
 * shown instead.
 */
export function useFullPhotoDropGuard(count: number, max: number, setNotice: (n: PhotoNotice | null) => void) {
  useEffect(() => {
    if (count < max) return
    const over = (e: globalThis.DragEvent) => { if (hasFiles(e)) e.preventDefault() }
    const drop = (e: globalThis.DragEvent) => {
      if (!hasFiles(e)) return
      e.preventDefault()
      setNotice({ text: photoDropNotice({ chosen: 1, unusable: 0, room: 0, max }) ?? '', refused: false, forCount: count })
    }
    window.addEventListener('dragover', over)
    window.addEventListener('drop', drop)
    return () => {
      window.removeEventListener('dragover', over)
      window.removeEventListener('drop', drop)
    }
  }, [count, max, setNotice])
}

type ZoneState = 'idle' | 'hover' | 'dragging' | 'wrong'

interface PhotoDropZoneProps {
  /** Photos already in the listing. */
  count: number
  max?: number
  /** The photos to add: usable in this browser, never more than the room left. */
  onFiles: (files: File[]) => void
  /** /components page only: draw a state. */
  demo?: Exclude<ZoneState, 'idle'>
  className?: string
  /**
   * PUB-08: the small "Agregar" cell at the end of Publicar's photo grid
   * (concept w-pub1); fills its cell. Drag-anywhere still works.
   */
  compact?: boolean
  /** The icon in the compact cell (the phone's camera, m-w-pub1). */
  icon?: 'image' | 'camera'
  /** VAR-06: the compact cell with a solid edge, as the phone's drawing has it (m-w-pub1). */
  solid?: boolean
  /** FIX-Q-w-pub: a small line under the label of the big empty zone («Mínimo 3 fotos», m-w-pub1-empty). */
  hint?: string
  /**
   * The screen shows the notice itself (PhotoNoticeLine), so it outlives this
   * zone at the maximum; the zone then draws no notice line of its own.
   */
  onNotice?: (notice: PhotoNotice | null) => void
}

const hasFiles = (e: { dataTransfer?: DataTransfer | null }) =>
  !!e.dataTransfer && Array.from(e.dataTransfer.types ?? []).includes('Files')

const DEMO_WRONG = photoDropNotice({ chosen: 2, unusable: 1, room: PHOTO_MAX, max: PHOTO_MAX })

/**
 * Adding photos in Publicar (UI-03b, board b-w-dropzone): drag them in or
 * choose them. Dragging files anywhere on the page highlights the zone, and a
 * drop anywhere adds them. Which photos are usable (HEIC only where this
 * browser opens it) and the words for the rest are live Publicar's
 * (photoIntake.ts); the message clears once the photo count changes again.
 * At the maximum the
 * zone becomes a quiet box — a dropped file is still caught, so the browser
 * never opens it in place of the page. Keyboard: the zone is a button
 * (Enter/Space opens the file chooser).
 */
export default function PhotoDropZone({ count, max = PHOTO_MAX, onFiles, demo, className = '', compact = false, icon = 'image', solid = false, hint, onNotice }: PhotoDropZoneProps) {
  const input = useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = useState(false)
  const [notice, setNotice] = useState<{ text: string; refused: boolean } | null>(null)
  const depth = useRef(0)
  // The count the message was written for (with the photos it just added);
  // any other count later means it no longer applies.
  const noticeFor = useRef<number | null>(null)
  useEffect(() => {
    if (noticeFor.current !== null && count !== noticeFor.current) {
      noticeFor.current = null
      setNotice(null)
    }
  }, [count])
  const room = max - count
  const full = room <= 0

  const take = async (list: FileList | File[] | null | undefined) => {
    const files = Array.from(list ?? [])
    if (!files.length || room <= 0) return
    const { usable, unusable } = await sortChosenPhotos(files)
    const text = photoDropNotice({ chosen: files.length, unusable, room, max })
    const accepted = usable.slice(0, room)
    noticeFor.current = text ? count + accepted.length : null
    setNotice(text ? { text, refused: unusable > 0 } : null)
    onNotice?.(text ? { text, refused: unusable > 0, forCount: count + accepted.length } : null)
    if (accepted.length) onFiles(accepted)
  }
  const takeRef = useRef(take)
  takeRef.current = take

  // Files dragged anywhere on the page light the zone; a drop anywhere adds
  // them. Always listening — when full too — so a dropped photo never makes
  // the browser leave the page to show it.
  useEffect(() => {
    const enter = (e: globalThis.DragEvent) => {
      if (!hasFiles(e)) return
      depth.current += 1
      setDragging(true)
    }
    const leave = (e: globalThis.DragEvent) => {
      if (!hasFiles(e)) return
      depth.current = Math.max(0, depth.current - 1)
      if (depth.current === 0) setDragging(false)
    }
    const over = (e: globalThis.DragEvent) => { if (hasFiles(e)) e.preventDefault() }
    const dropAnywhere = (e: globalThis.DragEvent) => {
      if (!hasFiles(e)) return
      e.preventDefault()
      depth.current = 0
      setDragging(false)
      void takeRef.current(e.dataTransfer?.files)
    }
    window.addEventListener('dragenter', enter)
    window.addEventListener('dragleave', leave)
    window.addEventListener('dragover', over)
    window.addEventListener('drop', dropAnywhere)
    return () => {
      window.removeEventListener('dragenter', enter)
      window.removeEventListener('dragleave', leave)
      window.removeEventListener('dragover', over)
      window.removeEventListener('drop', dropAnywhere)
    }
  }, [])

  if (full) {
    return (
      <div
        data-testid="photo-drop-zone"
        data-state="full"
        className={`flex min-h-20 w-full flex-col items-center justify-center gap-0.5 rounded-[16px] bg-surface-muted px-4 py-3 text-center ${compact ? 'h-full' : ''} ${className}`}
      >
        <span className="font-sans text-base font-medium text-ink-tertiary">Máximo {max} fotos</span>
        <span className="text-[15px] leading-5 text-ink-secondary">Quita una para agregar otra.</span>
      </div>
    )
  }

  const shown = demo === 'wrong' ? { text: DEMO_WRONG ?? '', refused: true } : demo ? null : notice
  const state: ZoneState = demo ?? (dragging ? 'dragging' : notice?.refused ? 'wrong' : 'idle')
  const look =
    state === 'dragging'
      ? 'bg-green-soft border-2 border-solid border-secondary scale-[1.02]'
      : state === 'hover'
        ? 'bg-green-soft border-2 border-dashed border-secondary'
        : state === 'wrong'
          ? 'bg-white border-2 border-dashed border-error hover:bg-green-soft hover:border-secondary'
          : `bg-white border-2 ${solid ? 'border-solid' : 'border-dashed'} border-separator hover:bg-green-soft hover:border-secondary`
  const tone = state === 'wrong' ? 'text-error-strong' : state === 'dragging' ? 'text-green-d' : 'text-secondary'
  const label = state === 'dragging' ? 'Suelta para agregar' : compact ? 'Agregar' : 'Arrastra fotos o elígelas'
  const Icon = icon === 'camera' ? Camera : ImagePlus

  return (
    <div className={`flex w-full flex-col gap-2 ${compact ? 'h-full' : ''} ${className}`}>
      <button
        type="button"
        data-testid="photo-drop-zone"
        data-state={state}
        data-look={solid ? 'solid' : undefined}
        aria-label="Arrastra fotos o elígelas"
        onClick={() => input.current?.click()}
        onDragOver={(e: DragEvent) => { if (hasFiles(e)) e.preventDefault() }}
        onDrop={(e: DragEvent) => {
          e.preventDefault()
          e.stopPropagation()
          depth.current = 0
          setDragging(false)
          void take(e.dataTransfer.files)
        }}
        className={`flex ${compact ? 'min-h-0 flex-1 rounded-[14px]' : 'h-[150px] rounded-[16px]'} w-full cursor-pointer flex-col items-center justify-center gap-1.5 px-3.5 text-center transition-[transform,background-color,border-color] duration-150 motion-reduce:transition-none ${look} ${FOCUS_RING}`}
      >
        <Icon aria-hidden="true" className={`h-7 w-7 ${tone}`} strokeWidth={1.9} />
        <span className={`font-sans text-base font-medium text-balance ${tone}`}>{label}</span>
        {hint && !compact && <span className="text-[13px] leading-4 text-ink-tertiary">{hint}</span>}
      </button>
      {/* Read out, and shown under the zone: what happened to the photos not added. */}
      {!onNotice && <p role="status" className={`text-[15px] leading-5 ${shown?.refused ? 'text-error-strong' : 'text-ink-secondary'} ${shown ? '' : 'sr-only'}`}>
        {shown?.text ?? ''}
      </p>}
      <input
        ref={input}
        type="file"
        multiple
        accept="image/*"
        tabIndex={-1}
        aria-hidden="true"
        className="hidden"
        onChange={(e) => { void take(e.target.files); e.target.value = '' }}
      />
    </div>
  )
}
