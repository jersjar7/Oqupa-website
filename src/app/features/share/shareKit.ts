// IA-02 — the website side of the share kit (LST-06).
//
// getShareKit({listingId, surface: 'web'}) returns, for one listing its owner
// shares: the text and tagged link per destination, the four images and the
// ficha PDF (oqupa/functions/lib/share-kit.js). This file holds everything the
// COMPARTIR window does that is not drawing: calling it, turning a refusal
// into the server's Spanish words, putting each destination's own link into
// the message the person edited, and saving files across origins.
import { getFunctions, httpsCallable } from 'firebase/functions'

export type ImageKind = 'story' | 'estado' | 'post' | 'square'

interface TextDestination { text: string; link: string }
interface ImageDestination { text: null; link: string; image: string }

export interface ShareKit {
  listingId: string
  version: string
  cached: boolean
  renderedAt: string | null
  destinations: {
    whatsapp: TextDestination
    facebook: TextDestination
    messenger: TextDestination
    copy: TextDestination
    whatsapp_estado: ImageDestination
    instagram_story: ImageDestination
  }
  images: Record<ImageKind, { url: string; link: string }>
  ficha: { url: string; link: string }
}

/** KEEP EQUAL to MESSAGES in oqupa/functions/lib/share-kit.js: the only words a refusal may show. */
export const SHARE_KIT_MESSAGES = {
  off: 'Esto no está disponible por ahora.',
  signIn: 'Inicia sesión.',
  badRequest: 'No pudimos identificar la propiedad.',
  notFound: 'No encontramos esta propiedad.',
  notYours: 'Solo quien publicó la propiedad puede compartirla desde aquí.',
  notActive: 'Solo puedes compartir una propiedad disponible.',
  noPrice: 'Agrega el precio para compartir esta propiedad.',
  failed: 'No pudimos preparar las imágenes. Inténtalo de nuevo.',
  tooSoon: 'Ya preparamos tus imágenes hace un momento. Inténtalo en un minuto.',
  dailyLimit: 'Preparaste muchas imágenes hoy. Inténtalo mañana.',
  busyElsewhere: 'Estamos preparando otras imágenes de esta propiedad. Inténtalo en un minuto.',
} as const

const KNOWN = new Set<string>(Object.values(SHARE_KIT_MESSAGES))

/** The first drawing can take the renderer most of the function's 120 s. */
const CALL_TIMEOUT_MS = 120_000

export async function fetchShareKit(listingId: string): Promise<ShareKit> {
  const call = httpsCallable<{ listingId: string; surface: 'web' }, ShareKit>(
    getFunctions(undefined, 'southamerica-east1'),
    'getShareKit',
    { timeout: CALL_TIMEOUT_MS },
  )
  const { data } = await call({ listingId, surface: 'web' })
  return data
}

/**
 * What to show when getShareKit fails: the server's own Spanish sentence when
 * it sent one, otherwise its "try again" line — never "internal" or an
 * English browser error.
 */
export function shareKitErrorMessage(err: unknown): string {
  const message = (err as { message?: unknown } | null | undefined)?.message
  return typeof message === 'string' && KNOWN.has(message) ? message : SHARE_KIT_MESSAGES.failed
}

/**
 * The message for one destination: what the person left in the box, with the
 * copy link swapped for that destination's own tagged link (so arrivals count
 * per destination). A link the person deleted is not put back.
 */
export function messageFor(destination: 'whatsapp' | 'facebook' | 'copy', edited: string, kit: ShareKit): string {
  const from = kit.destinations.copy.link
  const to = kit.destinations[destination].link
  return from && to && from !== to ? edited.split(from).join(to) : edited
}

/** WhatsApp opens with the text written; the person chooses the chat. No number, ever. */
export function whatsAppShareUrl(text: string): string {
  return `https://wa.me/?text=${encodeURIComponent(text)}`
}

/** Facebook's share window takes the link only; the text is pasted by the person. */
export function facebookShareUrl(link: string): string {
  return `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(link)}`
}

export function fileNameFor(listingId: string, kind: string, url: string): string {
  const ext = /\.([a-z0-9]{2,4})(?:$|\?)/i.exec(new URL(url).pathname)?.[1]?.toLowerCase() ?? 'jpg'
  return `oqupa-${kind}-${listingId}.${ext}`
}

/**
 * Where a helper element goes: inside the open modal dialog when there is
 * one — showModal() makes the rest of the page inert, and a textarea there
 * cannot be selected for copying.
 */
function hostElement(): HTMLElement {
  return document.querySelector<HTMLDialogElement>('dialog[open]') ?? document.body
}

async function fetchBlob(url: string): Promise<Blob> {
  const res = await fetch(url, { mode: 'cors' })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  return res.blob()
}

/**
 * Saves a kit file. The files live on images(-staging).oqupa.com, another
 * origin, where a plain `download` attribute is ignored — so the file is
 * fetched (R2 answers with CORS for our sites) and saved from a blob. If that
 * fails, the file opens in a new tab, where the person can still save it.
 */
export async function downloadFile(url: string, filename: string): Promise<'downloaded' | 'opened'> {
  try {
    const blob = await fetchBlob(url)
    const href = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = href
    a.download = filename
    a.rel = 'noopener'
    hostElement().appendChild(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(href), 10_000)
    return 'downloaded'
  } catch {
    window.open(url, '_blank', 'noopener')
    return 'opened'
  }
}

/**
 * Prints the ficha. On a computer the PDF is fetched, put in a hidden frame
 * of this page (same origin through a blob, which a cross-origin frame could
 * not be) and printed there. On a phone, or if that fails, the PDF opens in a
 * new tab, whose viewer prints it.
 */
export async function printPdf(url: string, { phone = false }: { phone?: boolean } = {}): Promise<'printed' | 'opened'> {
  if (phone) {
    window.open(url, '_blank', 'noopener')
    return 'opened'
  }
  try {
    const blob = await fetchBlob(url)
    const href = URL.createObjectURL(new Blob([blob], { type: 'application/pdf' }))
    document.querySelectorAll('iframe[data-ficha-print]').forEach((f) => f.remove())
    const frame = document.createElement('iframe')
    frame.dataset.fichaPrint = ''
    frame.title = 'Ficha en PDF'
    frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden'
    await new Promise<void>((resolve, reject) => {
      frame.onload = () => {
        try {
          frame.contentWindow?.focus()
          frame.contentWindow?.print()
          resolve()
        } catch (e) {
          reject(e)
        }
      }
      frame.src = href
      document.body.appendChild(frame)
    })
    return 'printed'
  } catch {
    window.open(url, '_blank', 'noopener')
    return 'opened'
  }
}

/** Copies text; true when it reached the clipboard. */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    // Older browsers, or a page without clipboard permission: the old way.
    try {
      const ta = document.createElement('textarea')
      ta.value = text
      ta.setAttribute('readonly', '')
      ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0'
      hostElement().appendChild(ta)
      ta.select()
      const ok = document.execCommand('copy')
      ta.remove()
      return ok
    } catch {
      return false
    }
  }
}
