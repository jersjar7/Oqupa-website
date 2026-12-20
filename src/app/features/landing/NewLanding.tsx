// LAND-W — the new oqupa.com landing on a computer (concept Batch R, A32–A55), behind the
// `newLanding` switch. Look, motion and copy come from Jerson's approved prototype
// (landing-v14); the map and list are the site's real Explorar, «Tu marca», PUBLICAR and
// the store buttons go to the real flows. The sections are separate components so the
// phone landing (LAND-M) can reuse them.
import { Component, useEffect, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useDocumentMeta } from '@/hooks/useDocumentMeta'
import { useAuthStore } from '@/stores/authStore'
import { useEntrarStore } from '@/app/features/entrar/entrarStore'
import { useWebAccount } from '@/app/features/entrar/webAccount'
import { AuthBlock, PublishCta } from '@/components/layout/Header'
import Card from '@/app/components/ui/Card'
import ExplorarPage from '@/pages/ExplorarPage'
import { webglAvailable } from '@/app/features/mapFirst/webgl'
import { APP_STORE_URL, GOOGLE_PLAY_URL } from '@/lib/appStoreLinks'
import { approxSoles, formatUsd } from '@/app/components/ui/PaymentReview'
import logo from '@/assets/images/Oqupa_FullLogo_multicolor.webp'
import { PRICES } from '@/app/features/inmobiliaria/lib/joinPay'
import { ANALYTICS_STORY, AI_STORY, BUSINESS_STORY } from './landingContent'
import { CHAT_FIRST_BUTTON, CHAT_OPENING, CHAT_SCRIPT, brandSlug, clampSeats, nextChatStep, teamMonthlyUsd } from './landingLogic'
import { ImageViewerProvider, ViewButton } from './ImageViewer'
import Story from './Story'
import { createFooterSurprise } from './footerSurprise'
import { BTN_INK, BTN_MAIN, BTN_ON_GREEN, BTN_OUTLINE, BTN_PUBLISH, TEXT_LINK } from './landingButtons'
import './landing.css'

/** A plan button's label may wrap on a narrow tablet instead of spilling out of the button. */
const WRAP = 'h-auto! min-h-12 whitespace-normal! py-3 text-center'
const reduced = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches

/** Fades a block in the first time it scrolls into view (the prototype's reveal). */
export function Reveal({ as: Tag = 'div', className = '', children }: { as?: 'div' | 'article'; className?: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const [seen, setSeen] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el || reduced() || !('IntersectionObserver' in window)) { setSeen(true); return }
    const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { setSeen(true); io.disconnect() } }), { rootMargin: '0px 0px -40px 0px', threshold: 0.09 })
    io.observe(el)
    return () => io.disconnect()
  }, [])
  return <Tag ref={ref as never} className={`${className} reveal-on-scroll${seen ? ' is-revealed' : ''}`}>{children}</Tag>
}

// ------------------------------------------------------------------ top bar + hero

export function EntrarLink({ className }: { className?: string } = {}) {
  const { firebaseUser, isInitialized } = useAuthStore()
  const web = useWebAccount()
  const open = useEntrarStore((s) => s.openEntrar)
  if (!isInitialized) return null
  if (firebaseUser) return <AuthBlock />
  return web ? <button type="button" className={className} onClick={() => open()}>Entrar</button> : <Link className={className} to="/app/login">Entrar</Link>
}

export function LandingHero() {
  return (
    <header className="hero" id="inicio">
      <article>
        <h1>El hogar del<br /><i>mercado inmobiliario.</i></h1>
        <p>Encuentra propiedades de distintas inmobiliarias, asesores y propietarios en un solo lugar.</p>
      </article>
    </header>
  )
}

// ---------------------------------------------------------------- real map + list

class MapBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  render() {
    return this.state.failed ? <MapFallback /> : this.props.children
  }
}

function MapFallback() {
  return (
    <div className="map-fallback">
      <p>No pudimos mostrar el mapa aquí.</p>
      <Link className={BTN_MAIN} to="/explorar">Explorar propiedades</Link>
    </div>
  )
}

export function ExplorerSection() {
  const [canMap] = useState(webglAvailable)
  return (
    <section id="explorar" className="explorer" aria-label="Propiedades en el mapa">
      {canMap ? <MapBoundary><ExplorarPage embedded /></MapBoundary> : <MapFallback />}
    </section>
  )
}

