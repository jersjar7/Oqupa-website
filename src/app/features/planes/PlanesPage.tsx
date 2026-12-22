// NEG-27 — Planes on oqupa.com (concept F1 / J1, Web PDF p.315).
// Prices are the PAY-01 catalogue's (US$ 9.99 / 2.99 / 5.99), every total with
// IGV inside (ADR-077): no tax line is added on top. "aprox. S/." is PAY-06's
// component, read from the one stored daily rate. Behind `negocioBilling`:
// a page that sells Negocio only exists when Negocio can be bought.
import { Link } from 'react-router-dom'
import { useDocumentMeta } from '@/hooks/useDocumentMeta'
import { useCapabilitySwitchState } from '@/lib/capabilitySwitches'
import { useAuthStore } from '@/stores/authStore'
import { ApproxSoles } from '@/components/pricing/ApproxSoles'
import NotFoundPage from '@/pages/NotFoundPage'
import { ASISTENTE_CENTS, EXTRA_ASESOR_CENTS, NEGOCIO_CENTS } from '@/lib/negocioPrices'

export const PLANES_SWITCH = 'negocioBilling'
// US$ cents: src/lib/negocioPrices.ts (shared with the locked Negocio pages, PRO-15).

const GRATIS_LINES = [
  'Publica sin límite',
  'Tu perfil con mapa, lista y QR',
  'Los números de cada propiedad',
  'Si eres asesor, 1 dueño al mes que pide asesor',
]
const NEGOCIO_LINES = [
  'Hasta 5 dueños al mes que piden asesor, para todo tu equipo',
  'Todo tu equipo en una sola página',
  'Los números de toda tu cuenta: qué casas atraen y desde dónde',
  'Edita muchas propiedades en segundos',
  'Todo lo de Gratis',
]
const ASISTENTE_LINES = ['Agenda visitas en tu calendario', 'Te avisa en la app cuando te necesitan', 'Hasta 950 mensajes al mes']

function Check() {
  return (
    <svg aria-hidden="true" viewBox="0 0 20 20" className="mt-0.5 h-4 w-4 shrink-0 text-secondary" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 10.5l4 4 8-9" />
    </svg>
  )
}

function Lines({ items }: { items: string[] }) {
  return (
    <ul className="mt-5 space-y-2.5">
      {items.map((t) => (
        <li key={t} className="flex gap-2.5 font-sans text-sm font-normal leading-snug text-text-primary">
          <Check />
          <span>{t}</span>
        </li>
      ))}
    </ul>
  )
}

const CARD = 'relative flex flex-col rounded-2xl border-2 border-transparent bg-white p-6 shadow-[0_2px_16px_rgba(0,0,0,0.06)]'
const NAME = 'font-serif text-[22px] font-normal text-text-primary'
const PRICE = 'whitespace-nowrap font-serif text-[36px] xl:text-[40px] font-normal leading-none text-secondary'
const UNIT = 'text-pretty font-sans text-sm font-normal text-text-secondary'
const BTN = 'flex min-h-[48px] w-full items-center justify-center rounded-full px-5 font-sans text-sm font-bold uppercase tracking-[1px]'

