import { useMemo, useState, type ReactNode } from 'react'
import UsuariosPanel from './UsuariosPanel'
import GanchosPanel from './GanchosPanel'
import AsistentePanel from './AsistentePanel'
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { DashboardSeries, SeriesListing } from '@/hooks/useDashboardSeries'
import {
  inRange,
  rangePoints,
  rangeStat,
  rankBy,
  shortDay,
  type DailySeries,
  type RangeKey,
  type SeriesKind,
  type Stat,
} from '../lib/series'
import { summarizeCloses } from '../lib/closes'
import { contactsThisWeek, costPerContactThisWeek, durationWords, percent, weekWindow } from '../lib/headline'
import {
  changeWords,
  checkpointDate,
  latestComplete,
  monthChange,
  monthName,
  type Change as MonthChange,
  type Checkpoint,
  type CheckpointKey,
} from '../lib/checkpoint'

// Same brand pair as the rest of the page: warm for supply and money, cool for
// demand. The dashboard has no dark mode, like the rest of the site.
const SUPPLY = '#F47843'
const DEMAND = '#3A6A55'
const GRID = '#EFE8DF'
const AXIS = '#737373'

type ChartTabKey = 'checkpoint' | 'resumen' | 'buscadores' | 'oferta' | 'cierres' | 'dinero' | 'negocio' | 'publicidad' | 'ganchos'
type TabKey = ChartTabKey | 'asistente' | 'usuarios'

const TABS: Array<{ key: ChartTabKey; label: string; question: string }> = [
  { key: 'checkpoint', label: 'Punto de control', question: '¿Seguimos? Tres números, mes a mes' },
  { key: 'resumen', label: 'Resumen', question: '¿Cómo va Oqupa?' },
  { key: 'buscadores', label: 'Buscadores', question: '¿Llegan personas buscando, y escriben?' },
  { key: 'oferta', label: 'Oferta', question: '¿Qué se publica, dónde, y recibe contactos?' },
  { key: 'cierres', label: 'Cierres', question: '¿Se vende y se alquila gracias a Oqupa?' },
  { key: 'dinero', label: 'Dinero', question: '¿Alguien paga por un boost?' },
  // AN-05: the Negocio side — inmobiliarias, places, US$ money, la asistente, leads, visits, AI connections.
  { key: 'negocio', label: 'Negocio', question: '¿Cómo va Negocio? Inmobiliarias, plazas y dólares' },
  { key: 'publicidad', label: 'Publicidad', question: '¿Lo que gastamos en anuncios trae gente?' },
  // AN-05a: the hooks week by week (platform spec 04 §7).
  { key: 'ganchos', label: 'Ganchos', question: '¿Se usan los ganchos? Semana a semana' },
]

/**
 * Every active owner's WhatsApp number (ADR-063). Only for the 'contacts' area
 * (Jerson, Branko) — being on Números is not enough. Hiding the tab is for the
 * screen; the server refuses everyone else on its own.
 */
/**
 * La asistente's daily report (AS-10, 06 §17): blocks, refusals, cost per
 * asesor. Read from Firestore only when opened; not remembered as the tab to
 * reopen, so opening Números reads nothing extra.
 */
const ASISTENTE_TAB = { key: 'asistente' as const, label: 'Asistente', question: '¿Cómo respondió la asistente ayer, y cuánto costó?' }

const USUARIOS_TAB = { key: 'usuarios' as const, label: 'Usuarios', question: '¿A quién llamamos para preguntar qué hacer?' }

const RANGES: Array<{ key: RangeKey; label: string; words: string }> = [
  { key: '7', label: '7 días', words: 'últimos 7 días' },
  { key: '30', label: '30 días', words: 'últimos 30 días' },
  { key: '90', label: '90 días', words: 'últimos 90 días' },
  { key: 'all', label: 'Todo', words: 'desde el inicio' },
]

const STORAGE_KEY = 'oqupa:numeros-view'

function loadView(): { tab: TabKey; range: RangeKey } {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') as { tab?: TabKey; range?: RangeKey }
    return {
      // Never reopens on Usuarios: that tab fetches every owner's number and logs
      // an opening, so it happens only when someone taps it (hostile review
      // 2026-11-28). Only chart tabs are remembered.
      tab: TABS.some((t) => t.key === saved.tab) ? (saved.tab as TabKey) : 'resumen',
      range: RANGES.some((r) => r.key === saved.range) ? (saved.range as RangeKey) : '30',
    }
  } catch {
    return { tab: 'resumen', range: '30' }
  }
}

// ─── Formatting ─────────────────────────────────────────────────────────────

const num = (v: number | null, digits = 0) =>
  v === null ? '—' : v.toLocaleString('es-PE', { minimumFractionDigits: digits, maximumFractionDigits: digits })

function Change({ stat, digits = 0, prefix = '' }: { stat: Stat; digits?: number; prefix?: string }) {
  if (stat.value === null || stat.previous === null) return null
  const diff = stat.value - stat.previous
  if (Math.abs(diff) < 1e-9) return <>igual que el periodo anterior</>
  return (
    <>
      <span className={`font-bold ${diff > 0 ? 'text-secondary' : 'text-error'}`}>
        {diff > 0 ? '↑' : '↓'} {prefix}
        {num(Math.abs(diff), digits)}
      </span>{' '}
      vs periodo anterior ({prefix}
      {num(stat.previous, digits)})
    </>
  )
}

// ─── Building blocks ────────────────────────────────────────────────────────

function Source({ estimated }: { estimated?: boolean }) {
  return (
    <span
      className={`ml-1.5 rounded px-1.5 py-px align-[1px] font-sans text-[10px] font-bold uppercase tracking-wide ${
        estimated ? 'bg-primary/10 text-primary' : 'bg-secondary/10 text-secondary'
      }`}
    >
      {estimated ? 'estimado' : 'medido'}
    </span>
  )
}

interface GlanceItem {
  label: string
  value: string
  detail?: ReactNode
}

