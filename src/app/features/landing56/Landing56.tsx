// WEB-LANDING56 — the new oqupa.com home: the approved interactive landing (3D scenes of Peru, the open
// house, the map, every section of the concept), behind the `landing3d` switch. Look, motion and words come
// from Jerson's approved build (landing-56); this file only plugs it into the website:
//   - the words are real HTML in the page from the first paint, with a still poster behind them;
//   - the scroll director (engine/runtime.js) and three.js load afterwards, as their own files, and
//     only on this page; the 3D fades in when it is ready;
//   - reduced motion, data saver, no graphics chip: the calm version (still pictures, same words);
//   - ENTRAR, PUBLICAR and the page's links are the website's own (real sign-in, real publish door, router).
import { memo, useEffect, useMemo, useRef, useState, type MouseEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useDocumentMeta } from '@/hooks/useDocumentMeta'
import { useAuthStore } from '@/stores/authStore'
import { useEntrarStore } from '@/app/features/entrar/entrarStore'
import { useWebAccount } from '@/app/features/entrar/webAccount'
import { usePublishDoor } from '@/app/features/publicar/publishDoor'
import { AuthBlock } from '@/components/layout/Header'
import { setReturnUrl } from '@/lib/utils'
import { APP_STORE_URL, GOOGLE_PLAY_URL } from '@/lib/appStoreLinks'
import logo from './engine/img/logo.webp'
import markupSource from './engine/markup.html?raw'
import { LANDING56_NAV, fillMarkup, internalPath, isModifiedClick, publishTarget, readCalmInputs, wantsCalm } from './landing56Logic'
import './engine/style.css'
import './landing56.css'

const IMAGES = import.meta.glob('./engine/img/*.{webp,png}', { eager: true, query: '?url', import: 'default' }) as Record<string, string>
const imageUrls: Record<string, string> = Object.fromEntries(Object.entries(IMAGES).map(([p, url]) => [p.split('/').pop() as string, url]))

/** The page's words and pictures, filled once. */
export const LANDING56_HTML = fillMarkup(markupSource, imageUrls, { APP_STORE_URL, GOOGLE_PLAY_URL })

export const LANDING56_TITLE = 'Oqupa · El hogar del mercado inmobiliario'
export const LANDING56_DESCRIPTION = 'Encuentra propiedades de distintas inmobiliarias, asesores y propietarios en un solo lugar.'

/** ENTRAR: the website's own sign-in (the Entrar window when `webAccount` is on, the sign-in page otherwise); the avatar menu once signed in. */
function BarEntrar({ className }: { className: string }) {
  const { firebaseUser, isInitialized } = useAuthStore()
  const web = useWebAccount()
  const open = useEntrarStore((s) => s.openEntrar)
  // Until the account is read the button holds its place, unseen, so the bar does not move afterwards.
  if (!isInitialized) return <span className={className} aria-hidden="true" style={{ visibility: 'hidden' }}>Entrar</span>
  if (firebaseUser) return <AuthBlock />
  return web
    ? <button type="button" className={className} onClick={() => open()}>Entrar</button>
    : <Link className={className} to="/app/login" onClick={() => setReturnUrl('/')}>Entrar</Link>
}

const Bar = memo(function Bar() {
  const publishDoor = usePublishDoor()
  const { firebaseUser } = useAuthStore()
  const navigate = useNavigate()
  const publish = (e: MouseEvent<HTMLAnchorElement>) => {
    if (isModifiedClick(e)) return
    e.preventDefault()
    if (publishDoor(e, Boolean(firebaseUser))) return
    setReturnUrl('/app/listings/new')
    navigate(publishTarget(Boolean(firebaseUser)))
  }
  const links = LANDING56_NAV.map((l) => (l.href.startsWith('/') ? <Link key={l.label} to={l.href}>{l.label}</Link> : <a key={l.label} href={l.href}>{l.label}</a>))
  return (
    <header className="barra" id="barra">
      <a className="logo" href="#inicio" aria-label="Oqupa, inicio"><img src={logo} alt="Oqupa" width="480" height="121" /></a>
      <nav aria-label="Secciones">{links}</nav>
      <div className="barra-fin">
        <BarEntrar className="btn btn-linea entrar" />
        <a className="btn btn-naranja" href="/app/listings/new" data-act="publicar" onClick={publish}>Publicar</a>
        <button type="button" className="hambre" id="hambre" aria-label="Abrir menú" aria-expanded="false" aria-controls="menu"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7h18M3 12h18M3 17h18" /></svg></button>
      </div>
      <nav className="menu" id="menu" aria-label="Menú" hidden>{links}<BarEntrar className="menu-entrar" /></nav>
    </header>
  )
})

const Page = memo(function Page() {
  return <div className="l56-page" dangerouslySetInnerHTML={{ __html: LANDING56_HTML }} />
})

/** The organisation, for search engines (what the old landing said, without a city: Oqupa is Peru-wide). */
const STRUCTURED_DATA = {
  '@context': 'https://schema.org',
  '@type': 'Organization',
  name: 'Oqupa',
  url: 'https://oqupa.com',
  logo: 'https://oqupa.com/favicon.png',
  description: LANDING56_DESCRIPTION,
  address: { '@type': 'PostalAddress', addressCountry: 'PE' },
  contactPoint: { '@type': 'ContactPoint', email: 'admin@oqupa.com', contactType: 'customer service' },
  sameAs: [],
}

export default function Landing56() {
  const rootRef = useRef<HTMLDivElement>(null)
  const navigate = useNavigate()
  const publishDoor = usePublishDoor()
  const { firebaseUser } = useAuthStore()
  // Decided before the first paint, so the page never changes shape when the 3D arrives.
  const [calm] = useState(() => wantsCalm(readCalmInputs()))
  const className = useMemo(() => `l56${calm ? ' calma' : ''}`, [calm])

  useDocumentMeta({ title: LANDING56_TITLE, description: LANDING56_DESCRIPTION, url: 'https://oqupa.com' })

  useEffect(() => {
    const script = document.createElement('script')
    script.type = 'application/ld+json'
    script.textContent = JSON.stringify(STRUCTURED_DATA)
    document.head.appendChild(script)
    return () => { document.head.removeChild(script) }
  }, [])

  // The scroll director and the 3D load after the words are on screen, and are handed back when she leaves.
  useEffect(() => {
    const root = rootRef.current
    if (!root) return
    let stop: (() => void) | undefined
    let gone = false
    void import('./engine/runtime.js').then((m) => { if (!gone) stop = m.mount(root, { calm }) })
    return () => { gone = true; stop?.() }
  }, [calm])

  // Links and buttons of the page that are the website's own: the router, never a full reload.
  const onClick = (e: MouseEvent<HTMLDivElement>) => {
    if (e.defaultPrevented || isModifiedClick(e)) return
    const a = (e.target as HTMLElement).closest('a')
    if (!a || !rootRef.current?.contains(a)) return
    if (a.dataset.act === 'publicar') {
      e.preventDefault()
      if (publishDoor(e, Boolean(firebaseUser))) return
      setReturnUrl('/app/listings/new')
      navigate(publishTarget(Boolean(firebaseUser)))
      return
    }
    const to = internalPath(a.getAttribute('href'))
    if (to) { e.preventDefault(); navigate(to) }
  }

  return (
    // One delegated listener for the markup's own links (they are plain HTML).
    <div ref={rootRef} className={className} data-testid="landing56" onClick={onClick}>
      <Bar />
      <Page />
    </div>
  )
}
