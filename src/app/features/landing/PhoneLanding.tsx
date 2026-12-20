// LAND-M — the new oqupa.com landing on a phone (concept Batch R, L137–L157), behind the
// `newLanding` switch, below 768 px. Jerson's approved phone mock is the behaviour: the hero on
// the first visit, a simple real map inside a normal scrolling page, the app invite, a second
// cover, then the sections with the same sideways story tabs as the computer landing, and the footer.
// The stories, the chat and the viewer are the computer landing's own pieces.
import { lazy, Suspense, useEffect, useMemo, useReducer, useState } from 'react'
import { Link } from 'react-router-dom'
import { useDocumentMeta } from '@/hooks/useDocumentMeta'
import { useExploreListings } from '@/hooks/useExploreListings'
import { BOTH_KINDS_MAX_PAGES } from '@/lib/map/mapAll'
import { listingDetailsLine } from '@/lib/map/listLogic'
import { mapPointOf } from '@/lib/map/mapPoint'
import { webglAvailable } from '@/app/features/mapFirst/webgl'
import { PublishCta } from '@/components/layout/Header'
import { APP_STORE_URL, GOOGLE_PLAY_URL } from '@/lib/appStoreLinks'
import { approxSoles, formatUsd } from '@/app/components/ui/PaymentReview'
import { PRICES } from '@/app/features/inmobiliaria/lib/joinPay'
import logo from '@/assets/images/Oqupa_FullLogo_multicolor.webp'
import icon from '@/assets/images/Oqupa_GraphicLogo_multicolor.webp'
import { ANALYTICS_STORY, AI_STORY, BUSINESS_STORY } from './landingContent'
import { brandSlug } from './landingLogic'
import { ChatDemo, EntrarLink, Reveal } from './NewLanding'
import { ImageViewerProvider } from './ImageViewer'
import Story from './Story'
import PhoneHero from './PhoneHero'
import {
  SLOT_EMPTY_TEXT, heroShouldShow, markHeroSeen, rowOfThree, slotCard, slotItem, slotReduce, type MapFilter,
} from './phoneLandingLogic'
import Card from '@/app/components/ui/Card'
import { CHIP, CHIP_IDLE, CHIP_ON } from '@/app/components/ui/Chip'
import { M_BAR_ENTRAR, M_MAIN, M_ON_GREEN, M_OUTLINE, M_PUBLISH, TEXT_LINK } from './landingButtons'
import './landing.css'
import './phoneLanding.css'

const TOP_BAR_PX = 56
const PhoneMap = lazy(() => import('./PhoneMap'))
const reduced = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
const scrollToId = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: reduced() ? 'instant' : 'smooth', block: 'start' })

// ------------------------------------------------------------------ top bar

function TopBar() {
  const [open, setOpen] = useState(false)
  return (
    <header className="m-top">
      <a className="m-logo" href="/" aria-label="Oqupa"><img src={logo} alt="Oqupa" /></a>
      <div className="m-acts">
        <EntrarLink className={M_BAR_ENTRAR} />
        <button type="button" className="m-burger" aria-label={open ? 'Cerrar menú' : 'Abrir menú'} aria-expanded={open} onClick={() => setOpen((o) => !o)}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d={open ? 'M5 5l14 14M19 5L5 19' : 'M3 7h18M3 12h18M3 17h18'} /></svg>
        </button>
      </div>
      {open && (
        <nav className="m-menu" aria-label="Principal">
          <Link to="/explorar">Explorar</Link>
          <button type="button" onClick={() => { setOpen(false); scrollToId('marca') }}>Tu marca</button>
          <button type="button" onClick={() => { setOpen(false); scrollToId('negocio') }}>Negocio</button>
          <button type="button" onClick={() => { setOpen(false); scrollToId('planes') }}>Planes</button>
          <PublishCta unstyled className={`${M_PUBLISH} mt-3 w-full`}>Publicar</PublishCta>
        </nav>
      )}
    </header>
  )
}

// ------------------------------------------------------------------ map section

const OPERATION_WORD = { venta: 'Venta', alquiler: 'Alquiler' } as const