// ---------------------------------------------------------------------- sections

function SectionIntro({ label, title, text }: { label: string; title: ReactNode; text: string }) {
  return (
    <Reveal className="section-intro">
      <div><span className="section-label">{label}</span><h2>{title}</h2></div>
      <p>{text}</p>
    </Reveal>
  )
}

export function BrandSection() {
  const [name, setName] = useState('')
  const [note, setNote] = useState('')
  const slug = brandSlug(name)
  const copy = async () => {
    const url = `https://oqupa.com/${slug}`
    try { await navigator.clipboard.writeText(url); setNote('Enlace de ejemplo copiado') } catch { setNote(url) }
    window.setTimeout(() => setNote(''), 3200)
  }
  return (
    <section id="directorio" className="market-section directory">
      <SectionIntro label="TU PRESENCIA EN OQUPA" title={<>Tu marca tiene<br /><i>su propio hogar.</i></>} text="El mercado es de todos. En Oqupa, cada inmobiliaria y asesor puede tener su propia página, con identidad y propiedades propias. Las personas eligen a quién seguir y con quién trabajar." />
      <div className="feature-split storefront brand-story">
        <div className="feature-copy">
          <h3>Una página.<br />Tu identidad.</h3>
          <p>Comparte un solo enlace o código QR para mostrar exclusivamente las propiedades que tú o tu equipo gestionan. Quienes te visiten podrán explorar tu cartera y contactar al asesor a cargo.</p>
          <Card padding="none" className="brand-preview">
            <label htmlFor="brand-name">Imagina tu propia página</label>
            <input id="brand-name" type="text" maxLength={42} placeholder="Nombre de tu inmobiliaria o marca" autoComplete="off" value={name} onChange={(e) => setName(e.target.value)} />
            <div className="brand-url"><span>oqupa.com/</span><output id="brand-slug" htmlFor="brand-name">{slug}</output></div>
            <div className="brand-preview-actions">
              <Link className={BTN_MAIN} to="/app/pagina">Crear mi página</Link>
              <button type="button" className={TEXT_LINK} onClick={copy}>Copiar ejemplo</button>
            </div>
            <p className="fine">{note || 'Vista previa de un enlace · No crea una página real.'}</p>
          </Card>
        </div>
        <Reveal className="store-visual">
          <ViewButton view="w-store" label="Página pública · ejemplo de diseño" className="view-frame" />
          <ViewButton view="w-share-sheet" label="Compartir tu página" className="mini-view" />
          <span className="example-caption">Ejemplo de página profesional</span>
        </Reveal>
      </div>
    </section>
  )
}

const DEMO_HOMES = [
  { id: 'a', title: 'Casa en Los Ejidos', x: '0%', y: '13%' },
  { id: 'b', title: 'Departamento en Castilla', x: '0%', y: '87%' },
] as const

function InventoryDemo() {
  const [paused, setPaused] = useState<ReadonlySet<string>>(new Set())
  const toggle = (id: string) => setPaused((p) => { const n = new Set(p); if (n.has(id)) n.delete(id); else n.add(id); return n })
  const active = DEMO_HOMES.length - paused.size
  return (
    <div className="panel" id="inventory">
      <strong>Sol del Norte · {active} {active === 1 ? 'activa' : 'activas'}</strong>
      {DEMO_HOMES.map((h) => (
        <div className="row" key={h.id}>
          <span className="thumb"><span className="homes" style={{ ['--x' as string]: h.x, ['--y' as string]: h.y }} /></span>
          <span>{h.title}</span>
          <button type="button" onClick={() => toggle(h.id)}>{paused.has(h.id) ? 'Reactivar' : 'Pausar'}</button>
        </div>
      ))}
      <a className="who" href="#explorar">Ver en el mercado ↑</a>
    </div>
  )
}

