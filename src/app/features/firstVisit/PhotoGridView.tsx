// GAP-01 (concept A24, w-x-photogrid): «Ver las 12 fotos» opens every photo
// as a grid first, on cream: Cerrar on the left, «Casa en Los Ejidos · 12
// fotos» in the middle, the page's Compartir and Guardar on the right. The
// first photo is the large one; pointing at a photo rings it green with «Ver
// grande», and a click opens it one by one (GalleryModal, A11) over the grid.
import { useEffect, type ReactNode } from 'react'
import { Maximize2, X } from 'lucide-react'
import { useFocusTrap } from '@/hooks/useFocusTrap'

interface PhotoGridViewProps {
  images: string[]
  /** «Casa en Los Ejidos» — the page's own title. */
  title: string
  onOpen: (index: number) => void
  onClose: () => void
  /** The page's Compartir and Guardar. */
  actions?: ReactNode
  /** True while one photo is open over the grid: Escape is that view's. */
  paused?: boolean
}

export default function PhotoGridView({ images, title, onOpen, onClose, actions, paused = false }: PhotoGridViewProps) {
  const containerRef = useFocusTrap<HTMLDivElement>(true)

  useEffect(() => {
    if (paused) return
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', handler)
    return () => document.removeEventListener('keydown', handler)
  }, [onClose, paused])

  // The page behind stays still. The one-photo view frees the page when it
  // closes, so the grid takes it back each time it is on top again.
  useEffect(() => {
    if (paused) return
    document.body.style.overflow = 'hidden'
  }, [paused])
  useEffect(() => () => {
    document.body.style.overflow = ''
  }, [])

  const count = images.length === 1 ? '1 foto' : `${images.length} fotos`

  return (
    <div
      ref={containerRef}
      role="dialog"
      aria-modal="true"
      aria-label="Fotos"
      tabIndex={-1}
      className="fixed inset-0 z-50 flex flex-col bg-cream outline-none"
    >
      <div className="grid h-16 flex-none grid-cols-[1fr_auto_1fr] items-center gap-3 border-b border-border bg-white px-3 sm:h-[72px] sm:px-10">
        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar"
          className="inline-flex min-h-11 min-w-11 items-center justify-center gap-2.5 justify-self-start rounded-full px-2 font-sans text-base font-medium text-ink hover:bg-cream focus:outline-none focus-visible:ring-2 focus-visible:ring-secondary"
        >
          <X aria-hidden="true" className="h-6 w-6" />
          <span aria-hidden="true" className="hidden sm:inline">Cerrar</span>
        </button>
        <p className="min-w-0 truncate text-center font-sans text-base font-medium text-ink">
          <span className="hidden md:inline">{title} · </span>{count}
        </p>
        <div className="flex items-center gap-2 justify-self-end sm:gap-4">{actions}</div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-3 pt-6 pb-10 sm:px-6">
        <ul className="mx-auto grid w-full max-w-[960px] list-none auto-rows-[150px] grid-cols-2 gap-2 p-0 sm:auto-rows-[220px]">
          {images.map((url, i) => (
            <li key={i} className={i === 0 ? 'col-span-2 row-span-2' : ''}>
              <button
                type="button"
                aria-label={`Ver la foto ${i + 1} en grande`}
                onClick={() => onOpen(i)}
                className="group relative block h-full w-full cursor-pointer overflow-hidden rounded-[14px] border-0 bg-surface-muted p-0 focus:outline-none"
              >
                <img src={url} alt={`Foto ${i + 1}`} loading={i < 5 ? 'eager' : 'lazy'} decoding="async" className="h-full w-full object-cover" />
                <span aria-hidden="true" className="pointer-events-none absolute inset-0 rounded-[14px] opacity-0 shadow-[inset_0_0_0_3px_var(--color-secondary)] transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100" />
                <span aria-hidden="true" className="pointer-events-none absolute right-3 bottom-3 inline-flex h-[34px] items-center gap-1.5 rounded-full bg-white px-3.5 font-sans text-sm font-medium text-ink opacity-0 shadow-card transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
                  <Maximize2 className="h-[15px] w-[15px]" /> Ver grande
                </span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}