/** The one card per tab: the numbers to take in at a glance. */
function Glance({ items, footnote }: { items: GlanceItem[]; footnote?: ReactNode }) {
  return (
    <>
      <div className="grid grid-cols-2 gap-x-6 gap-y-5 rounded-2xl border border-border bg-white p-5 shadow-light sm:grid-cols-3 lg:grid-cols-[repeat(auto-fit,minmax(150px,1fr))]">
        {items.map((item) => (
          <div key={item.label} className="flex flex-col gap-0.5">
            <span className="font-sans text-[11px] font-medium uppercase tracking-wider text-text-secondary">
              {item.label}
            </span>
            <span className="font-serif text-[28px] leading-tight tabular-nums text-text-primary">{item.value}</span>
            {item.detail && <span className="font-sans text-xs text-text-secondary">{item.detail}</span>}
          </div>
        ))}
      </div>
      {footnote && <p className="mt-3 font-sans text-sm text-text-primary">{footnote}</p>}
    </>
  )
}

function Section({ title, note, estimated, children }: {
  title: string
  note: ReactNode
  estimated?: boolean
  children: ReactNode
}) {
  return (
    <section className="border-t border-border pb-5 pt-4">
      <h3 className="font-sans text-[11px] font-medium uppercase tracking-wider text-text-secondary">
        {title}
        <Source estimated={estimated} />
      </h3>
      <p className="mb-2 mt-0.5 font-sans text-xs text-text-tertiary">{note}</p>
      {children}
    </section>
  )
}

function Trend({ series, kind = 'sum', color = DEMAND, range, today, prefix = '', digits }: {
  series: DailySeries
  kind?: SeriesKind
  color?: string
  range: RangeKey
  today: string
  prefix?: string
  digits?: number
}) {
  const { points, bucketDays } = useMemo(() => rangePoints(series, kind, range, today), [series, kind, range, today])
  const shown = digits ?? (kind === 'avg' || prefix ? 1 : 0)
  const data = points.map((p) => ({ day: shortDay(p.day), value: p.value }))
  return (
    <div className="h-44 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: -12 }}>
          <CartesianGrid stroke={GRID} vertical={false} />
          <XAxis dataKey="day" stroke={AXIS} fontSize={11} tickLine={false} axisLine={{ stroke: GRID }} minTickGap={28} />
          <YAxis stroke={AXIS} fontSize={11} tickLine={false} axisLine={false} allowDecimals={kind === 'avg' || Boolean(prefix)} width={48} />
          <Tooltip
            contentStyle={{ borderRadius: 12, border: `1px solid ${GRID}`, fontSize: 12 }}
            labelFormatter={(label) => (bucketDays === 7 ? `Semana al ${label}` : String(label))}
            formatter={(v) => [`${prefix}${num(Number(v), shown)}`, kind === 'avg' ? 'Por día' : 'Total']}
          />
          <Area
            type="monotone"
            dataKey="value"
            stroke={color}
            strokeWidth={2}
            fill={color}
            fillOpacity={0.12}
            connectNulls={false}
            dot={false}
            activeDot={{ r: 4 }}
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  )
}

function Ranked({ rows, color = DEMAND, format = (v: number) => num(v) }: {
  rows: Array<[string, number]>
  color?: string
  format?: (v: number) => string
}) {
  if (rows.length === 0) return <p className="font-sans text-sm text-text-secondary">Nada en este periodo.</p>
  const max = Math.max(...rows.map((r) => r[1]))
  return (
    <div className="flex flex-col gap-2">
      {rows.map(([label, value]) => (
        <div key={label} className="grid grid-cols-[120px_1fr_56px] items-center gap-3 font-sans text-[13px]">
          <span className="truncate">{label}</span>
          <span className="h-2 overflow-hidden rounded bg-background-secondary">
            <span className="block h-full rounded" style={{ width: `${Math.max(3, (value / max) * 100)}%`, background: color }} />
          </span>
          <span className="text-right font-medium tabular-nums">{format(value)}</span>
        </div>
      ))}
    </div>
  )
}

const Charts = ({ children }: { children: ReactNode }) => (
  <div className="mt-7 grid grid-cols-1 gap-x-10 lg:grid-cols-2">{children}</div>
)

const NoAnalytics = () => (
  <p className="font-sans text-sm text-text-secondary">Sin datos de Google Analytics en este entorno.</p>
)

// ─── Tabs ───────────────────────────────────────────────────────────────────

interface TabProps {
  data: DashboardSeries
  range: RangeKey
}

function useActiveListings(listings: SeriesListing[]) {
  return useMemo(() => {
    const active = listings.filter((l) => l.active)
    return { active, neverContacted: active.filter((l) => !l.contacted).length, neverViewed: active.filter((l) => !l.viewed).length }
  }, [listings])
}

function Resumen({ data, range }: TabProps) {
  const { series: s, analytics: ga, today } = data
  const { active, neverContacted } = useActiveListings(data.listings)
  const contacts = rangeStat(s.contactsReal, 'sum', range, today)
  const installs = ga ? rangeStat(ga.installs, 'sum', range, today) : null
  const web = ga ? rangeStat(ga.webUsers, 'avg', range, today) : null
  const accounts = rangeStat(s.accountsNew, 'sum', range, today)
  const listings = rangeStat(s.activeListings, 'level', range, today)
  const spend = rangeStat(s.spendUSD, 'sum', range, today)
  return (
    <>
      <Glance
        items={[
          { label: 'Contactos reales', value: num(contacts.value), detail: <Change stat={contacts} /> },
          { label: 'Instalaciones', value: num(installs?.value ?? null), detail: installs && <Change stat={installs} /> },
          { label: 'Visitantes web por día', value: num(web?.value ?? null, 1), detail: web && <Change stat={web} digits={1} /> },
          { label: 'Cuentas nuevas', value: num(accounts.value), detail: <Change stat={accounts} /> },
          { label: 'Listados activos', value: num(active.length), detail: <Change stat={listings} /> },
          { label: 'Gasto en Meta', value: `$${num(spend.value, 2)}`, detail: <Change stat={spend} digits={2} prefix="$" /> },
        ]}
        footnote={
          <>
            <b>Para mirar:</b> {neverContacted} de los {active.length} listados activos nunca recibieron un contacto.
          </>
        }
      />
      <Charts>
        <Section title="Contactos reales" note={`Números de WhatsApp desbloqueados por personas fuera del equipo. Registro desde el ${shortDay(data.since.contactLog ?? today)}.`}>
          <Trend series={s.contactsReal} range={range} today={today} />
        </Section>
        <Section title="Instalaciones" note="Primera apertura de la app, Android + iPhone, invitados incluidos.">
          {ga ? <Trend series={ga.installs} range={range} today={today} /> : <NoAnalytics />}
        </Section>
        {/* Jerson 2026-11-09: Javier waited since May for a code Google kept refusing. */}
        <Section
          title="Personas a las que no les llegó el código SMS"
          note={`Google no envió el código o tocaron «¿No te llegó?». Cada persona cuenta una vez por día; sin el equipo. ${data.since.phoneStepFailures ? `Registro desde el ${shortDay(data.since.phoneStepFailures)}.` : 'Sin registros todavía.'}`}
        >
          <Trend series={s.smsFailedPeople ?? {}} range={range} today={today} color={SUPPLY} />
        </Section>
      </Charts>
    </>
  )
}