export function BusinessSection() {
  return (
    <section id="pro" className="market-section business">
      <SectionIntro label="OQUPA NEGOCIO" title={<>Más tiempo para vender.<br /><i>Menos tiempo organizando.</i></>} text="Tu inventario, equipo y oportunidades en un solo lugar. Gestiona tu negocio desde la computadora o el teléfono, estés donde estés." />
      <Story id="business-showcase" label="Herramientas de negocio" items={BUSINESS_STORY} tone="dark" />
      <Reveal className="live-demo">
        <div>
          <span className="section-label">PRUÉBALO TÚ MISMO</span>
          <h3>El mercado cambia<br />cuando tú lo decides.</h3>
          <p>Pausa o reactiva una propiedad. Mira cómo se actualiza tu inventario y desaparece o vuelve a aparecer en el mapa de arriba.</p>
          <a className={`${TEXT_LINK} mt-6 text-cream! hover:text-white!`} href="#explorar">Volver al mapa ↑</a>
        </div>
        <InventoryDemo />
      </Reveal>
    </section>
  )
}

export function AnalyticsSection() {
  return (
    <section id="analitica" className="market-section analytics">
      <SectionIntro label="ANALÍTICA E INFORMES" title={<>Conoce lo que pasa<br /><i>con tus propiedades.</i></>} text="Entiende qué despierta interés, desde qué distritos llegan las personas y cómo se comporta tu cartera. Toma mejores decisiones con datos, no suposiciones." />
      <Story id="analytics-showcase" label="Herramientas de analítica" items={ANALYTICS_STORY} reverse />
      <Reveal className="report-feature">
        <div className="report-pictures">
          <ViewButton view="a4-report-1" label="Informe de propietario" className="report-paper" />
          <ViewButton view="report-send" label="Compartir informe desde el teléfono" className="phone-frame" />
        </div>
        <div>
          <h3>Que tus resultados<br />hablen por ti.</h3>
          <p>Comparte informes con los propietarios para que entiendan cómo se muestra su inmueble, cuántas personas lo abren y cómo evoluciona su interés.</p>
          <ViewButton view="report-pdf" label="Ejemplo de informe para propietario" className={TEXT_LINK}>Ver un informe de ejemplo ↗</ViewButton>
          <p className="fine">Los datos de ubicación para analítica son aproximados; la ubicación exacta de quien busca no se comparte con los anunciantes.</p>
        </div>
      </Reveal>
    </section>
  )
}

export function MobileSection() {
  return (
    <section id="movil" className="market-section mobile-feature">
      <Reveal className="mobile-copy">
        <span className="section-label">TU NEGOCIO CONTIGO</span>
        <h2>Tu oficina no tiene<br /><i>cuatro paredes.</i></h2>
        <p>Actualiza tus publicaciones, revisa tu actividad y organiza tus visitas desde tu teléfono. El mismo negocio, estés en casa, en la oficina o mostrando una propiedad.</p>
        <div className="store-links">
          <a className={BTN_INK} href={APP_STORE_URL} target="_blank" rel="noopener noreferrer">App Store</a>
          <a className={BTN_INK} href={GOOGLE_PLAY_URL} target="_blank" rel="noopener noreferrer">▷ Google Play</a>
        </div>
      </Reveal>
      <Reveal className="mobile-views">
        <ViewButton view="inventory" label="Inventario móvil" className="phone-frame side-phone" />
        <ViewButton view="panel" label="Panel móvil de negocio" className="phone-frame center-phone" />
        <ViewButton view="visitas-all" label="Visitas en el teléfono" className="phone-frame side-phone" />
      </Reveal>
    </section>
  )
}

export function ChatDemo() {
  const [shown, setShown] = useState(0)
  const logRef = useRef<HTMLDivElement>(null)
  const step = nextChatStep(shown)
  const button = shown === 0 ? CHAT_FIRST_BUTTON : nextChatStep(shown - 1).button
  const finished = shown >= CHAT_SCRIPT.length
  useEffect(() => { const el = logRef.current; if (el) el.scrollTop = el.scrollHeight }, [shown])
  return (
    <div className="chat-demo" id="chat-demo">
      <div className="chat-top">
        <div className="chat-avatar"><img src="/favicon.png" alt="" /></div>
        <div><strong>Asistente IA Oqupa</strong><small>Simulación interactiva</small></div>
      </div>
      <div className="chat-log" id="chat-log" aria-live="polite" ref={logRef}>
        <p className="chat-bubble incoming">{CHAT_OPENING}</p>
        {CHAT_SCRIPT.slice(0, shown).map((m) => <p key={m.text} className={`chat-bubble ${m.from} chat-arrive`}>{m.text}</p>)}
      </div>
      <div className="chat-actions">
        <button type="button" id="chat-next" disabled={finished} onClick={() => setShown(step.index)}>{button}</button>
        <button type="button" className="reset-chat" aria-label="Reiniciar conversación" onClick={() => setShown(0)}>↻</button>
      </div>
    </div>
  )
}

