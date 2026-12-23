// NEG-11 — "Dirección de tu página": oqupa.com/<slug>. The server
// (oqupa/functions/lib/slugs.js) is the authority and reserves the address
// in the create's own transaction; this copy only lets the form say what the
// server would refuse before anything is sent. Keep the two lists alike.
export const SLUG_MAX = 40
export const SLUG_INVALID = 'Usa de 3 a 40 letras, números o guiones, sin espacios ni tildes.'
export const SLUG_TAKEN = 'Esa dirección ya está en uso. Prueba otra.'

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

const RESERVED = new Set([
  'app', 'components', 'confirmar', 'explorar', 'guardados', 'informe', 'numbers', 'privacy', 'property', 'reportar',
  'terms', 'tokens', 'assets', 'og', 'correo', 'descargar', 'casas-en-venta-en-piura', 'sitemap', 'robots', 'favicon',
  'facebook', 'fb', 'ig', 'instagram', 'tiktok', 'tt', 'youtube', 'yt', 'well-known', 'index', 'img', 'fonts', 'email',
  'boundaries', 'mapa', 'publicar', 'ayuda', 'p', 'panel', 'negocio', 'vitrina', 'planes', 'precios', 'pagos', 'pago',
  'oqupa', 'www', 'admin', 'api', 'login', 'registro', 'cuenta', 'perfil', 'inicio', 'home', 'soporte', 'contacto',
  'privacidad', 'terminos', 'legal', 'inmobiliaria', 'inmobiliarias', 'equipo', 'buscar', 'search', 'asesor', 'asesores',
  'staging', 'test', 'null', 'undefined', 'blog', 'prensa', 'empleos', 'reclamaciones', 'libro-de-reclamaciones',
  'ajustes', 'cuenta-eliminada', 'invitacion', 'verificar', 'autorizacion',
  // VAR-04: the phone account's own addresses.
  'tu', 'entrar', 'crear-cuenta', 'eliminar-cuenta',
])

// Never more than 6 digits in all (a phone, a DNI or a RUC, hyphens or not).
const MAX_DIGITS = 6
const digits = (s: string) => (s.match(/[0-9]/g) ?? []).length
const looksLikeOqupa = (slug: string) => slug.replace(/0/g, 'o').includes('oqupa') || slug.split('-').includes('admin')

const fold = (s: string) => s.normalize('NFD').replace(/\p{Mn}/gu, '').toLowerCase()

/** What the address box keeps while typing: lowercase, no accents, a space becomes a hyphen. */
export function normalizeSlugInput(typed: string): string {
  return fold(typed).replace(/\s/g, '-').replace(/[^a-z0-9-]/g, '').slice(0, SLUG_MAX)
}

/** The address suggested from the public name: words joined by hyphens, cut at a word, 40 at most. */
export function suggestSlug(name: string): string {
  const words = fold(name)
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
    .filter((w) => !/[0-9]{8}/.test(w))
  let out = ''
  for (const w of words) {
    if (digits(out) + digits(w) > MAX_DIGITS) continue
    const next = out ? `${out}-${w}` : w
    if (next.length > SLUG_MAX) {
      if (!out) out = w.slice(0, SLUG_MAX)
      break
    }
    out = next
  }
  return out
}

/** The line the address field shows, or null when the server would take it. */
export function slugError(slug: string): string | null {
  if (slug.length < 3 || slug.length > SLUG_MAX || !SLUG_RE.test(slug)) return SLUG_INVALID
  if (/^[0-9-]+$/.test(slug) || digits(slug) > MAX_DIGITS) return SLUG_INVALID
  if (RESERVED.has(slug) || looksLikeOqupa(slug)) return SLUG_TAKEN
  return null
}
