import { useEffect, useRef, type ReactNode } from 'react'
import { DndContext, MouseSensor, TouchSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core'
import { SortableContext, arrayMove, rectSortingStrategy, useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import PhotoTile, { type PhotoStatus } from './PhotoTile'

// Screen readers hear Spanish while a photo is dragged with the mouse
// (the keyboard uses ← →, so there are no pick-up instructions).
const A11Y = {
  screenReaderInstructions: { draggable: 'Usa las flechas izquierda y derecha para mover la foto.' },
  announcements: {
    onDragStart: () => 'Moviendo la foto.',
    onDragOver: () => undefined,
    onDragEnd: ({ over }: { over: unknown }) => (over ? 'Foto movida.' : 'La foto quedó en su lugar.'),
    onDragCancel: () => 'La foto quedó en su lugar.',
  },
}

/**
 * Mouse: a 6 px move starts a drag. Finger: press and hold 200 ms (a swipe
 * before that still scrolls the page; 5 px of wobble is forgiven) — a pointer
 * sensor with only a distance would fight the page scroll on a phone.
 */
export const MOUSE_DRAG = { distance: 6 }
export const TOUCH_DRAG = { delay: 200, tolerance: 5 }

export interface GridPhoto {
  id: string
  src: string
  status: PhotoStatus
  progress?: number
}

interface PhotoGridProps {
  photos: GridPhoto[]
  /** The new order (the first photo is the cover). */
  onChange: (photos: GridPhoto[]) => void
  /** A photo was removed with × — offer Deshacer with its old place. */
  onRemoved?: (photo: GridPhoto, index: number) => void
  onRetry?: (id: string) => void
  className?: string
  /**
   * `cover` (PUB-08, concept w-pub1 / m-w-pub1): three columns, the cover
   * two columns wide and two rows tall, the rest small. `strip` (PUB-04b,
   * w-x-edit): small photos in rows, for Editar's Fotos card.
   */
  layout?: 'even' | 'cover' | 'strip'
  /** One more cell after the photos (Publicar's "Agregar"). */
  trailing?: ReactNode
}

function SortablePhoto({ photo, index, total, onCover, onMove, onRemove, onRetry, focusRef, aspect }: {
  photo: GridPhoto; index: number; total: number; aspect?: string
  onCover: () => void; onMove: (d: -1 | 1) => void; onRemove: () => void; onRetry: () => void
  focusRef: (el: HTMLButtonElement | null) => void
}) {
  const { setNodeRef, attributes, listeners, transform, transition, isDragging } = useSortable({ id: photo.id })
  // Pointer drag only: the keyboard has its own ← → (no "pick up" mode to learn).
  const { role: _role, tabIndex: _tab, 'aria-roledescription': _rd, 'aria-describedby': _db, ...dragAttrs } = attributes
  void _role; void _tab; void _rd; void _db
  return (
    <div ref={setNodeRef} style={{ transform: CSS.Transform.toString(transform), transition: transition ?? 'transform 200ms ease' }} className={`select-none [-webkit-touch-callout:none] ${isDragging ? 'relative z-10 cursor-grabbing' : ''} ${aspect === 'h-full' ? 'h-full' : ''}`}>
      <PhotoTile
        ref={focusRef}
        src={photo.src}
        index={index}
        total={total}
        status={photo.status}
        progress={photo.progress}
        moving={isDragging}
        aspect={aspect}
        onMakeCover={onCover}
        onMove={onMove}
        onRemove={onRemove}
        onRetry={onRetry}
        dragProps={{ ...dragAttrs, ...listeners }}
      />
    </div>
  )
}

/**
 * The listing's photos in Publicar (UI-03b, board b-w-dropzone). Click a
 * photo to make it the cover (it moves first); drag to reorder (the others
 * slide aside in 200 ms); × removes it — the caller shows a toast with
 * Deshacer. Keyboard: Enter makes it the cover, ← → move it, and focus stays
 * on the photo that moved.
 */
export default function PhotoGrid({ photos, onChange, onRemoved, onRetry, className = '', layout = 'even', trailing }: PhotoGridProps) {
  const cover = layout === 'cover'
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: MOUSE_DRAG }),
    useSensor(TouchSensor, { activationConstraint: TOUCH_DRAG }),
  )
  const buttons = useRef(new Map<string, HTMLButtonElement>())
  const refocus = useRef<string | null>(null)

  useEffect(() => {
    if (!refocus.current) return
    buttons.current.get(refocus.current)?.focus()
    refocus.current = null
  })

  const move = (from: number, to: number) => {
    const photo = photos[from]
    if (!photo || to < 0 || to >= photos.length || from === to) return
    refocus.current = photo.id
    onChange(arrayMove(photos, from, to))
  }

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return
    const from = photos.findIndex((p) => p.id === active.id)
    const to = photos.findIndex((p) => p.id === over.id)
    if (from >= 0 && to >= 0) onChange(arrayMove(photos, from, to))
  }

  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd} accessibility={A11Y}>
      <SortableContext items={photos.map((p) => p.id)} strategy={rectSortingStrategy}>
        <ul
          aria-label="Fotos"
          className={`grid ${cover ? 'grid-cols-3 auto-rows-[96px] gap-2 sm:auto-rows-[124px] sm:gap-2.5' : layout === 'strip' ? 'grid-cols-3 gap-2 sm:grid-cols-[repeat(auto-fill,minmax(132px,1fr))] sm:gap-2.5' : 'grid-cols-2 gap-2.5 sm:grid-cols-[repeat(auto-fill,minmax(160px,1fr))]'} ${className}`}
        >
          {photos.map((p, i) => (
            <li key={p.id} className={cover && i === 0 ? 'col-span-2 row-span-2' : undefined}>
              <SortablePhoto
                photo={p}
                index={i}
                total={photos.length}
                focusRef={(el) => { if (el) buttons.current.set(p.id, el); else buttons.current.delete(p.id) }}
                onCover={() => move(i, 0)}
                onMove={(d) => move(i, i + d)}
                onRemove={() => {
                  onChange(photos.filter((x) => x.id !== p.id))
                  onRemoved?.(p, i)
                }}
                onRetry={() => onRetry?.(p.id)}
                aspect={cover ? 'h-full' : undefined}
              />
            </li>
          ))}
          {trailing != null && <li className={layout === 'strip' ? 'aspect-[9/7] [&>*]:h-full' : undefined}>{trailing}</li>}
        </ul>
      </SortableContext>
    </DndContext>
  )
}