export function AssistantSection() {
  return (
    <section id="asistente" className="market-section assistant">
      <SectionIntro label="OQUPA ASISTENTE IA" title={<>Mientras estás mostrando<br />una casa, <i>otra oportunidad<br className="desktop-break" /> puede estar llegando.</i></>} text="Tu asistente IA responde a los compradores desde el WhatsApp Business de cada asesor, ayuda con las consultas y agenda visitas según su disponibilidad." />
      <div className="assistant-scene">
        <Reveal className="assistant-story">
          <h3>Una conversación.<br />Una visita agendada.</h3>
          <p>Prueba una conversación simulada y descubre cómo el asistente IA puede ayudarte sin quitarte el control.</p>
          <ChatDemo />
        </Reveal>
        <Reveal className="assistant-device">
          <ViewButton view="ai-chat-book" label="Conversación y visita agendada" className="phone-frame" />
          <ViewButton view="ai-me-report" label="Resumen del asistente IA" className="phone-frame secondary-phone" />
        </Reveal>
      </div>
      <Reveal className="assistant-points">
        <article><h4>Responde a cualquier hora</h4><p>Atiende consultas sobre tus publicaciones desde tu propio número de WhatsApp Business.</p></article>
        <article><h4>Organiza las visitas</h4><p>Consulta horarios disponibles y mantén las citas organizadas en el calendario.</p></article>
        <article><h4>Tú tienes la última palabra</h4><p>Recibe avisos cuando necesitan de ti. Cuando respondes, el asistente IA se queda en silencio.</p></article>
      </Reveal>
      <Reveal className="channels">
        <div>
          <h3>Donde ya están tus clientes.</h3>
          <p>Conecta tus canales de comunicación, sin cambiar la identidad de tu negocio.</p>
          <div className="channel-row"><span className="channel-dot">W</span><strong>WhatsApp Business</strong><span className="status-live">Canal de la asistente IA</span></div>
          <div className="channel-row"><span className="channel-dot muted">IG</span><strong>Instagram</strong><span className="fine">Próximamente</span></div>
          <div className="channel-row"><span className="channel-dot muted">f</span><strong>Facebook</strong><span className="fine">Próximamente</span></div>
        </div>
        <ViewButton view="w-ch-home" label="Canales del asistente IA" className="view-frame" />
      </Reveal>
    </section>
  )
}

export function ConnectionsSection() {
  return (
    <section id="ia" className="market-section external-ai">
      <SectionIntro label="CONEXIONES DE IA" title={<>Tu inteligencia artificial.<br /><i>Tus reglas.</i></>} text="No necesitas abandonar las herramientas que ya usas. Conecta tu propia IA a Oqupa y decide qué puede ver, preparar o ejecutar, dentro del alcance que tú le permitas." />
      <Story id="ai-showcase" label="Conexiones y control de inteligencia artificial" items={AI_STORY} tone="dark" />
      <Reveal className="calc-wrap"><Card padding="none" className="principle">
        <strong>Tu IA nunca puede tener más permisos que tú.</strong>
        <p>Solo puede operar dentro de los permisos y propiedades a los que ya tienes acceso. Puedes revisar su actividad, cambiar permisos, pausar la conexión o desconectarla.</p>
      </Card></Reveal>
    </section>
  )
}

export function OwnersSection() {
  return (
    <section id="publicar" className="market-section owners">
      <Reveal className="feature-split">
        <div className="feature-copy">
          <span className="section-label">PARA PROPIETARIOS</span>
          <h2>Tu propiedad también<br /><i>tiene un lugar aquí.</i></h2>
          <p>Publica sin costo, administra tu anuncio y revisa sus números. Si prefieres trabajar con un asesor, puedes solicitar ayuda desde Oqupa y decidir con quién trabajar.</p>
          <div className="btn-row">
            <PublishCta unstyled className={BTN_MAIN}>Publicar gratis</PublishCta>
            <PublishCta unstyled className={TEXT_LINK}>Encontrar ayuda →</PublishCta>
          </div>
        </div>
        <div className="owner-view">
          <ViewButton view="w-pubdone" label="Publicación completada" className="view-frame" />
          <ViewButton view="w-numbers" label="Números de la propiedad" className="mini-view" />
        </div>
      </Reveal>
    </section>
  )
}