function Buscadores({ data, range }: TabProps) {
  const { series: s, analytics: ga, today } = data
  const views = rangeStat(s.views, 'sum', range, today)
  const contacts = rangeStat(s.contactsReal, 'sum', range, today)
  const app = ga ? rangeStat(ga.appUsers, 'avg', range, today) : null
  const uninstalls = ga ? rangeStat(ga.uninstalls, 'sum', range, today) : null
  const per100 = views.value ? ((contacts.value ?? 0) / views.value) * 100 : null
  return (
    <>
      <Glance
        items={[
          { label: 'Veces que abrieron un anuncio', value: num(views.value), detail: <Change stat={views} /> },
          { label: 'Contactos reales', value: num(contacts.value), detail: <Change stat={contacts} /> },
          { label: 'Contactos por cada 100 veces que abrieron un anuncio', value: num(per100, 1), detail: 'en el periodo' },
          { label: 'Usuarios de la app por día', value: num(app?.value ?? null, 1), detail: app && <Change stat={app} digits={1} /> },
          { label: 'Desinstalaciones (Android)', value: num(uninstalls?.value ?? null), detail: uninstalls && <Change stat={uninstalls} /> },
        ]}
      />
      <Charts>
        <Section title="Veces que abrieron un anuncio" note="App + web. La misma persona cuenta otra vez después de 1 hora.">
          <Trend series={s.views} range={range} today={today} />
        </Section>
        <Section title="Contactos reales" note="Sin las cuentas del equipo.">
          <Trend series={s.contactsReal} range={range} today={today} color={SUPPLY} />
        </Section>
        <Section title="Visitantes de la web por día" note="Personas distintas cada día en oqupa.com.">
          {ga ? <Trend series={ga.webUsers} kind="avg" range={range} today={today} /> : <NoAnalytics />}
        </Section>
        <Section title="Usuarios de la app por día" note="Android + iPhone.">
          {ga ? <Trend series={ga.appUsers} kind="avg" range={range} today={today} /> : <NoAnalytics />}
        </Section>
        <Section title="Desinstalaciones" note="Solo Android: iPhone no informa este dato.">
          {ga ? <Trend series={ga.uninstalls} range={range} today={today} color={SUPPLY} /> : <NoAnalytics />}
        </Section>
      </Charts>
    </>
  )
}

function Oferta({ data, range }: TabProps) {
  const { series: s, today } = data
  const { active, neverContacted, neverViewed } = useActiveListings(data.listings)
  const level = rangeStat(s.activeListings, 'level', range, today)
  const published = data.listings.filter((l) => inRange(l.day, range, today))
  const words = RANGES.find((r) => r.key === range)?.words ?? ''
  return (
    <>
      <Glance
        items={[
          { label: 'Listados activos hoy', value: num(active.length), detail: <Change stat={level} /> },
          { label: 'Publicados en el periodo', value: num(published.length), detail: words },
          {
            label: 'Activos nunca contactados',
            value: num(neverContacted),
            detail: active.length ? `${Math.round((neverContacted / active.length) * 100)} % de los activos` : undefined,
          },
          { label: 'Activos que nadie abrió', value: num(neverViewed), detail: 'ni una vez' },
        ]}
      />
      <Charts>
        <Section title="Listados activos" note="Total al final de cada día o semana.">
          <Trend series={s.activeListings} kind="level" range={range} today={today} color={SUPPLY} />
        </Section>
        <Section title="Publicados por distrito" note={`Listados publicados, ${words}. Nombres unificados aunque estén escritos distinto.`}>
          <Ranked rows={rankBy(published, (l) => l.district)} color={SUPPLY} />
        </Section>
        <Section title="Publicados por tipo" note={words}>
          <Ranked rows={rankBy(published, (l) => l.type)} />
        </Section>
        <Section title="Venta o alquiler" note={words}>
          <Ranked
            rows={rankBy(published, (l) => (l.operation === 'venta' ? 'Venta' : l.operation === 'alquiler' ? 'Alquiler' : null))}
            color={SUPPLY}
          />
        </Section>
      </Charts>
    </>
  )
}

