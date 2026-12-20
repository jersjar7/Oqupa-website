// VAR-03 — the listing at phone width, the page a WhatsApp link opens
// (concept m-w-listing, -loading, -listing-2, -gallery-ios, -share, -sold,
// -notfound). One server switch, `phoneListing`, off until it is turned on;
// off, the listing page is exactly as DISC-04 and VAR-01 built it. The phone /
// computer split is CSS (md:) plus usePhoneWidth, so a computer never changes.
import { useCapabilitySwitch } from '@/lib/capabilitySwitches'
import { usePhoneWidth } from '@/app/components/shell/phoneShell'

export const PHONE_LISTING_SWITCH = 'phoneListing'

/** The header's right-hand slot on a listing: the page puts share and heart in it. */
export const LISTING_HEADER_SLOT = 'phone-listing-header-slot'

/** The drawn words, in one place. */
export const PHONE_LISTING_WORDS = {
  contact: 'Contactar',
  share: 'Compartir',
  readMore: 'Leer más',
  readLess: 'Leer menos',
  location: 'Ubicación',
  exactAfter: 'La dirección exacta, al contactar',
  copied: 'Enlace copiado',
  copyFailed: 'No pudimos copiar. Selecciona el enlace y cópialo.',
} as const

/** The switch is on and the screen is a phone's. */
export function usePhoneListing(): boolean {
  const on = useCapabilitySwitch(PHONE_LISTING_SWITCH)
  const phone = usePhoneWidth()
  return on && phone
}

// ---- Compartir (m-w-share) ------------------------------------------------

export type ShareChoiceId = 'whatsapp' | 'sms' | 'copy' | 'more'
export interface ShareChoice { id: ShareChoiceId; label: string }

/** WhatsApp first (how Piura shares), Mensaje on phones only, Copiar enlace, Más through Web Share where it exists. */
export function shareChoices({ phone, webShare }: { phone: boolean; webShare: boolean }): ShareChoice[] {
  const out: ShareChoice[] = [{ id: 'whatsapp', label: 'WhatsApp' }]
  if (phone) out.push({ id: 'sms', label: 'Mensaje' })
  out.push({ id: 'copy', label: 'Copiar enlace' })
  if (webShare) out.push({ id: 'more', label: 'Más' })
  return out
}

/** An sms: link with the text already written (works on iPhone and Android). */
export function smsShareUrl(text: string): string {
  return `sms:?&body=${encodeURIComponent(text)}`
}

// ---- Ubicación: the area circle, never the point -------------------------

const GRID = 0.002 // about 220 m

/** The area's centre: the point snapped to a grid, so the circle's middle is never the home itself. */
export function areaCenter(lat: number, lng: number): { lat: number; lng: number } {
  const snap = (v: number) => Number((Math.floor(v / GRID) * GRID + GRID / 2).toFixed(5))
  return { lat: snap(lat), lng: snap(lng) }
}

/** A still picture of the area (no panning, so nothing finer than the circle can be read). */
export function areaMapUrl(lat: number, lng: number, token: string, width = 640, height = 300): string | null {
  if (!token) return null
  const c = areaCenter(lat, lng)
  return `https://api.mapbox.com/styles/v1/mapbox/streets-v12/static/${c.lng},${c.lat},15,0/${width}x${height}@2x?access_token=${encodeURIComponent(token)}`
}

// ---- First paint: what the server's HTML already said ---------------------

export interface FirstPaint { title: string; price: string }
interface Captured extends FirstPaint { listingId: string }
let captured: Captured | null = null

/** Called once, before React draws: reads the title and price the server put in the page. */
export function captureFirstPaint(): void {
  captured = null
  try {
    const el = document.querySelector('[data-first-paint="listing"]')
    const listingId = el?.getAttribute('data-listing-id')
    const title = el?.getAttribute('data-title')
    if (el && listingId && title) captured = { listingId, title, price: el.getAttribute('data-price') ?? '' }
  } catch {
    captured = null
  }
}

/** The server's title and price for this listing, while the page fills. */
export function firstPaintFor(listingId: string | undefined): FirstPaint | null {
  if (!captured || !listingId || captured.listingId !== listingId) return null
  return { title: captured.title, price: captured.price }
}

/** «240 m²» → { value: '240', unit: 'm²' } for the stacked facts card; null when the label has no leading number («Baño privado»). */
export function factParts(label: string): { value: string; unit: string } | null {
  const m = /^(\d[\d.,]*)\s+(.+)$/.exec(label.trim())
  return m ? { value: m[1]!, unit: m[2]! } : null
}

// ---- The grey page of a sold or rented link (m-w-sold) --------------------

const MASCULINE_TYPES = new Set(['departamento', 'terreno', 'local', 'hospedaje', 'habitacion'])

/** The badge on the grey photo, agreeing with the home: «Vendida» a casa, «Vendido» a terreno. */
export function closedBadgeWord(status: string, propertyType: string): string | null {
  const m = MASCULINE_TYPES.has(propertyType)
  if (status === 'sold') return m ? 'Vendido' : 'Vendida'
  if (status === 'rented') return m ? 'Alquilado' : 'Alquilada'
  return null
}