function Stepper({ label, value, onChange, id }: { label: string; value: number; onChange: (d: number) => void; id: string }) {
  return (
    <div>
      <label htmlFor={id}>{label}</label>
      <div className="stepper">
        <button type="button" onClick={() => onChange(-1)} aria-label={`Quitar: ${label}`}>−</button>
        <output id={id}>{value}</output>
        <button type="button" onClick={() => onChange(1)} aria-label={`Añadir: ${label}`}>+</button>
      </div>
    </div>
  )
}

export function PlansSection() {
  const [{ seats, ai }, setTeam] = useState({ seats: 1, ai: 0 })
  const total = teamMonthlyUsd(seats, ai)
  const change = (ds: number, da: number) => setTeam((t) => clampSeats(t.seats + ds, t.ai + da))
  return (
    <section id="planes" className="market-section pricing">
      <Reveal className="pricing-heading">
        <h2>Empieza gratis.<br /><i>Crece a tu ritmo.</i></h2>
        <p>Publicar siempre es gratis. Si necesitas más herramientas, elige las que tengan sentido para tu negocio.</p>
      </Reveal>
      <div className="price-grid">
        <Reveal as="article" className="price-wrap"><Card padding="none" className="price-card">
          <h3>Gratis</h3>
          <div className="price">US$ 0 <small>para siempre</small></div>
          <p>Para empezar a publicar.</p>
          <ul className="feature-list"><li>Publicaciones sin límite</li><li>Perfil con mapa, lista y código QR</li><li>Los números de cada propiedad</li><li>Si eres asesor, hasta 1 propietario al mes que solicita ayuda</li></ul>
          <PublishCta unstyled className={`${BTN_OUTLINE} ${WRAP}`}>Empezar gratis</PublishCta>
        </Card></Reveal>
        <Reveal as="article" className="price-wrap"><Card padding="none" className="price-card primary-plan border-2! border-secondary!">
          <h3>Negocio</h3>
          <div className="price">{formatUsd(PRICES.negocio)} <small>al mes · {approxSoles(PRICES.negocio)}</small></div>
          <p>Incluye 1 asesor · {formatUsd(PRICES.extra)} por asesor adicional al mes ({approxSoles(PRICES.extra)}).</p>
          <ul className="feature-list"><li>Todo lo de Gratis</li><li>Tu equipo y propiedades en un solo panel</li><li>Analítica de toda tu cartera e informes</li><li>Edición masiva de propiedades</li><li>Hasta 5 propietarios que piden ayuda para todo el equipo, según disponibilidad</li></ul>
          <Link className={`${BTN_MAIN} ${WRAP}`} to="/app/inmobiliaria/crear">Activar Negocio</Link>
        </Card></Reveal>
        <Reveal as="article" className="price-wrap"><Card padding="none" className="price-card">
          <h3>Asistente IA</h3>
          <div className="price">{formatUsd(PRICES.asistente)} <small>por asesor al mes · {approxSoles(PRICES.asistente)}</small></div>
          <p>Complemento de Negocio que puedes activar por asesor.</p>
          <ul className="feature-list"><li>Responde por WhatsApp Business</li><li>Agenda visitas en tu calendario</li><li>Te avisa cuando necesitan de ti</li><li>Hasta 950 mensajes al mes por asesor</li></ul>
          <Link className={`${BTN_OUTLINE} ${WRAP}`} to="/app/asistente">Agregar Asistente IA</Link>
        </Card></Reveal>
      </div>
      <div className="price-note">IGV incluido. Se cobra en dólares con tarjeta; los soles son solo una referencia. Cancela Negocio o Asistente IA cuando quieras.</div>
      <Reveal className="calc-wrap"><Card padding="none" className="calculator">
        <div><h3>¿Cuánto costaría para tu equipo?</h3><p>Ajusta el número de asesores y decide cuántos usarían Asistente&nbsp;IA.</p></div>
        <div className="calc-controls">
          <Stepper id="team-count" label="Asesores en Negocio" value={seats} onChange={(d) => change(d, 0)} />
          <Stepper id="ai-count" label="Con Asistente IA" value={ai} onChange={(d) => change(0, d)} />
        </div>
        <div className="calc-total"><span>Total mensual estimado</span><strong id="monthly" aria-live="polite">{formatUsd(total)}</strong><small>IGV incluido · {approxSoles(total)}</small></div>
      </Card></Reveal>
      <Reveal className="calc-wrap"><Card padding="none" className="boost">
        <div className="gold-pin">★</div>
        <div><h3>Destaca una propiedad cuando lo necesites.</h3><p>Un pin dorado y la etiqueta Destacado en las listas durante 30 días. Sin renovación automática.</p></div>
        <div><strong>{formatUsd(4.99)}</strong><small>{approxSoles(4.99)} · Un solo pago · IGV incluido</small></div>
        <ViewButton view="w-boost" label="Destacar una propiedad" className={BTN_OUTLINE}>Ver cómo funciona</ViewButton>
      </Card></Reveal>
    </section>
  )
}