function MapSection() {
  const { data } = useExploreListings(null, { maxPages: BOTH_KINDS_MAX_PAGES })
  const items = useMemo(() => data.filter((i) => { const p = mapPointOf(i); return Number.isFinite(p.lat) && Number.isFinite(p.lng) }), [data])
  const [filter, setFilter] = useState<MapFilter>('all')
  const [slot, dispatch] = useReducer(slotReduce, { selectedId: null })
  const [canMap] = useState(webglAvailable)
  const chosen = slotItem(items, slot, filter)
  const card = chosen ? slotCard(chosen) : null
  const row = rowOfThree(items, filter)
  const choose = (f: MapFilter) => { setFilter(f); dispatch({ type: 'filter' }) }
  return (
    <section id="m-mapa" aria-label="Propiedades en el mapa">
      <div className="m-label">Explorar</div>
      <h2>Propiedades cerca de ti</h2>
      <div className="m-chips" role="group" aria-label="Operación">
        {([['all', 'Todas'], ['sale', 'Comprar'], ['rent', 'Alquilar']] as const).map(([f, label]) => (
          <button key={f} type="button" className={`${CHIP} m-chip h-12 flex-1 justify-center text-[13px]! font-bold! uppercase tracking-[1px] ${filter === f ? CHIP_ON : CHIP_IDLE}`} aria-pressed={filter === f} onClick={() => choose(f)}>{label}</button>
        ))}
      </div>
      {canMap ? (
        <Suspense fallback={<div className="mapbox" aria-busy="true" />}>
          <PhoneMap items={items} filter={filter} selectedId={chosen?.listing.id ?? null} onPick={(id) => dispatch({ type: 'pick', id })} />
        </Suspense>
      ) : (
        <div className="mapbox"><div className="m-nomap"><p>No pudimos mostrar el mapa aquí.</p><Link className={M_MAIN} to="/explorar">Explorar propiedades</Link></div></div>
      )}
      <div className="m-slot" aria-live="polite">
        {card ? (
          <div className="m-minicard">
            <span className="m-ph" role="img" aria-label={card.line} style={card.photo ? { backgroundImage: `url(${card.photo})` } : undefined} />
            <div className="m-tx"><strong>{card.price}</strong><span className="m-kind">{card.line}</span></div>
            <Link className={`${M_MAIN} m-go`} to={card.href}>Ver</Link>
          </div>
        ) : (
          <div className="m-empty">{SLOT_EMPTY_TEXT}</div>
        )}
      </div>
      <Link className={`${M_OUTLINE} m-openmap w-full`} to="/explorar">Abrir el mapa completo</Link>
      {row.length > 0 && (
        <div className="m-row3" aria-label="Más propiedades">
          {row.map((item) => {
            const c = slotCard(item)
            const details = listingDetailsLine(item)
            return (
              <Link key={item.listing.id} className="m-hc" to={c.href}>
                <span className="m-ph" role="img" aria-label={c.line} style={c.photo ? { backgroundImage: `url(${c.photo})` } : undefined} />
                <span className="m-tag">{OPERATION_WORD[item.listing.operationType === 'alquiler' ? 'alquiler' : 'venta']}</span>
                <div className="m-b"><strong>{c.price}</strong><em>{c.line}</em>{details && <small>{details}</small>}</div>
              </Link>
            )
          })}
        </div>
      )}
    </section>
  )
}

// ------------------------------------------------------- app invite + second cover

function AppInvite() {
  return (
    <section id="m-app" aria-label="La app">
      <Card padding="none" className="m-invite">
        <div className="m-ico"><img src={icon} alt="" /></div>
        <h2>Para la experiencia completa, descarga la app</h2>
        <p className="m-l">Con la app tienes el mapa completo, los filtros, tus casas guardadas y alertas cuando aparezca algo para ti.</p>
        <div className="m-stores">
          <a className={M_MAIN} href={APP_STORE_URL} target="_blank" rel="noopener noreferrer"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 7c1.5-2 4-2.5 5-1-1.5 1-1.5 3 .5 4-.7 3-2.5 6-4.5 6-1 0-1.5-.6-2.5-.6S8.5 16 7.5 16C5.5 16 3 12.5 3 9.5 3 6.5 5.500 5.500 7.500 5.500c1.200 0 2.700.9 3.500.9.5 0 .7-.2 1-.4z" /></svg>App Store</a>
          <a className={M_MAIN} href={GOOGLE_PLAY_URL} target="_blank" rel="noopener noreferrer"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 3l14 9-14 9z" /></svg>Google Play</a>
        </div>
        <button type="button" className={`${TEXT_LINK} m-stay`} onClick={() => scrollToId('m-recap')}>Seguir en la web</button>
      </Card>
    </section>
  )
}

