import { useEffect, useRef, useState, type DragEvent } from 'react'
import { ImagePlus } from 'lucide-react'
import { FOCUS_RING } from './states'

/** Up to 20 photos per listing (board b-w-dropzone). */
export const PHOTO_MAX = 20

const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/heic', 'image/heif']
const PHOTO_NAME = /\.(jpe?g|png|heic|heif)$/i
export const PHOTO_ACCEPT = [...PHOTO_TYPES, '.jpg', '.jpeg', '.png', '.heic', '.heif'].join(',')

/** JPG, PNG or HEIC, by type — or by name, since Safari often gives HEIC no type. */
export function isPhotoFile(f: File): boolean {
  return f.type ? PHOTO_TYPES.includes(f.type.toLowerCase()) : PHOTO_NAME.test(f.name)
}

/** Which files are photos, cut to the room left. */
export function splitPhotoFiles(files: File[], room: number) {
  const photos = files.filter(isPhotoFile)
  const rejected = files.filter((f) => !isPhotoFile(f))
  const take = Math.max(0, room)
  return { accepted: photos.slice(0, take), rejected, overLimit: Math.max(0, photos.length - take) }
}

type ZoneState = 'idle' | 'hover' | 'dragging' | 'wrong'

interface PhotoDropZoneProps {
  /** Photos already in the listing. */
  count: number
  max?: number
  /** The photos to add (never more than the room left, never a wrong file). */
  onFiles: (files: File[]) => void
  /** /components page only: draw a state. */
  demo?: Exclude<ZoneState, 'idle'>
  className?: string
}

const hasFiles = (e: { dataTransfer?: DataTransfer | null }) =>
  !!e.dataTransfer && Array.from(e.dataTransfer.types ?? []).includes('Files')

const WRONG = 'Solo fotos JPG, PNG o HEIC'

/**
 * Adding photos in Publicar (UI-03b, board b-w-dropzone): drag them in or
 * choose them. Dragging files anywhere on the page highlights the zone, and a
 * drop anywhere adds them. A wrong file is refused with the reason; the photos
 * dropped with it are still added. At the maximum the zone becomes a quiet
 * box saying how to make room. Keyboard: the zone is a button (Enter/Space
 * opens the file chooser).
 */
export default function PhotoDropZone({ count, max = PHOTO_MAX, onFiles, demo, className = '' }: PhotoDropZoneProps) {
  const input = useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = useState(false)
  const [wrong, setWrong] = useState(false)
  const depth = useRef(0)
  const room = max - count
  const full = room <= 0

  const take = (list: FileList | File[] | null | undefined) => {
    const files = Array.from(list ?? [])
    if (!files.length) return
    const { accepted, rejected } = splitPhotoFiles(files, room)
    setWrong(rejected.length > 0)
    if (accepted.length) onFiles(accepted)
  }
  const takeRef = useRef(take)
  takeRef.current = take

  // Files dragged anywhere on the page light the zone; a drop anywhere adds them.
  useEffect(() => {
    if (full) return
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
      e.preventDefault() // never let the browser open the photo instead
      depth.current = 0
      setDragging(false)
      takeRef.current(e.dataTransfer?.files)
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
  }, [full])

  if (full) {
    return (
      <div
        data-testid="photo-drop-zone"
        data-state="full"
        className={`flex min-h-20 w-full flex-col items-center justify-center gap-0.5 rounded-[16px] bg-surface-muted px-4 py-3 text-center ${className}`}
      >
        <span className="font-sans text-base font-medium text-ink-tertiary">Máximo {max} fotos</span>
        <span className="text-[15px] leading-5 text-ink-secondary">Quita una para agregar otra.</span>
      </div>
    )
  }

  const state: ZoneState = demo ?? (dragging ? 'dragging' : wrong ? 'wrong' : 'idle')
  const look =
    state === 'dragging'
      ? 'bg-green-soft border-2 border-solid border-secondary scale-[1.02]'
      : state === 'hover'
        ? 'bg-green-soft border-2 border-dashed border-secondary'
        : state === 'wrong'
          ? 'bg-white border-2 border-dashed border-error hover:bg-green-soft hover:border-secondary'
          : 'bg-white border-2 border-dashed border-separator hover:bg-green-soft hover:border-secondary'
  const tone = state === 'wrong' ? 'text-error-strong' : state === 'dragging' ? 'text-green-d' : 'text-secondary'
  const label = state === 'dragging' ? 'Suelta para agregar' : state === 'wrong' ? WRONG : 'Arrastra fotos o elígelas'

  return (
    <div className={`w-full ${className}`}>
      <button
        type="button"
        data-testid="photo-drop-zone"
        data-state={state}
        aria-label={state === 'wrong' ? `Arrastra fotos o elígelas. ${WRONG}` : 'Arrastra fotos o elígelas'}
        onClick={() => input.current?.click()}
        onDragOver={(e: DragEvent) => { if (hasFiles(e)) e.preventDefault() }}
        onDrop={(e: DragEvent) => {
          e.preventDefault()
          e.stopPropagation()
          depth.current = 0
          setDragging(false)
          take(e.dataTransfer.files)
        }}
        className={`flex h-[150px] w-full cursor-pointer flex-col items-center justify-center gap-1.5 rounded-[16px] px-3.5 text-center transition-[transform,background-color,border-color] duration-150 motion-reduce:transition-none ${look} ${FOCUS_RING}`}
      >
        <ImagePlus aria-hidden="true" className={`h-7 w-7 ${tone}`} strokeWidth={1.9} />
        <span className={`font-sans text-base font-medium text-balance ${tone}`}>{label}</span>
      </button>
      <span role="status" className="sr-only">{state === 'wrong' ? WRONG : ''}</span>
      <input
        ref={input}
        type="file"
        multiple
        accept={PHOTO_ACCEPT}
        tabIndex={-1}
        aria-hidden="true"
        className="hidden"
        onChange={(e) => { take(e.target.files); e.target.value = '' }}
      />
    </div>
  )
}