function Cierres({ data, range }: TabProps) {
  const closed = data.closed ?? { sold: 0, rented: 0 }
  const { answered, viaOqupa, channels, comments, commentsHidden } = summarizeCloses(data.closeSurveys, data.closeCounts, range, data.today)
  const yes = viaOqupa.find(([label]) => label === 'Sí')?.[1] ?? 0
  const words = RANGES.find((r) => r.key === range)?.words ?? ''
  return (
    <>
      <Glance
        items={[
          { label: 'Vendidos ahora', value: num(closed.sold), detail: 'al cierre de anoche' },
          { label: 'Alquilados ahora', value: num(closed.rented), detail: 'al cierre de anoche' },
          { label: 'Respuestas', value: num(answered), detail: words },
          {
            label: 'Gracias a Oqupa',
            value: num(yes),
            detail: answered ? `${Math.round((yes / answered) * 100)} % de las respuestas` : undefined,
          },
        ]}
        footnote="Se pregunta justo después de marcar Vendido o Alquilado, en la web y en la app. Un listado que vuelve a publicarse deja de contar como vendido o alquilado; su respuesta se queda."
      />
      <Charts>
        <Section title="¿Gracias a Oqupa?" note={words}>
          <Ranked rows={viaOqupa} color={SUPPLY} />
        </Section>
        <Section title="Dónde, si no fue Oqupa" note={words}>
          <Ranked rows={channels} />
        </Section>
      </Charts>
      <Section title="Comentarios" note={`Lo que nos dijeron, ${words}. Texto libre: puede incluir datos personales — no lo compartas fuera del equipo.`}>
        {comments.length === 0 ? (
          <p className="font-sans text-sm text-text-secondary">Nada en este periodo.</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {comments.map((c, i) => (
              <li key={i} className="rounded-xl border border-border bg-white p-4">
                <p className="font-serif text-xs font-light italic text-text-secondary">
                  {c.day} · {c.outcome} · {c.answer}
                </p>
                <p className="mt-1 whitespace-pre-line font-sans text-sm text-text-primary">{c.text}</p>
              </li>
            ))}
          </ul>
        )}
        {commentsHidden > 0 && (
          <p className="mt-3 font-serif text-xs font-light italic text-text-secondary">
            {commentsHidden} comentario{commentsHidden !== 1 ? 's' : ''} más no cabe{commentsHidden !== 1 ? 'n' : ''} en esta página. Pídeselos a Claude.
          </p>
        )}
      </Section>
    </>
  )
}

function Dinero({ data, range }: TabProps) {
  const { series: s, today } = data
  const revenue = rangeStat(s.revenuePEN, 'sum', range, today)
  const started = rangeStat(s.checkoutsStarted, 'sum', range, today)
  const paid = rangeStat(s.checkoutsPaid, 'sum', range, today)
  const refunds = rangeStat(s.refundsPEN ?? {}, 'sum', range, today)
  const refundsCount = rangeStat(s.refundsCount ?? {}, 'sum', range, today)
  const refundN = refundsCount.value ?? 0
  return (
    <>
      <Glance
        items={[
          { label: 'Ingresos por boost', value: `S/. ${num(revenue.value, 2)}`, detail: 'lo pagado, el día que se pagó; sin el equipo' },
          { label: 'Empezaron a pagar', value: num(started.value), detail: <Change stat={started} /> },
          { label: 'Terminaron de pagar', value: num(paid.value), detail: <Change stat={paid} /> },
          { label: 'Reembolsos', value: `S/. ${num(refunds.value ?? 0, 2)}`, detail: `${refundN} reembolso${refundN === 1 ? '' : 's'}, el día que se devolvió` },
        ]}
        footnote="Cuántos ven la oferta de boost y en qué paso abandonan el pago llega con el plan de métricas."
      />
      <Charts>
        <Section title="Pagos de boost abiertos" note="Personas fuera del equipo que empezaron a pagar.">
          <Trend series={s.checkoutsStarted} range={range} today={today} color={SUPPLY} />
        </Section>
        <Section title="Ingresos por boost" note="Soles cobrados, sin pagos del equipo.">
          <Trend series={s.revenuePEN} range={range} today={today} color={SUPPLY} prefix="S/ " digits={2} />
        </Section>
        <Section title="Reembolsos" note="Soles devueltos (completos y parciales), el día que se devolvieron.">
          <Trend series={s.refundsPEN ?? {}} range={range} today={today} color={SUPPLY} prefix="S/ " digits={2} />
        </Section>
      </Charts>
    </>
  )
}

const usd = (v: number | null) => (v === null ? '—' : `US$ ${num(v, 2)}`)

/** Numbers of one series over the range; 0 when the series has nothing. */
const sumIn = (series: DailySeries, range: RangeKey, today: string) => rangeStat(series, 'sum', range, today).value ?? 0

