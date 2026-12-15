// NEG-22 — «Tu página y QR» and «Editar página» (concept F27, F28): the
// words, checks and small rules the screens share. The server checks every
// change again (inmobiliaria.updateProfile, lib/company-page-edit.js); these
// only say what is wrong before anything is sent.
import type { VitrinaShow } from '@/app/features/companyPages/lib/publicPages'

export const NAME_MIN = 2
export const NAME_MAX = 80
export const ABOUT_MAX = 600

/** The switches the screens need, all off on production. `companyPages` is the page, its link and QR (ACC-08). */
export const TU_PAGINA_SWITCHES = ['inmobiliarias', 'accountContext', 'companyPages'] as const

export const VITRINA_SHOW_LABEL: Record<VitrinaShow, string> = {
  todas: 'Todas las disponibles',
  venta: 'Solo las de venta',
  alquiler: 'Solo las de alquiler',
}
export const secondsLabel = (s: number) => `${s} segundos`

/** The name as the server keeps it: trimmed, single spaces. */
export const cleanName = (s: string) => s.trim().replace(/\s+/g, ' ')

export function nameError(name: string): string | null {
  const n = cleanName(name)
  if (n.length < NAME_MIN) return 'Escribe el nombre de la inmobiliaria.'
  if (n.length > NAME_MAX) return `Usa ${NAME_MAX} caracteres como máximo.`
  return null
}

export function aboutError(about: string): string | null {
  return about.trim().length > ABOUT_MAX ? `Usa ${ABOUT_MAX} caracteres como máximo.` : null
}

/** The 9 digits of a stored WhatsApp (51 + 9 digits from the public page), or ''. */
export function whatsappNine(digits: string | null): string {
  if (!digits) return ''
  return digits.startsWith('51') && digits.length === 11 ? digits.slice(2) : digits
}

/** Empty is allowed (no WhatsApp on the page); otherwise a Peruvian mobile. */
export function whatsappError(nine: string): string | null {
  if (nine === '') return null
  if (nine.length !== 9) return 'Son 9 dígitos.'
  if (!nine.startsWith('9')) return 'Un celular empieza con 9.'
  return null
}

const LIMA_OFFSET_MS = 5 * 60 * 60 * 1000
/** "2026-12": the month the numbers are counted in (Lima), as the server stores it. */
export const limaMonth = (ms: number) => new Date(ms - LIMA_OFFSET_MS).toISOString().slice(0, 7)

/**
 * The page was opened from its printed QR: the short link `/i/<code>?qr=1`
 * redirects with these tags (ACC-08, lib/company-pages.js QR_TAGS).
 */
export function arrivedFromQr(search: string): boolean {
  const p = new URLSearchParams(search)
  return p.get('utm_medium') === 'qr' && p.get('utm_content') === 'pagina_qr'
}

/** «26 visitas…» / «1 visita…». */
export const visitsWord = (n: number) => (n === 1 ? 'visita' : 'visitas')

/** The TV's address as people type it: oqupa.com/inmobiliaria/<id>/vitrina. */
export const shownAddress = (url: string) => url.replace(/^https?:\/\//, '')