export function OpenMarketSection() {
  return (
    <section className="market-section neutral">
      <Reveal>
        <h2>Un mercado abierto.<br /><i>Tu negocio sigue siendo tuyo.</i></h2>
        <p>Oqupa es una plataforma de software. No somos una inmobiliaria, no representamos a compradores ni vendedores, y no intervenimos en sus negociaciones. Las personas eligen con quién trabajar.</p>
        <div className="neutral-actions"><a className={BTN_PUBLISH} href="#explorar">Explorar propiedades</a><a className={BTN_ON_GREEN} href="#planes">Conocer los planes</a></div>
      </Reveal>
    </section>
  )
}

export function LandingFooter() {
  const ref = useRef<HTMLElement>(null)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    return createFooterSurprise(el, '/landing/footer-models/', {
      document, window, matchMedia: (q) => matchMedia(q), Image, performance,
      requestAnimationFrame: (f) => requestAnimationFrame(f), cancelAnimationFrame: (i) => cancelAnimationFrame(i), random: Math.random,
    })
  }, [])
  return (
    <footer className="market-footer" ref={ref}>
      <div className="footer-grid">
        <div><a href="#inicio" className="brand"><img src={logo} alt="Oqupa" /></a><p>El hogar del mercado inmobiliario.</p><p>Hecho en Perú.</p></div>
        <div><h4>El mercado</h4><a href="#explorar">Propiedades</a><a href="#directorio">Tu marca</a><a href="#publicar">Publicar gratis</a><Link to="/guardados">Guardados</Link></div>
        <div><h4>Tu negocio</h4><a href="#pro">Negocio</a><a href="#analitica">Analítica</a><a href="#asistente">Asistente IA</a><a href="#ia">Conexiones de IA</a><a href="#planes">Planes</a></div>
        <div><h4>Información</h4><Link to="/privacy">Privacidad</Link><Link to="/terms">Términos y condiciones</Link><Link to="/reportar">Reportar</Link><a href="mailto:admin@oqupa.com">Contacto</a></div>
      </div>
      <div className="footer-bottom"><span>© Oqupa 2026</span><a href="#inicio">Volver arriba ↑</a></div>
    </footer>
  )
}

export default function NewLanding() {
  useDocumentMeta({
    title: 'Oqupa · El hogar del mercado inmobiliario',
    description: 'Encuentra propiedades de distintas inmobiliarias, asesores y propietarios en un solo lugar.',
    url: 'https://oqupa.com',
  })
  const [motion, setMotion] = useState(false)
  useEffect(() => { setMotion(!reduced()) }, [])
  return (
    <div className="nl" data-testid="new-landing">
      <ImageViewerProvider>
        <div className={motion ? 'motion-ready' : ''}>
          <LandingHero />
          <ExplorerSection />
          <BrandSection />
          <BusinessSection />
          <AnalyticsSection />
          <MobileSection />
          <AssistantSection />
          <ConnectionsSection />
          <OwnersSection />
          <PlansSection />
          <OpenMarketSection />
          <LandingFooter />
        </div>
      </ImageViewerProvider>
    </div>
  )
}
