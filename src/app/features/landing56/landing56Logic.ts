// WEB-LANDING56 — the pure rules of the 3D landing (the approved landing-56 build): when `/` shows it,
// which version a device gets (the 3D or the calm one with still pictures), where its links go, and how
// its markup is filled in. The page only arranges them.

/** Server switch (config/capabilities). Off: `/` is whatever it was before. */
export const LANDING56_SWITCH = 'landing3d'

/** The top bar's section links, as drawn (shots d01 / m01): Explorar goes to the real map, the rest to the page's own parts. */
export const LANDING56_NAV: readonly { label: string; href: string }[] = [
  { label: 'Explorar', href: '/explorar' },
  { label: 'Tu marca', href: '#directorio' },
  { label: 'Negocio', href: '#pro' },
  { label: 'Asistente IA', href: '#asistente' },
  { label: 'Planes', href: '#planes' },
]

/** Whether `/` is the 3D landing right now (false while the switch is unread). */
export const showLanding56 = (switchState: boolean | 'loading', pathname: string): boolean => switchState === true && pathname === '/'

export interface CalmInputs {
  /** `?calma` in the address. */
  param: boolean
  reducedMotion: boolean
  saveData: boolean
  /** Window shorter than 480 px (a phone turned on its side). */
  shortScreen: boolean
  /** The graphics chip's name, or null when the browser has none. */
  gpu: string | null
}

const SOFTWARE_GPU = /swiftshader|llvmpipe|software|basic render/i

/** Calm version = the same page in still pictures, no 3D. Same rules as the approved landing. */
export const wantsCalm = (i: CalmInputs): boolean =>
  i.param || i.reducedMotion || i.saveData || i.shortScreen || !i.gpu || SOFTWARE_GPU.test(i.gpu)

/** The graphics chip's name ('gpu' when the browser hides it), or null without WebGL 2. */
export function graphicsChip(): string | null {
  try {
    const g = document.createElement('canvas').getContext('webgl2')
    if (!g) return null
    const x = g.getExtension('WEBGL_debug_renderer_info')
    const name = x ? String(g.getParameter(x.UNMASKED_RENDERER_WEBGL) ?? '') : ''
    g.getExtension('WEBGL_lose_context')?.loseContext()
    return name || 'gpu'
  } catch {
    return null
  }
}

export function readCalmInputs(): CalmInputs {
  const nav = navigator as Navigator & { connection?: { saveData?: boolean } }
  return {
    param: new URLSearchParams(location.search).has('calma'),
    reducedMotion: typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches,
    saveData: Boolean(nav.connection?.saveData),
    shortScreen: innerHeight < 480,
    gpu: graphicsChip(),
  }
}

/** A link of the page that is a route of the website (`/explorar`, `/app/pagina`), not an in-page `#section` or an outside address. */
export const internalPath = (href: string | null): string | null =>
  href && href.startsWith('/') && !href.startsWith('//') ? href : null

/** The door PUBLICAR opens: the wizard when signed in, the one sign-in screen otherwise (same as the site's PublishCta). */
export const publishTarget = (signedIn: boolean): string => (signedIn ? '/app/listings/new' : '/app/login')

/** A click that should keep the browser's own behaviour (new tab, new window, download). */
export const isModifiedClick = (e: { metaKey: boolean; ctrlKey: boolean; shiftKey: boolean; altKey: boolean; button: number }): boolean =>
  e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0

/** Fills the `@img/…` picture names and the `{{…}}` store addresses of the page's markup. */
export function fillMarkup(html: string, images: Record<string, string>, values: Record<string, string>): string {
  return html
    .replace(/@img\/([\w.-]+)/g, (m, name: string) => images[name] ?? m)
    .replace(/\{\{(\w+)\}\}/g, (m, key: string) => values[key] ?? m)
}