function Negocio({ data, range }: TabProps) {
  const n = data.negocio
  if (!n) {
    return (
      <p className="font-sans text-sm text-text-secondary">
        Aún no hay números de Negocio. Aparecen después de la actualización de esta noche.
      </p>
    )
  }
  const { series: s, today } = n
  const words = RANGES.find((r) => r.key === range)?.words ?? ''
  const charged = sumIn(s.revenueNegocioUSD, range, today) + sumIn(s.revenueDestacarUSD, range, today)
  const refunded = sumIn(s.refundsNegocioUSD, range, today) + sumIn(s.refundsDestacarUSD, range, today)
  const leads = rangeStat(s.leadsNew, 'sum', range, today)
  const visits = rangeStat(s.visitsBooked, 'sum', range, today)
  const providers: Array<[string, number]> = [
    ['Claude', n.aiConnections.byProvider.claude],
    ['ChatGPT', n.aiConnections.byProvider.chatgpt],
    ['Otras', n.aiConnections.byProvider.other],
  ]
  const states: Array<[string, number]> = [
    ['Activas', n.aiConnections.byStatus.active ?? 0],
    ['En pausa', n.aiConnections.byStatus.paused ?? 0],
    ['Por reconectar', n.aiConnections.byStatus.reauth_needed ?? 0],
    ['Vencidas', n.aiConnections.byStatus.expired ?? 0],
    ['Desconectadas', (n.aiConnections.byStatus.revoked ?? 0) + (n.aiConnections.byStatus.role_changed ?? 0) + (n.aiConnections.byStatus.suspended ?? 0)],
  ]
  const monthsShown = [...n.months].reverse().filter((m, i) => i < 3 || m.invoices > 0 || m.destacarUSD > 0 || m.refundsUSD > 0)
  return (
    <>
      <Glance
        items={[
          { label: 'Inmobiliarias con plan', value: num(n.inmobiliarias.withPlan), detail: `de ${num(n.inmobiliarias.open)} abiertas` },
          { label: 'Plazas pagadas', value: num(n.seats.paid), detail: `${num(n.seats.used)} en uso` },
          { label: 'Con la asistente', value: num(n.seats.asistente), detail: 'plazas con la asistente' },
          { label: 'Cobrado', value: usd(charged), detail: `${words}; reembolsos ${usd(refunded)}` },
          { label: 'Contactos nuevos', value: num(leads.value), detail: <Change stat={leads} /> },
          { label: 'Visitas agendadas', value: num(visits.value), detail: <Change stat={visits} /> },
          { label: 'IA conectadas', value: num(n.aiConnections.active), detail: `de ${num(n.aiConnections.total)}; ${num(n.aiConnections.usedLastWeek)} la usaron esta semana` },
        ]}
        footnote={
          n.inmobiliarias.pastDue > 0
            ? `${n.inmobiliarias.pastDue} inmobiliaria${n.inmobiliarias.pastDue === 1 ? '' : 's'} con un pago fallido, aún dentro de su plazo.`
            : undefined
        }
      />
      <Section title="Dólares por mes" note="Lo cobrado por Negocio y por Destacar, con IGV incluido, el día que se cobró. Un reembolso resta el mes en que se devolvió.">
        <div className="overflow-x-auto rounded-2xl border border-border bg-white">
          <table className="w-full min-w-[560px] border-collapse font-sans text-sm">
            <thead>
              <tr className="border-b border-border text-left">
                {['Mes', 'Negocio', 'Destacar', 'Reembolsos', 'Neto', 'Cobros'].map((h, i) => (
                  <th key={h} scope="col" className={`px-4 py-3 text-[11px] font-medium uppercase tracking-wider text-text-secondary ${i ? 'text-right' : ''}`}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {monthsShown.map((m) => (
                <tr key={m.month} className="border-b border-border last:border-b-0">
                  <th scope="row" className="px-4 py-3 text-left font-medium capitalize text-text-primary">{monthName(m.month)}</th>
                  <td className="px-4 py-3 text-right tabular-nums">{usd(m.negocioUSD)}</td>
                  <td className="px-4 py-3 text-right tabular-nums">{usd(m.destacarUSD)}</td>
                  <td className="px-4 py-3 text-right tabular-nums">{usd(m.refundsUSD)}</td>
                  <td className="px-4 py-3 text-right font-medium tabular-nums text-text-primary">{usd(m.netUSD)}</td>
                  <td className="px-4 py-3 text-right tabular-nums">{num(m.invoices)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {n.since.invoices === null && (
          <p className="mt-2 font-sans text-xs text-text-tertiary">Aún no hay cobros de Negocio registrados.</p>
        )}
      </Section>
      <Charts>
        <Section title="Con plan, noche a noche" note={`Inmobiliarias con plan al cierre de cada noche${n.since.seats ? `, desde el ${shortDay(n.since.seats)}` : ''}.`}>
          <Trend series={s.plans} kind="level" color={DEMAND} range={range} today={today} />
        </Section>
        <Section title="Plazas pagadas, noche a noche" note="Las que cobra Stripe cada mes; una plaza sumada a mitad de mes aparece ese día.">
          <Trend series={s.seatsPaid} kind="level" color={DEMAND} range={range} today={today} />
        </Section>
        <Section title="Plazas en uso, noche a noche" note="Asesores con plaza en una inmobiliaria con plan.">
          <Trend series={s.seatsUsed} kind="level" color={DEMAND} range={range} today={today} />
        </Section>
        <Section title="Inmobiliarias nuevas" note="Creadas en el periodo, con plan o sin él.">
          <Trend series={s.inmobiliariasNew} color={DEMAND} range={range} today={today} />
        </Section>
        <Section title="Cobrado por Negocio" note="Dólares cobrados, con IGV incluido.">
          <Trend series={s.revenueNegocioUSD} color={DEMAND} range={range} today={today} prefix="US$ " digits={2} />
        </Section>
        <Section title="Reembolsos de Negocio" note="Dólares devueltos, el día que se devolvieron.">
          <Trend series={s.refundsNegocioUSD} color={DEMAND} range={range} today={today} prefix="US$ " digits={2} />
        </Section>
        <Section title="Respuestas de la asistente" note={`Turnos de chats reales de cada día${n.since.asistenteDays ? `, desde el ${shortDay(n.since.asistenteDays)}` : ''}.`}>
          <Trend series={s.asistenteTurns} color={DEMAND} range={range} today={today} />
        </Section>
        <Section title="Costo de la asistente" note="Dólares por día, solo chats reales.">
          <Trend series={s.asistenteCostUSD} color={DEMAND} range={range} today={today} prefix="US$ " digits={2} />
        </Section>
        <Section title="Contactos nuevos, por día" note="Compradores que contactaron un listado, sin los del equipo.">
          <Trend series={s.leadsNew} color={DEMAND} range={range} today={today} />
        </Section>
        <Section title="Visitas agendadas, por día" note="El día en que se agendaron, pase lo que pase después.">
          <Trend series={s.visitsBooked} color={DEMAND} range={range} today={today} />
        </Section>
        <Section title="IA conectadas, noche a noche" note="Conexiones activas al cierre de cada noche.">
          <Trend series={s.aiConnectionsActive} kind="level" color={DEMAND} range={range} today={today} />
        </Section>
        <Section title="Conexiones nuevas" note="Personas que conectaron Claude, ChatGPT u otra IA.">
          <Trend series={s.aiConnectionsNew} color={DEMAND} range={range} today={today} />
        </Section>
      </Charts>
      <Charts>
        <Section title="Mensajes de la asistente por mes" note="Los que ella envió por el WhatsApp de cada asesor (tope de 950 al mes por asesor).">
          <Ranked
            rows={[...n.asistenteMonths].reverse().map((m) => [`${monthName(m.month)}`, m.messages] as [string, number])}
            color={DEMAND}
          />
        </Section>
        <Section title="IA conectadas, por proveedor" note="Conexiones activas o en pausa.">
          <Ranked rows={providers} color={DEMAND} />
        </Section>
        <Section title="IA conectadas, por estado" note="Todas las conexiones, sin las del equipo.">
          <Ranked rows={states} color={DEMAND} />
        </Section>
      </Charts>
      <p className="mt-6 font-sans text-xs text-text-tertiary">
        Solo cuentas y dólares: nunca nombres ni correos. Las plazas se
        guardan cada noche{n.since.seats ? ` desde el ${shortDay(n.since.seats)}` : ''}; antes no se pueden reconstruir.
        {n.ignoredCurrency > 0 ? ` ${n.ignoredCurrency} cobro${n.ignoredCurrency === 1 ? '' : 's'} en otra moneda no se suma${n.ignoredCurrency === 1 ? '' : 'n'}.` : ''}
      </p>
    </>
  )
}

function Publicidad({ data, range }: TabProps) {
  const { series: s, analytics: ga, today } = data
  const spend = rangeStat(s.spendUSD, 'sum', range, today)
  const metaInstalls = ga ? rangeStat(ga.metaInstalls, 'sum', range, today) : null
  const contacts = rangeStat(s.contactsReal, 'sum', range, today)
  const perInstall = metaInstalls?.value ? (spend.value ?? 0) / metaInstalls.value : null
  const perContact = contacts.value ? (spend.value ?? 0) / contacts.value : null
  const sources = useMemo(() => {
    if (!ga) return []
    const totals = new Map<string, number>()
    for (const [day, bySource] of Object.entries(ga.installsBySource)) {
      if (!inRange(day, range, today)) continue
      for (const [source, n] of Object.entries(bySource)) totals.set(source, (totals.get(source) ?? 0) + n)
    }
    return [...totals.entries()].sort((a, b) => b[1] - a[1])
  }, [ga, range, today])
  const metaCount = data.metaReported?.installs
  const ourCount = ga ? rangeStat(ga.metaInstalls, 'sum', 'all', today).value : null
  return (
    <>
      <Glance
        items={[
          { label: 'Gasto en Meta', value: `$${num(spend.value, 2)}`, detail: <Change stat={spend} digits={2} prefix="$" /> },
          { label: 'Instalaciones desde Meta', value: num(metaInstalls?.value ?? null), detail: 'Facebook + Instagram, según nuestra analítica' },
          { label: 'Costo por instalación', value: perInstall === null ? '—' : `$${num(perInstall, 2)}`, detail: 'gasto ÷ instalaciones desde Meta' },
          {
            label: 'Costo por contacto real',
            value: perContact === null ? '—' : `$${num(perContact)}`,
            detail: <>supone que el anuncio trajo a esa persona <Source estimated /></>,
          },
        ]}
        footnote={
          metaCount !== undefined && ourCount !== null
            ? `Meta reporta ${num(metaCount)} instalaciones en total; nuestra analítica cuenta ${num(ourCount)} que llegaron desde Facebook o Instagram.`
            : undefined
        }
      />
      <Charts>
        <Section title="Gasto en Meta" note="Dólares por día o semana.">
          <Trend series={s.spendUSD} range={range} today={today} color={SUPPLY} prefix="$" digits={2} />
        </Section>
        <Section title="Instalaciones desde Meta" note="Primera apertura con origen Facebook o Instagram.">
          {ga ? <Trend series={ga.metaInstalls} range={range} today={today} /> : <NoAnalytics />}
        </Section>
        <Section title="De dónde llegan las instalaciones" note={RANGES.find((r) => r.key === range)?.words ?? ''}>
          {ga ? <Ranked rows={sources} /> : <NoAnalytics />}
        </Section>
      </Charts>
    </>
  )
}

// ─── Punto de control ───────────────────────────────────────────────────────
// Three numbers by month for the founder's decision. By month, not by the
// 7 / 30 / 90 switch: the question is whether each one grows month on month.

const CHECKPOINT_NUMBERS: Array<{
  key: CheckpointKey
  label: string
  color: string
  note: (since: Checkpoint['since']) => string
}> = [
  {
    key: 'activeListings',
    label: 'Publicaciones activas',
    color: SUPPLY,
    note: (since) =>
      `Publicaciones activas al cierre de cada mes, sin las del equipo ni las de prueba${
        since.activeListings ? `; desde ${monthName(since.activeListings.slice(0, 7))}` : ''
      }.`,
  },
  {
    key: 'contacts',
    label: 'Contactos',
    color: DEMAND,
    note: (since) =>
      `Una persona que desbloquea el WhatsApp de una publicación cuenta una sola vez, para siempre, y el equipo no cuenta${
        since.contacts ? `; desde el ${shortDay(since.contacts)} ${since.contacts.slice(0, 4)}` : ''
      }.`,
  },
  {
    key: 'returning',
    label: 'Personas que vuelven',
    color: DEMAND,
    note: (since) =>
      since.returning
        ? `Teléfonos y navegadores que usaron Oqupa en el mes y ya lo habían usado un mes antes, según Google Analytics (cuenta aparatos, no personas, e incluye al equipo); desde ${monthName(since.returning)}.`
        : 'Teléfonos y navegadores que usaron Oqupa en el mes y ya lo habían usado un mes antes; necesita Google Analytics, que este entorno no tiene.',
  },
]

function ChangeMark({ change }: { change: MonthChange }) {
  const tone = change.direction === 'up' ? 'text-secondary' : change.direction === 'down' ? 'text-error' : 'text-text-secondary'
  return <span className={`font-bold ${tone}`}>{changeWords(change)}</span>
}

const NoData = () => <span className="text-text-tertiary">Sin datos</span>

function MonthTrend({ checkpoint, field, color }: { checkpoint: Checkpoint; field: CheckpointKey; color: string }) {
  // Complete months only: half a month always looks like a fall.
  const data = checkpoint.months
    .filter((m) => m.complete)
    .map((m) => ({ month: monthName(m.month).replace(/ \d{4}$/, '').slice(0, 3), full: monthName(m.month), value: m[field] }))
  if (!data.some((d) => d.value !== null)) return <p className="font-sans text-sm text-text-secondary">Sin datos todavía.</p>
  return (
    <div className="h-40 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: -12 }}>
          <CartesianGrid stroke={GRID} vertical={false} />
          <XAxis dataKey="month" stroke={AXIS} fontSize={11} tickLine={false} axisLine={{ stroke: GRID }} />
          <YAxis stroke={AXIS} fontSize={11} tickLine={false} axisLine={false} allowDecimals={false} width={48} />
          <Tooltip
            contentStyle={{ borderRadius: 12, border: `1px solid ${GRID}`, fontSize: 12 }}
            labelFormatter={(_, payload) => String(payload?.[0]?.payload?.full ?? '')}
            formatter={(v) => [num(Number(v)), 'Total']}
          />
          <Area
            type="monotone"
            dataKey="value"
            stroke={color}
            strokeWidth={2}
            fill={color}
            fillOpacity={0.12}
            connectNulls={false}
            dot={{ r: 3 }}
            activeDot={{ r: 4 }}
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  )
}

function PuntoDeControl({ data }: TabProps) {
  const cp = data.checkpoint
  if (!cp) {
    return (
      <p className="font-sans text-sm text-text-secondary">
        El punto de control aparece después de la actualización de esta noche.
      </p>
    )
  }
  const newestFirst = [...cp.months].reverse()
  const byMonth = new Map(cp.months.map((m, i) => [m.month, i]))
  const changeFor = (month: string, key: CheckpointKey) => {
    const i = byMonth.get(month) ?? 0
    const row = cp.months[i]!
    const prev = i > 0 ? cp.months[i - 1]! : null
    return row.complete && prev ? monthChange(prev[key], row[key]) : null
  }
  return (
    <>
      <p className="-mt-2 mb-4 font-sans text-sm text-text-primary">
        <b>Punto de control: {checkpointDate(cp.checkpointDay)}</b> — unos tres meses después de que la versión 1.5.0
        llegue a las tiendas.
      </p>

      <section
        aria-label="Último mes completo"
        className="grid grid-cols-1 gap-x-6 gap-y-5 rounded-2xl border border-border bg-white p-5 shadow-light sm:grid-cols-3"
      >
        {CHECKPOINT_NUMBERS.map((n) => {
          const latest = latestComplete(cp.months, n.key)
          return (
            <div key={n.key} className="flex flex-col gap-0.5">
              <span className="font-sans text-[11px] font-medium uppercase tracking-wider text-text-secondary">{n.label}</span>
              {latest ? (
                <>
                  <span className="font-serif text-[40px] font-normal leading-tight tabular-nums text-secondary">
                    {num(latest.value)}
                  </span>
                  <span className="font-sans text-xs text-text-secondary">{monthName(latest.month)}</span>
                  <span className="font-sans text-xs text-text-secondary">
                    {latest.change ? (
                      <>
                        <ChangeMark change={latest.change} />
                        {` vs ${monthName(latest.previousMonth ?? '')}`}
                      </>
                    ) : (
                      'sin un mes anterior para comparar'
                    )}
                  </span>
                </>
              ) : (
                <span className="font-serif text-[40px] font-normal leading-tight text-text-tertiary">Sin datos</span>
              )}
            </div>
          )
        })}
      </section>

      <div className="mt-6 overflow-x-auto rounded-2xl border border-border bg-white">
        <table className="w-full min-w-[440px] border-collapse font-sans text-sm">
          <thead>
            <tr className="border-b border-border text-left">
              <th scope="col" className="px-4 py-3 text-[11px] font-medium uppercase tracking-wider text-text-secondary">Mes</th>
              {CHECKPOINT_NUMBERS.map((n) => (
                <th key={n.key} scope="col" className="px-4 py-3 text-right text-[11px] font-medium uppercase tracking-wider text-text-secondary">
                  {n.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {newestFirst.map((m) => (
              <tr key={m.month} className="border-b border-border last:border-b-0">
                <th scope="row" className="px-4 py-3 text-left align-top font-medium text-text-primary">
                  {monthName(m.month)}{' '}
                  {!m.complete && <span className="font-normal text-text-tertiary">(en curso)</span>}
                </th>
                {CHECKPOINT_NUMBERS.map((n) => {
                  const value = m[n.key]
                  const change = changeFor(m.month, n.key)
                  return (
                    <td key={n.key} className="whitespace-nowrap px-4 py-3 text-right align-top tabular-nums text-text-primary">
                      <span className="block">{value === null ? <NoData /> : num(value)}</span>
                      {(change || (n.key === 'activeListings' && m.newListings !== null)) && (
                        <span className="block text-xs text-text-tertiary">
                          {n.key === 'activeListings' && m.newListings !== null && `${num(m.newListings)} nuevas`}
                          {change && (
                            <span className="ml-2">
                              <ChangeMark change={change} />
                            </span>
                          )}
                        </span>
                      )}
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Charts>
        {CHECKPOINT_NUMBERS.map((n) => (
          <Section key={n.key} title={n.label} note={n.note(cp.since)}>
            <MonthTrend checkpoint={cp} field={n.key} color={n.color} />
          </Section>
        ))}
      </Charts>
    </>
  )
}

// ─── Headline (A1b) ─────────────────────────────────────────────────────────

/**
 * The numbers to see first, whatever tab or range is chosen: always the last
 * 7 complete days (14 or 28 where a week is too few to say anything).
 */
function Headline({ data }: { data: DashboardSeries }) {
  const h = data.headline
  if (!h) return null
  const { series: s, today } = data
  const week = weekWindow(today)
  const contacts = contactsThisWeek(s.contactsReal, today, data.since.contactLog)
  const cost = costPerContactThisWeek(s.spendUSD, s.contactsReal, today)
  const { liquidity: liq, timeToFirstContact: first, seekers, summary } = h
  const attach = summary?.attachRate
  const lift = summary?.lift?.vsSimilar.lift ?? null
  const claim = summary?.realtorClaimLimit

  const items: GlanceItem[] = [
    {
      label: 'Contactos reales',
      value: num(contacts.week),
      detail:
        contacts.average === null ? (
          'sin 4 semanas previas para comparar'
        ) : (
          <>
            <span className={`font-bold ${contacts.week >= contacts.average ? 'text-secondary' : 'text-error'}`}>
              {contacts.week >= contacts.average ? '↑' : '↓'}
            </span>{' '}
            vs {num(contacts.average, 1)} por semana antes
          </>
        ),
    },
    {
      label: 'Listados contactados',
      value: percent(liq.contacted, liq.activeListings),
      detail: `${num(liq.contacted)} de ${num(liq.activeListings)} activos, en 14 días`,
    },
    {
      label: 'Hasta el primer contacto',
      value: durationWords(first.medianHours),
      detail: first.listings
        ? `mediana desde que se publica · ${num(first.listings)} ${first.listings === 1 ? 'listado' : 'listados'} en 28 días`
        : 'ningún primer contacto en 28 días',
    },
    {
      label: 'Buscadores activos',
      value: num(seekers.active),
      detail: `${num(seekers.buyer)} buscan comprar · ${num(seekers.renter)} alquilar`,
    },
    {
      label: 'Publicados con boost',
      value: attach ? percent(attach.boosted, attach.newListings) : '—',
      detail: attach
        ? lift === null
          ? `${num(attach.boosted)} de ${num(attach.newListings)} en 28 días · efecto: aún nada que medir`
          : `${num(attach.boosted)} de ${num(attach.newListings)} en 28 días · ${lift >= 0 ? '+' : '−'}${num(Math.abs(lift), 1)} contactos/día vs similares`
        : 'llega con el resumen diario',
    },
    {
      label: 'Asesores al límite',
      value: claim ? num(claim.realtorsAtLimit) : '—',
      detail: claim ? `usaron los ${claim.limit} reclamos del mes` : 'llega con el resumen diario',
    },
    {
      label: 'Costo por contacto',
      value: cost.perContact === null ? '—' : `$${num(cost.perContact, 2)}`,
      detail: (
        <>
          ${num(cost.spend, 2)} en Meta ÷ {num(cost.contacts)} contactos <Source estimated />
        </>
      ),
    },
  ]

  return (
    <section aria-labelledby="numeros-headline" className="mb-8">
      <h2 id="numeros-headline" className="mb-1 font-serif text-[28px] font-normal text-text-primary">
        Esta semana
      </h2>
      <p className="mb-4 font-sans text-xs text-text-tertiary">
        Del {shortDay(week.from)} al {shortDay(week.to)}. Sin las cuentas del equipo.
      </p>
      <Glance items={items} />
    </section>
  )
}

const PANELS: Record<ChartTabKey, (props: TabProps) => ReactNode> = {
  checkpoint: PuntoDeControl,
  resumen: Resumen,
  buscadores: Buscadores,
  oferta: Oferta,
  cierres: Cierres,
  dinero: Dinero,
  negocio: Negocio,
  publicidad: Publicidad,
  ganchos: ({ data }: TabProps) => <GanchosPanel hooks={data.hooks} />,
}

function ChartPanel({ tab, data, range }: { tab: ChartTabKey } & TabProps) {
  const Panel = PANELS[tab]
  return <Panel data={data} range={range} />
}

// ─── Page ───────────────────────────────────────────────────────────────────

/**
 * `showUsuarios`: the page passes true only for the 'contacts' area (ADR-063).
 * Hiding the tab is for the screen; the server refuses everyone else itself.
 */
export default function NumbersDashboard({ data, showUsuarios = false }: { data: DashboardSeries; showUsuarios?: boolean }) {
  const [{ tab, range }, setView] = useState(loadView)
  const update = (next: Partial<{ tab: TabKey; range: RangeKey }>) =>
    setView((prev) => {
      const view = { ...prev, ...next }
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(view))
      } catch {
        // Private mode: the choice just isn't remembered.
      }
      return view
    })
  const tabs: Array<{ key: TabKey; label: string; question: string }> = showUsuarios
    ? [...TABS, ASISTENTE_TAB, USUARIOS_TAB]
    : [...TABS, ASISTENTE_TAB]
  const current = tabs.find((t) => t.key === tab) ?? TABS[0]!
  const isUsuarios = current.key === 'usuarios'
  const isAsistente = current.key === 'asistente'
  const isPanel = isUsuarios || isAsistente

  return (
    <div className="mx-auto max-w-6xl">
      <Headline data={data} />
      <div className="sticky top-0 z-10 -mx-1 mb-6 flex flex-wrap items-center justify-between gap-2 border-b border-border bg-background px-1">
        <div role="tablist" aria-label="Secciones de Números" className="flex overflow-x-auto">
          {tabs.map((t) => (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={tab === t.key}
              onClick={() => update({ tab: t.key })}
              className={`whitespace-nowrap border-b-2 px-3 py-3.5 font-sans text-xs font-bold uppercase tracking-[1px] transition-colors ${
                tab === t.key ? 'border-primary text-text-primary' : 'border-transparent text-text-secondary hover:text-text-primary'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
        {current.key !== 'checkpoint' && current.key !== 'ganchos' && !isPanel && (
        <div role="group" aria-label="Periodo" className="my-1.5 flex rounded-full border border-border bg-white p-0.5">
          {RANGES.map((r) => (
            <button
              key={r.key}
              type="button"
              aria-pressed={range === r.key}
              onClick={() => update({ range: r.key })}
              className={`rounded-full px-3 py-1.5 font-sans text-xs font-medium transition-colors ${
                range === r.key ? 'bg-text-primary text-white' : 'text-text-secondary hover:text-text-primary'
              }`}
            >
              {r.label}
            </button>
          ))}
        </div>
        )}
      </div>

      <h2 className="mb-4 font-serif text-xl font-normal text-text-primary">{current.question}</h2>
      {isUsuarios ? <UsuariosPanel /> : isAsistente ? <AsistentePanel /> : <ChartPanel tab={current.key as ChartTabKey} data={data} range={range} />}

      {!isPanel && (
      <p className="mt-8 font-sans text-xs text-text-tertiary">
        Sin las cuentas del equipo. Fuentes: analítica de la app y la web
        {data.since.analytics ? ` (desde el ${shortDay(data.since.analytics)})` : ''}, registro de contactos del servidor
        {data.since.contactLog ? ` (desde el ${shortDay(data.since.contactLog)})` : ''}, resumen diario
        {data.since.snapshots ? ` (desde el ${shortDay(data.since.snapshots)})` : ''}, pagos y Meta Ads. Actualizado cada
        noche; última vez el {shortDay(data.today)}.
      </p>
      )}
    </div>
  )
}
