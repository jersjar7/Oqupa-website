import { useEffect, useState } from 'react'
import { ImageOff } from 'lucide-react'
import { buildImageUrl } from '@/lib/imageUrl'
import { InlineSpinner } from '@/app/components/ui/states'

/**
 * VAR-01 — photos on a slow network (concept m-w-slow-ios; mobile data in
 * Piura is often slow). The text arrives first and the page works; each photo
 * shows a tiny copy, blurred, until the phone-sized one is in, and the first
 * photo says so in one short line. The page asks R2 for phone-sized photos so
 * this stays rare.
 */

/** A phone is 390–500 CSS px wide at 2–3×: 800 px covers it without the 1200 px computer copy. */
export const PHONE_PHOTO_WIDTH = 800
/** The blurred stand-in: a few hundred bytes. */
export const TINY_PHOTO_WIDTH = 48
/** How long a photo may take before we say the connection is slow. */
export const SLOW_PHOTO_MS = 1500

export const SLOW_LINE = 'Tu conexión está lenta. Cargando fotos…'

export function phonePhotoUrl(ref: string, width: number = PHONE_PHOTO_WIDTH): string {
  return buildImageUrl(ref, { width, quality: 75 })
}

export function tinyPhotoUrl(ref: string): string {
  return buildImageUrl(ref, { width: TINY_PHOTO_WIDTH, quality: 40 })
}

/** Chrome on Android says when the network is slow; Safari does not, so the timer covers it. */
function networkSaysSlow(): boolean {
  try {
    const type = (navigator as Navigator & { connection?: { effectiveType?: string; saveData?: boolean } }).connection?.effectiveType
    return type === 'slow-2g' || type === '2g' || type === '3g'
  } catch {
    return false
  }
}

interface ProgressivePhotoProps {
  /** The R2 key (or a legacy full URL) of the photo. */
  photoRef: string
  alt: string
  className?: string
  eager?: boolean
  /** The first photo carries the "slow connection" line. */
  announceSlow?: boolean
  /** Width of the copy to fetch; a card needs less than a full phone screen. */
  width?: number
  /** A stored preview (the listing's micro thumbnail or blurhash picture), used before the tiny CDN copy. */
  placeholderUrl?: string
  onError?: () => void
}

export default function ProgressivePhoto({ photoRef, alt, className = '', eager = false, announceSlow = false, width, placeholderUrl, onError }: ProgressivePhotoProps) {
  const [loaded, setLoaded] = useState(false)
  const [errored, setErrored] = useState(false)
  const [slow, setSlow] = useState(() => announceSlow && networkSaysSlow())
  const src = phonePhotoUrl(photoRef, width)
  // Stored preview first; else the tiny CDN copy (only where the CDN can resize).
  const tinyCdn = tinyPhotoUrl(photoRef)
  const tiny = placeholderUrl ?? tinyCdn

  useEffect(() => {
    if (!announceSlow || loaded) return
    const t = setTimeout(() => setSlow(true), SLOW_PHOTO_MS)
    return () => clearTimeout(t)
  }, [announceSlow, loaded])

  if (errored) {
    return (
      <div role="img" aria-label={alt} className={`${className} flex flex-col items-center justify-center gap-2 bg-surface-muted text-ink-secondary`}>
        <ImageOff className="h-6 w-6" aria-hidden="true" />
        <span className="px-2 text-center text-xs">No se pudo cargar la imagen</span>
      </div>
    )
  }

  return (
    <div className={`relative overflow-hidden bg-surface-strong ${className}`} data-photo-state={loaded ? 'loaded' : 'blurred'}>
      {!loaded && tiny && tiny !== src && (
        <img
          src={tiny}
          alt=""
          aria-hidden="true"
          className="absolute inset-0 h-full w-full scale-110 object-cover blur-[18px]"
          decoding="async"
        />
      )}
      <img
        src={src}
        alt={alt}
        loading={eager ? 'eager' : 'lazy'}
        decoding="async"
        // Blurred while its bytes arrive (a slow photo fills in top-down, softly),
        // sharp once complete.
        className={`relative h-full w-full object-cover transition-[filter,transform] duration-500 ease-out motion-reduce:transition-none ${loaded ? 'blur-0' : 'scale-110 blur-[18px]'}`}
        onLoad={() => setLoaded(true)}
        onError={() => { setErrored(true); onError?.() }}
      />
      {!loaded && slow && (
        <span
          role="status"
          className="absolute left-1/2 top-1/2 inline-flex h-8 max-w-[calc(100%-32px)] -translate-x-1/2 -translate-y-1/2 items-center gap-2 whitespace-nowrap rounded-full bg-white px-3 font-sans text-[13.5px] font-medium text-ink shadow-card"
        >
          <InlineSpinner size={14} className="text-secondary" />
          {SLOW_LINE}
        </span>
      )}
    </div>
  )
}
