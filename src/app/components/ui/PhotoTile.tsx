import { forwardRef, type CSSProperties, type HTMLAttributes, type KeyboardEvent } from 'react'
import { RotateCw, X } from 'lucide-react'
import { FOCUS_RING } from './states'

export type PhotoStatus = 'ready' | 'uploading' | 'failed'

interface PhotoTileProps {
  src: string
  /** Place in the listing, 0-based; the first photo is the cover. */
  index: number
  total: number
  status: PhotoStatus
  /** 0–1 while uploading. */
  progress?: number
  onMakeCover?: () => void
  /** -1 left, +1 right (← →). */
  onMove?: (delta: -1 | 1) => void
  onRemove?: () => void
  onRetry?: () => void
  /** /components page only. */
  demo?: 'hover' | 'moving'
  /** Drawn while it is being dragged. */
  moving?: boolean
  /** Tailwind aspect class; 9:7 like the board's photos. */
  aspect?: string
  className?: string
  style?: CSSProperties
  /** Drag handle props from the grid (pointer only). */
  dragProps?: HTMLAttributes<HTMLElement>
}

/** The upload ring: a white arc over a dark disc (board RING). */
function Ring({ p, size = 52 }: { p: number; size?: number }) {
  const r = 18
  const L = 2 * Math.PI * r
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 44 44">
      <circle cx="22" cy="22" r={r} className="fill-ink/45 stroke-white/35" strokeWidth="4" />
      <circle
        cx="22" cy="22" r={r} fill="none" className="stroke-white" strokeWidth="4" strokeLinecap="round"
        strokeDasharray={`${L * p} ${L}`} transform="rotate(-90 22 22)"
      />
    </svg>
  )
}

/**
 * One photo in Publicar (UI-03b, board b-w-dropzone). Click (or Enter) makes
 * it the cover; ← → move it; × removes it. Uploading shows a ring; a failed
 * photo stays in place in red with Reintentar — never silently dropped.
 */
const PhotoTile = forwardRef<HTMLButtonElement, PhotoTileProps>(function PhotoTile(
  { src, index, total, status, progress = 0, onMakeCover, onMove, onRemove, onRetry, demo, moving, aspect = 'aspect-[9/7]', className = '', style, dragProps },
  ref,
) {
  const n = index + 1
  const cover = index === 0
  const isMoving = moving || demo === 'moving'
  const removeButton = (
    <button
      type="button"
      aria-label={`Quitar foto ${n}`}
      onClick={onRemove}
      className={`absolute right-1.5 top-1.5 z-10 inline-flex size-[34px] cursor-pointer items-center justify-center rounded-full bg-white text-ink shadow-card before:absolute before:-inset-[5px] before:content-[''] ${FOCUS_RING}`}
    >
      <X aria-hidden="true" className="h-[17px] w-[17px]" strokeWidth={2.2} />
    </button>
  )
  const onKey = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === 'ArrowLeft') { e.preventDefault(); onMove?.(-1) }
    else if (e.key === 'ArrowRight') { e.preventDefault(); onMove?.(1) }
  }

  return (
    <div
      data-moving={isMoving ? '' : undefined}
      data-demo={demo === 'hover' ? 'hover' : undefined}
      style={style}
      className={`group/photo relative ${aspect} w-full overflow-hidden rounded-[14px] bg-surface-strong ${
        isMoving ? '-rotate-3 scale-105 shadow-float' : ''
      } ${className}`}
    >
      <img src={src} alt="" draggable={false} className="absolute inset-0 h-full w-full object-cover" />

      {status === 'ready' && (
        <>
          <button
            ref={ref}
            type="button"
            aria-label={`Foto ${n} de ${total}${cover ? ', portada' : '. Hacer portada'}`}
            onClick={() => { if (!cover) onMakeCover?.() }}
            onKeyDown={onKey}
            {...dragProps}
            className={`absolute inset-0 flex ${dragProps ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'} items-center justify-center rounded-[14px] ${FOCUS_RING}`}
          >
            {!cover && (
              <span className="pointer-events-none absolute inset-0 hidden items-center justify-center bg-ink/35 group-hover/photo:flex group-data-[demo=hover]/photo:flex group-focus-within/photo:flex">
                <span className="inline-flex h-6 items-center rounded-full bg-white/95 px-[9px] font-sans text-sm font-bold uppercase leading-none tracking-[0.6px] text-ink">
                  Hacer portada
                </span>
              </span>
            )}
          </button>
          {cover && (
            <span className="pointer-events-none absolute left-2 top-2 inline-flex h-6 items-center rounded-full bg-white/95 px-[9px] font-sans text-[11.5px] font-bold uppercase leading-none tracking-[0.6px] text-ink">
              Portada
            </span>
          )}
          {!isMoving && onRemove && removeButton}
        </>
      )}

      {status === 'uploading' && (
        <div
          role="progressbar"
          aria-label={`Subiendo foto ${n}`}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(progress * 100)}
          className="absolute inset-0 flex items-center justify-center"
        >
          <Ring p={Math.min(1, Math.max(0, progress))} />
        </div>
      )}

      {status === 'failed' && (
        <button
          ref={ref}
          type="button"
          aria-label={`Foto ${n} no se subió. Reintentar`}
          onClick={onRetry}
          onKeyDown={onKey}
          className={`absolute inset-0 flex cursor-pointer items-center justify-center gap-1.5 rounded-[14px] bg-error/70 font-sans text-base font-medium text-white ${FOCUS_RING}`}
        >
          <RotateCw aria-hidden="true" className="h-[18px] w-[18px]" strokeWidth={2.4} />
          Reintentar
        </button>
      )}
      {/* A failed photo can be retried or, when the caller allows, removed. */}
      {status === 'failed' && !isMoving && onRemove && removeButton}
    </div>
  )
})

export default PhotoTile

/** Where a dragged photo will land: green outline on soft green. */
export function PhotoSlot({ className = '' }: { className?: string }) {
  return <div data-testid="photo-slot" aria-hidden="true" className={`aspect-[3/4] w-full rounded-[14px] bg-green-soft inset-ring-2 inset-ring-secondary ${className}`} />
}

/** A photo already used in another of the person's listings. */
export function PhotoDuplicateNotice({ src, className = '' }: { src: string; className?: string }) {
  return (
    <div className={`flex items-center gap-3.5 ${className}`}>
      <img data-testid="photo-duplicate" src={src} alt="" className="h-20 w-[120px] shrink-0 rounded-[14px] object-cover ring-3 ring-boost" />
      <span className="text-[15px] leading-5 text-ink">Esta foto ya está en otra propiedad tuya.</span>
    </div>
  )
}