function SecondCover() {
  return (
    <section id="m-recap" aria-label="Para quienes publican">
      <div className="m-label">Para quienes publican</div>
      <h2>Del mapa a tu negocio,<br /><i>todo en un solo lugar.</i></h2>
      <p className="m-sub">Tu marca, tu equipo, tus números y la app en el bolsillo. Para inmobiliarias, asesores y propietarios, con planes que empiezan gratis.</p>
    </section>
  )
}

// ---------------------------------------------------------------------- sections

const view = (name: string) => `/landing/views/${name}.webp`

function BrandSection() {
  const [name, setName] = useState('')
  return (
    <section className="m-s m-white" id="marca">
      <Reveal><div className="m-label">Tu presencia en Oqupa</div></Reveal>
      <Reveal><h2>Tu marca tiene<br /><i>su propio hogar.</i></h2></Reveal>
      <Reveal><p className="m-lead">El mercado es de todos. En Oqupa, cada inmobiliaria y asesor puede tener su propia página, con identidad y propiedades propias. Las personas eligen a quién seguir y con quién trabajar.</p></Reveal>
      <Reveal className="m-brandwrap"><Card padding="none" className="m-brandbox">
        <label htmlFor="m-bn">Imagina tu propia página</label>
        <input id="m-bn" maxLength={42} placeholder="Nombre de tu inmobiliaria o marca" autoComplete="off" value={name} onChange={(e) => setName(e.target.value)} />
        <div className="m-url">oqupa.com/<b>{brandSlug(name)}</b></div>
        <p className="m-fine" style={{ marginTop: 10 }}>Vista previa de un enlace. No crea una página real.</p>
      </Card></Reveal>
      <Reveal className="m-pair">
        <img style={{ width: '68%' }} src={view('w-store')} alt="Ejemplo de página pública de una inmobiliaria" loading="lazy" />
        <img style={{ width: '32%' }} src={view('w-share-sheet')} alt="Compartir tu página" loading="lazy" />
      </Reveal>
    </section>
  )
}

function BusinessSection() {
  return (
    <section className="m-s m-green" id="negocio">
      <div className="m-label">Oqupa Negocio</div>
      <h2>Más tiempo para vender.<br /><i>Menos tiempo organizando.</i></h2>
      <p className="m-lead">Tu inventario, equipo y oportunidades en un solo lugar, desde la computadora o el teléfono.</p>
      <Story id="business-showcase" label="Herramientas de negocio" items={BUSINESS_STORY} topInset={TOP_BAR_PX} tone="dark" />
    </section>
  )
}

function AnalyticsSection() {
  return (
    <section className="m-s" id="analitica">
      <div className="m-label">Analítica e informes</div>
      <h2>Conoce lo que pasa<br /><i>con tus propiedades.</i></h2>
      <p className="m-lead">Entiende qué despierta interés y desde qué distritos llegan las personas. Decide con datos, no con suposiciones.</p>
      <Story id="analytics-showcase" label="Herramientas de analítica" items={ANALYTICS_STORY} topInset={TOP_BAR_PX} />
    </section>
  )
}

function MobileSection() {
  return (
    <section className="m-s m-green" id="movil">
      <Reveal><div className="m-label">Tu negocio contigo</div></Reveal>
      <Reveal><h2>Tu oficina no tiene<br /><i>cuatro paredes.</i></h2></Reveal>
      <Reveal><p className="m-lead">Actualiza tus publicaciones, revisa tu actividad y organiza tus visitas desde el teléfono, estés donde estés.</p></Reveal>
      <Reveal className="m-three">
        <img src={view('inventory')} alt="Inventario en el teléfono" loading="lazy" />
        <img src={view('panel')} alt="Panel de negocio en el teléfono" loading="lazy" />
        <img src={view('visitas-all')} alt="Visitas en el teléfono" loading="lazy" />
      </Reveal>
    </section>
  )
}

