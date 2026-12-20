// Full-screen photos (DISC-04, concept board w-x-gallery / m-w-gallery-ios):
// Cerrar on the left, "3 de 12" in the middle, the page's own actions
// (Compartir, Guardar) on the right; the photo whole, never cropped; arrows,
// the keyboard's ← → and a swipe move between photos; thumbnails underneath.
import { useEffect, useRef, type ReactNode } from 'react'
import { ChevronLeft, ChevronRight, X } from 'lucide-react'
import { useGallery } from '@/hooks/useGallery'
import { useFocusTrap } from '@/hooks/useFocusTrap'

interface GalleryModalProps {
  images: string[]
  startIndex: number
  onClose: () => void
  /** Buttons for the top bar's right side, drawn white on the dark ground. */
  actions?: ReactNode
  /** VAR-03 (m-w-gallery-ios): at phone width, the page's contact button stays under the thumbnails. */
  footer?: ReactNode
}

export default function GalleryModal({ images, startIndex, onClose, actions, footer }: GalleryModalProps) {
  const { currentSlide, next, prev, goTo, trackRef, onTouchStart, onTouchEnd } =
    useGallery(images.length, startIndex)
  const containerRef = useFocusTrap<HTMLDivElement>(true)
  const thumbsRef = useRef<HTMLDivElement>(null)
  const many = images.length > 1

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
      else if (e.key === 'ArrowRight' && many) next()
      else if (e.key === 'ArrowLeft' && many) prev()
    }
    document.addEventListener('keydown', handler)
    return () => document.removeEventListener('keydown', handler)
  }, [onClose, next, prev, many])

  useEffect(() => {
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = ''
    }
  }, [])

  // Keep the current thumbnail in view as the photos move.
  useEffect(() => {
    const el = thumbsRef.current?.children[currentSlide] as HTMLElement | undefined
    el?.scrollIntoView?.({ block: 'nearest', inline: 'center' })
  }, [currentSlide])

  const arrow = 'absolute top-1/2 z-10 hidden h-14 w-14 -translate-y-1/2 items-center justify-center rounded-full bg-white/15 text-white transition-colors hover:bg-white/25 focus:outline-none focus-visible:ring-2 focus-visible:ring-white sm:flex'

  return (
    <div
      ref={containerRef}
      role="dialog"
      aria-modal="true"
      aria-label="Fotos"
      tabIndex={-1}
      className="fixed inset-0 z-50 flex flex-col bg-ink text-white outline-none"
    >
      {/* Top bar */}
      <div className="grid h-16 flex-none grid-cols-[1fr_auto_1fr] items-center gap-2 px-3 sm:h-20 sm:px-7">
        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar"
          className="inline-flex min-h-12 min-w-12 items-center justify-center gap-2 justify-self-start rounded-full px-2 max-sm:bg-white/15 font-sans text-base font-medium text-white hover:bg-white/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
        >
          <X aria-hidden="true" className="h-6 w-6" />
          <span aria-hidden="true" className="hidden sm:inline">Cerrar</span>
        </button>
        <p aria-live="polite" className="font-sans text-base font-medium">{currentSlide + 1} de {images.length}</p>
        <div className="flex items-center gap-1 justify-self-end sm:gap-3">{actions}</div>
      </div>

      {/* The photo */}
      <div className="relative min-h-0 flex-1 overflow-hidden">
        <div
          ref={trackRef}
          className="flex h-full w-full transition-transform duration-300 ease-in-out motion-reduce:transition-none"
          style={{ transform: `translateX(-${currentSlide * 100}%)` }}
          onTouchStart={onTouchStart}
          onTouchEnd={onTouchEnd}
        >
          {images.map((url, i) => (
            <div key={i} className="flex h-full w-full shrink-0 items-center justify-center px-0 sm:px-[200px] sm:py-2">
              <img
                src={url}
                alt={`Foto ${i + 1}`}
                className="max-h-full max-w-full object-contain sm:rounded-xl"
                loading={Math.abs(i - startIndex) <= 1 ? 'eager' : 'lazy'}
                decoding="async"
              />
            </div>
          ))}
        </div>
        {many && (
          <>
            <button type="button" onClick={prev} className={`${arrow} left-6 lg:left-[72px]`} aria-label="Imagen anterior">
              <ChevronLeft aria-hidden="true" className="h-7 w-7" />
            </button>
            <button type="button" onClick={next} className={`${arrow} right-6 lg:right-[72px]`} aria-label="Siguiente imagen">
              <ChevronRight aria-hidden="true" className="h-7 w-7" />
            </button>
          </>
        )}
      </div>

      {/* Thumbnails */}
      {many ? (
        <div ref={thumbsRef} className="flex flex-none justify-start gap-2 overflow-x-auto px-3 pt-4 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] sm:justify-center sm:pb-10 sm:pt-8">
          {images.map((url, i) => (
            <button
              key={i}
              type="button"
              aria-label={`Ver foto ${i + 1}`}
              aria-current={i === currentSlide ? 'true' : undefined}
              onClick={() => goTo(i)}
              className={`h-[46px] w-[60px] flex-none overflow-hidden rounded-lg transition-opacity focus:outline-none focus-visible:ring-2 focus-visible:ring-white sm:h-[68px] sm:w-24 sm:rounded-[10px] ${
                i === currentSlide ? 'opacity-100 ring-2 ring-white sm:ring-[3px]' : 'opacity-55 hover:opacity-80'
              }`}
            >
              <img src={url} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" />
            </button>
          ))}
        </div>
      ) : (
        <div className="h-8 flex-none" />
      )}
      {footer && <div className="flex-none px-4 pb-[calc(1.125rem+env(safe-area-inset-bottom,0px))] sm:hidden">{footer}</div>}
    </div>
  )
}