export default function PlanesPage() {
  const on = useCapabilitySwitchState(PLANES_SWITCH)
  const user = useAuthStore((s) => s.user)
  useDocumentMeta({
    title: 'Planes - Oqupa',
    description: 'Publicar siempre es gratis. Un solo precio para todos: el que ves es el que pagas, con IGV incluido.',
    url: 'https://oqupa.com/planes',
  })
  if (on === 'loading') return null
  if (!on) return <NotFoundPage />

  return (
    <main className="bg-cream px-4 pb-24 pt-24 sm:px-6 sm:pt-28">
      <div className="mx-auto max-w-6xl">
        <header className="text-center">
          <p className="font-sans text-xs font-medium uppercase tracking-[0.12em] text-secondary">Para inmobiliarias y asesores</p>
          <h1 className="mt-2 font-serif text-[28px] font-normal leading-tight text-text-primary md:text-[36px]">
            Más clientes, sin dejar a ninguno esperando
          </h1>
          <p className="mx-auto mt-3 max-w-xl font-sans text-sm font-normal text-text-secondary">
            Publicar siempre es gratis. Un solo precio para todos: el que ves es el que pagas, con IGV incluido.
          </p>
        </header>

        <div className="mt-10 grid grid-cols-1 gap-6 lg:grid-cols-3 lg:items-stretch">
          <section className={CARD} data-testid="plan-gratis" aria-labelledby="plan-gratis-name">
            <h2 id="plan-gratis-name" className={NAME}>Gratis</h2>
            <p className="mt-2 flex items-baseline gap-2">
              <span className={PRICE}>US$ 0</span>
              <span className={UNIT}>para siempre</span>
            </p>
            <p className="mt-2 font-sans text-sm font-normal text-text-primary">Para empezar a publicar</p>
            <Lines items={GRATIS_LINES} />
            <div className="mt-auto pt-6">
              {user && (
                <span aria-disabled="true" className={`${BTN} border border-separator bg-white text-text-primary`}>
                  Tu plan actual
                </span>
              )}
            </div>
          </section>

          <section className={CARD} data-testid="plan-negocio" aria-labelledby="plan-negocio-name">
            <h2 id="plan-negocio-name" className={NAME}>Negocio</h2>
            <p className="mt-2 flex items-baseline gap-2">
              <span className={PRICE}>US$ 9.99</span>
              <span className={UNIT}>al mes</span>
            </p>
            <p className={`mt-2 ${UNIT}`}>
              IGV incluido <ApproxSoles usdCents={NEGOCIO_CENTS} /> al mes
            </p>
            <p className="mt-2 font-sans text-sm font-normal leading-snug text-text-primary">
              Incluye 1 asesor · + US$ 2.99 <ApproxSoles usdCents={EXTRA_ASESOR_CENTS} /> por asesor adicional, IGV incluido
            </p>
            <Lines items={NEGOCIO_LINES} />
            <div className="mt-auto pt-6">
              <Link to="/negocio/activar" className={`${BTN} bg-secondary text-white hover:bg-secondary-hover`}>
                Activar Negocio
              </Link>
              <p className="mt-2 text-center font-sans text-xs font-normal text-text-secondary">Cancela cuando quieras.</p>
            </div>
          </section>

          <section className={`${CARD} !border-secondary`} data-testid="plan-asistente" aria-labelledby="plan-asistente-name">
            <span className="absolute -top-3 right-4 rounded-full bg-accent px-3 py-1 font-sans text-xs font-bold uppercase tracking-[0.5px] text-text-primary">Nuevo</span>
            <h2 id="plan-asistente-name" className={NAME}>Asistente</h2>
            <p className="mt-2 flex items-baseline gap-2">
              <span className={PRICE}>US$ 5.99</span>
              <span className={UNIT}>por asesor al mes</span>
            </p>
            <p className={`mt-2 ${UNIT}`}>
              IGV incluido <ApproxSoles usdCents={ASISTENTE_CENTS} /> por asesor al mes
            </p>
            <p className="mt-2 text-balance font-sans text-sm font-normal leading-snug text-text-primary">Se suma a Negocio, para cada asesor que lo quiera</p>
            <p className="mt-4 flex gap-2.5 rounded-xl bg-green-soft px-3 py-3 font-sans text-sm font-medium leading-snug text-green-d">
              <svg aria-hidden="true" viewBox="0 0 24 24" className="mt-0.5 h-4 w-4 shrink-0" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8L12 3zM19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8L19 15z" />
              </svg>
              <span>Responde a tus compradores por tu WhatsApp Business, a cualquier hora</span>
            </p>
            <Lines items={ASISTENTE_LINES} />
            <div className="mt-auto pt-6">
              <Link to="/app/asistente" className={`${BTN} border border-secondary bg-white text-secondary hover:bg-green-soft`}>
                Agregar la asistente
              </Link>
              <p className="mt-2 text-center font-sans text-xs font-normal text-text-secondary">Cancela cuando quieras.</p>
            </div>
          </section>
        </div>

        <p className="mx-auto mt-8 max-w-3xl text-center font-sans text-xs font-normal text-text-secondary">
          Se cobra en dólares con tarjeta. Los soles son solo una referencia. Si compras con RUC, el RUC va en tu recibo y el precio es el mismo.
        </p>
      </div>
    </main>
  )
}