function AssistantSection() {
  return (
    <section className="m-s" id="asistente">
      <div className="m-label">Oqupa Asistente IA</div>
      <h2>Mientras muestras una casa, <i>otra oportunidad puede estar llegando.</i></h2>
      <p className="m-lead">Tu asistente IA responde a los compradores desde el WhatsApp Business de cada asesor y agenda visitas según su disponibilidad.</p>
      <div className="m-chatwrap"><ChatDemo /></div>
      <div className="m-points">
        <article><h4>Responde a cualquier hora</h4><p>Atiende consultas desde tu propio WhatsApp Business.</p></article>
        <article><h4>Organiza las visitas</h4><p>Consulta horarios y mantén las citas en tu calendario.</p></article>
        <article><h4>Tú tienes la última palabra</h4><p>Cuando respondes tú, el asistente se queda en silencio.</p></article>
      </div>
      <Reveal className="m-pair">
        <img style={{ width: '56%' }} src={view('ai-chat-book')} alt="Conversación y visita agendada" loading="lazy" />
        <img style={{ width: '44%', marginTop: 18 }} src={view('ai-me-report')} alt="Resumen de actividad del asistente IA" loading="lazy" />
      </Reveal>
    </section>
  )
}

function ConnectionsSection() {
  return (
    <section className="m-s m-green" id="conexiones">
      <div className="m-label">Conexiones de IA</div>
      <h2>Tu inteligencia artificial.<br /><i>Tus reglas.</i></h2>
      <p className="m-lead">Conecta la IA que ya usas y decide qué puede ver, preparar o ejecutar dentro del alcance que tú le permitas.</p>
      <Story id="ai-showcase" label="Conexiones y control de inteligencia artificial" items={AI_STORY} topInset={TOP_BAR_PX} tone="dark" />
      <Card padding="none" className="m-principle"><strong>Tu IA nunca puede tener más permisos que tú.</strong><p>Puedes revisar su actividad, cambiar permisos, pausar la conexión o desconectarla.</p></Card>
    </section>
  )
}

function OwnersSection() {
  return (
    <section className="m-s" id="publicar">
      <Reveal><div className="m-label">Para propietarios</div></Reveal>
      <Reveal><h2>Tu propiedad también<br /><i>tiene un lugar aquí.</i></h2></Reveal>
      <Reveal><p className="m-lead">Publica sin costo, administra tu anuncio y revisa sus números. Si prefieres trabajar con un asesor, puedes pedir ayuda desde Oqupa y decidir con quién.</p></Reveal>
      <div style={{ display: 'grid', gap: 12, marginTop: 22 }}>
        <PublishCta unstyled className={`${M_PUBLISH} w-full`}>Publicar gratis</PublishCta>
        <PublishCta unstyled className={`${TEXT_LINK} justify-center`}>Encontrar ayuda →</PublishCta>
      </div>
      <Reveal className="m-pair">
        <img style={{ width: '62%' }} src={view('w-pubdone')} alt="Publicación completada" loading="lazy" />
        <img style={{ width: '38%' }} src={view('w-numbers')} alt="Números de la propiedad" loading="lazy" />
      </Reveal>
    </section>
  )
}

function PlansSection() {
  return (
    <section className="m-s m-white" id="planes">
      <h2 style={{ marginTop: 0 }}>Empieza gratis.<br /><i>Crece a tu ritmo.</i></h2>
      <p className="m-lead">Publicar siempre es gratis. Si necesitas más herramientas, elige las que tengan sentido para tu negocio.</p>
      <div className="m-stack">
        <Card padding="none" className="m-pc">
          <h3>Gratis</h3>
          <div className="m-price">US$ 0 <small>para siempre</small></div>
          <p>Para empezar a publicar.</p>
          <ul><li>Publicaciones sin límite</li><li>Perfil con mapa, lista y código QR</li><li>Los números de cada propiedad</li></ul>
          <PublishCta unstyled className={`${M_OUTLINE} w-full`}>Empezar gratis</PublishCta>
        </Card>
        <Card padding="none" className="m-pc m-main border-2! border-secondary!">
          <h3>Negocio</h3>
          <div className="m-price">{formatUsd(PRICES.negocio)} <small>al mes · {approxSoles(PRICES.negocio)}</small></div>
          <p>Incluye 1 asesor. {formatUsd(PRICES.extra)} por asesor adicional al mes ({approxSoles(PRICES.extra)}).</p>
          <ul><li>Todo lo de Gratis</li><li>Tu equipo y propiedades en un solo panel</li><li>Analítica de toda tu cartera e informes</li><li>Edición masiva de propiedades</li></ul>
          <Link className={`${M_MAIN} w-full`} to="/app/inmobiliaria/crear">Activar Negocio</Link>
        </Card>
        <Card padding="none" className="m-pc">
          <h3>Asistente IA</h3>
          <div className="m-price">{formatUsd(PRICES.asistente)} <small>por asesor al mes · {approxSoles(PRICES.asistente)}</small></div>
          <p>Complemento de Negocio, por asesor.</p>
          <ul><li>Responde por WhatsApp Business</li><li>Agenda visitas en tu calendario</li><li>Te avisa cuando necesitan de ti</li></ul>
          <Link className={`${M_OUTLINE} w-full`} to="/app/asistente">Agregar Asistente IA</Link>
        </Card>
      </div>
      <p className="m-fine" style={{ textAlign: 'center', margin: '18px 0' }}>IGV incluido. Se cobra en dólares con tarjeta; los soles son solo una referencia. Cancela cuando quieras.</p>
      <Card padding="none" className="m-boost">
        <div className="m-gold" aria-hidden="true" />
        <div style={{ flex: 1 }}><h3>Destaca una propiedad</h3><p>Un pin dorado durante 30 días. Sin renovación automática.</p></div>
        <b>{formatUsd(4.99)}<small>{approxSoles(4.99)}</small></b>
      </Card>
    </section>
  )
}

function OpenMarketSection() {
  return (
    <section className="m-s m-green m-open" id="abierto">
      <h2 style={{ marginTop: 0 }}>Un mercado abierto.<br /><i>Tu negocio sigue siendo tuyo.</i></h2>
      <p className="m-lead" style={{ marginTop: 16 }}>Oqupa es una plataforma de software. No somos una inmobiliaria, no representamos a compradores ni vendedores, y no intervenimos en sus negociaciones. Las personas eligen con quién trabajar.</p>
      <div className="m-btns">
        <button type="button" className={M_PUBLISH} onClick={() => scrollToId('m-mapa')}>Explorar propiedades</button>
        <button type="button" className={M_ON_GREEN} onClick={() => scrollToId('planes')}>Conocer los planes</button>
      </div>
    </section>
  )
}

function PhoneFooter() {
  const go = (id: string) => (e: React.MouseEvent) => { e.preventDefault(); scrollToId(id) }
  return (
    <footer className="m-footer">
      <img className="m-flogo" src={logo} alt="Oqupa" />
      <p>El hogar del mercado inmobiliario.</p>
      <p className="m-fine">Hecho en Perú.</p>
      <div className="m-cols">
        <div><h4>El mercado</h4><a href="#m-mapa" onClick={go('m-mapa')}>Propiedades</a><a href="#marca" onClick={go('marca')}>Tu marca</a><a href="#publicar" onClick={go('publicar')}>Publicar gratis</a></div>
        <div><h4>Tu negocio</h4><a href="#negocio" onClick={go('negocio')}>Negocio</a><a href="#analitica" onClick={go('analitica')}>Analítica</a><a href="#asistente" onClick={go('asistente')}>Asistente IA</a><a href="#planes" onClick={go('planes')}>Planes</a></div>
        <div><h4>Información</h4><Link to="/privacy">Privacidad</Link><Link to="/terms">Términos y condiciones</Link><Link to="/reportar">Reportar</Link><a href="mailto:admin@oqupa.com">Contacto</a></div>
      </div>
      <p className="m-fine">© Oqupa 2026</p>
    </footer>
  )
}

// ------------------------------------------------------------------------- page

export default function PhoneLanding() {
  useDocumentMeta({
    title: 'Oqupa · El hogar del mercado inmobiliario',
    description: 'Encuentra propiedades de distintas inmobiliarias, asesores y propietarios en un solo lugar.',
    url: 'https://oqupa.com',
  })
  // First visit to the plain address only; an ad link, a shared house or a returning visitor lands on the map.
  const [showHero] = useState(() => heroShouldShow(window.location.search))
  useEffect(() => { if (showHero) markHeroSeen() }, [showHero])
  return (
    <div className="nl nm" data-testid="phone-landing">
      <ImageViewerProvider>
        <div className="motion-ready">
          <TopBar />
          {showHero && <PhoneHero />}
          <main>
            <MapSection />
            <AppInvite />
            <SecondCover />
            <BrandSection />
            <BusinessSection />
            <AnalyticsSection />
            <MobileSection />
            <AssistantSection />
            <ConnectionsSection />
            <OwnersSection />
            <PlansSection />
            <OpenMarketSection />
          </main>
          <PhoneFooter />
        </div>
      </ImageViewerProvider>
    </div>
  )
}
